import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import {
  AUTH_USER_SELECT,
  mapPermissions,
  mapUserBranches,
  type AuthenticatedUser,
  type ImpersonatorSummary,
} from '../../common/types/auth.types.js';
import {
  canManageAllBranches,
  getAssignedBranchIds,
} from '../../common/utils/branch-access.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

type AuthUserRecord = Prisma.UserGetPayload<{ select: typeof AUTH_USER_SELECT }>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
  ) {}

  /** Registers a new user with the default role when public registration is enabled. */
  async register(dto: RegisterDto) {
    if (process.env.ALLOW_PUBLIC_REGISTER !== 'true') {
      throw new ForbiddenException('Public registration is disabled');
    }

    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const defaultRole = await this.prisma.role.findFirst({
      where: { isDefault: true },
      select: { id: true },
    });
    if (!defaultRole) {
      throw new InternalServerErrorException('Default role is not configured');
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.user.create({
      data: {
        email,
        name: dto.name.trim(),
        phone: dto.phone?.trim() || null,
        passwordHash,
        roleId: defaultRole.id,
      },
      select: AUTH_USER_SELECT,
    });

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      tv: user.tokenVersion ?? 0,
    });

    void this.activityLogsService?.record({
      userId: user.id,
      action: 'AUTH_REGISTER',
      targetType: 'User',
      targetId: user.id,
      summary: `Registered account ${user.email}`,
    });

    return {
      accessToken,
      user: this.formatAuthUser(user),
    };
  }

  /** Authenticates a user by email and password and returns a signed JWT. */
  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...AUTH_USER_SELECT,
        passwordHash: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await argon2.verify(
      user.passwordHash,
      dto.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is disabled');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const payload = {
      sub: user.id,
      email: user.email,
      tv: user.tokenVersion ?? 0,
    };
    // Default JWT_EXPIRES_IN is 7d; shorten to 1d when rememberMe is explicitly false.
    const accessToken =
      dto.rememberMe === false
        ? await this.jwtService.signAsync(payload, { expiresIn: '1d' })
        : await this.jwtService.signAsync(payload);

    void this.activityLogsService?.record({
      userId: user.id,
      action: 'AUTH_LOGIN',
      targetType: 'User',
      targetId: user.id,
      summary: `Signed in as ${user.email}`,
    });

    return {
      accessToken,
      user: this.formatAuthUser(user),
    };
  }

  /** Changes the authenticated user's password and invalidates all existing JWTs. */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'New password must be different from current password',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isCurrentValid = await argon2.verify(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!isCurrentValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const passwordHash = await argon2.hash(dto.newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    void this.activityLogsService?.record({
      userId,
      action: 'AUTH_PASSWORD_CHANGED',
      targetType: 'User',
      targetId: userId,
      summary: 'Changed account password',
    });

    return { id: userId };
  }

  /** Increments tokenVersion to revoke active JWTs (revokes impersonator session if impersonating). */
  async logout(actor: AuthenticatedUser) {
    const userIdToRevoke = actor.impersonatedBy?.id ?? actor.id;
    await this.prisma.user.update({
      where: { id: userIdToRevoke },
      data: { tokenVersion: { increment: 1 } },
    });

    void this.activityLogsService?.record({
      userId: userIdToRevoke,
      action: 'AUTH_LOGOUT',
      targetType: 'User',
      targetId: userIdToRevoke,
      summary: `Signed out (${actor.email})`,
    });

    return { loggedOut: true };
  }

  /** Issues a short-lived signed JWT to act as a target user while preventing privilege escalation. */
  async impersonateUser(targetUserId: string, actor: AuthenticatedUser) {
    if (actor.impersonatedBy) {
      throw new BadRequestException(
        'Cannot impersonate another user while already impersonating',
      );
    }
    if (targetUserId === actor.id) {
      throw new BadRequestException('Cannot impersonate your own account');
    }

    const [target, actorRecord] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: targetUserId },
        select: AUTH_USER_SELECT,
      }),
      this.prisma.user.findUnique({
        where: { id: actor.id },
        select: { tokenVersion: true },
      }),
    ]);

    if (!target) {
      throw new NotFoundException('User not found');
    }
    if (!target.isActive) {
      throw new BadRequestException('Cannot sign in as a disabled user');
    }

    const isSuperAdmin = actor.role.name === 'super-admin';
    if (!isSuperAdmin) {
      if (target.role.name === 'super-admin') {
        throw new ForbiddenException(
          'Cannot impersonate a super-admin account',
        );
      }

      const actorPermissions = new Set(actor.permissions);
      const targetPermissions = mapPermissions(target.role.permissions);
      const hasHigherPermission = targetPermissions.some(
        (key) => !actorPermissions.has(key),
      );
      if (hasHigherPermission) {
        throw new ForbiddenException(
          'Cannot impersonate a user with permissions you do not hold',
        );
      }

      if (!canManageAllBranches(actor)) {
        const actorBranches = new Set(getAssignedBranchIds(actor));
        const targetBranches = target.branches.map((ub) => ub.branch.id);
        const allTargetBranchesAllowed =
          targetBranches.length > 0 &&
          targetBranches.every((branchId) => actorBranches.has(branchId));
        if (!allTargetBranchesAllowed) {
          throw new ForbiddenException(
            'You do not have access to all branches assigned to this user',
          );
        }
      }
    }

    const accessToken = await this.jwtService.signAsync(
      {
        sub: target.id,
        email: target.email,
        tv: target.tokenVersion ?? 0,
        impersonatedBy: actor.id,
        impersonatorTv: actorRecord?.tokenVersion ?? 0,
      },
      { expiresIn: '2h' },
    );

    void this.activityLogsService?.record({
      userId: actor.id,
      action: 'AUTH_IMPERSONATE',
      targetType: 'User',
      targetId: target.id,
      summary: `${actor.email} impersonated ${target.email}`,
      metadata: { targetEmail: target.email },
    });

    return {
      accessToken,
      user: this.formatAuthUser(target, {
        id: actor.id,
        email: actor.email,
        name: actor.name,
      }),
    };
  }

  /** Ends an active impersonation session and restores a bounded JWT for the original admin. */
  async exitImpersonation(actor: AuthenticatedUser) {
    if (!actor.impersonatedBy) {
      throw new BadRequestException('No active impersonation session');
    }

    const originalAdmin = await this.prisma.user.findUnique({
      where: { id: actor.impersonatedBy.id },
      select: AUTH_USER_SELECT,
    });
    if (!originalAdmin || !originalAdmin.isActive) {
      throw new UnauthorizedException('Original admin account is unavailable');
    }

    const originalPerms = mapPermissions(originalAdmin.role.permissions);
    if (
      originalAdmin.role.name !== 'super-admin' &&
      !originalPerms.includes('user:manage')
    ) {
      throw new UnauthorizedException(
        'Original admin account no longer has impersonation privileges',
      );
    }

    const accessToken = await this.jwtService.signAsync(
      {
        sub: originalAdmin.id,
        email: originalAdmin.email,
        tv: originalAdmin.tokenVersion ?? 0,
      },
      { expiresIn: '8h' },
    );

    return {
      accessToken,
      user: this.formatAuthUser(originalAdmin, null),
    };
  }

  /** Formats a Prisma AUTH_USER_SELECT record into the public AuthenticatedUser payload. */
  private formatAuthUser(
    user: AuthUserRecord,
    impersonatedBy?: ImpersonatorSummary | null,
  ): AuthenticatedUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      isActive: user.isActive,
      role: {
        id: user.role.id,
        name: user.role.name,
        label: user.role.label,
      },
      permissions: mapPermissions(user.role.permissions),
      branches: mapUserBranches(user.branches),
      ...(impersonatedBy !== undefined ? { impersonatedBy } : {}),
    };
  }
}
