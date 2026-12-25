import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import {
  AUTH_USER_SELECT,
  mapPermissions,
  mapUserBranches,
  type AuthenticatedUser,
} from '../../common/types/auth.types.js';
import { assertAnyBranchAccess } from '../../common/utils/branch-access.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /** Registers a new user with the default role and returns a signed JWT. */
  async register(dto: RegisterDto) {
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
    });

    return {
      accessToken,
      user: {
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
      },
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

    const payload = { sub: user.id, email: user.email };
    // Default JWT_EXPIRES_IN is 7d; shorten to 1d when rememberMe is explicitly false.
    const accessToken =
      dto.rememberMe === false
        ? await this.jwtService.signAsync(payload, { expiresIn: '1d' })
        : await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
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
      },
    };
  }

  /** Changes the authenticated user's password after verifying the current password. */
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
      data: { passwordHash },
    });

    return { id: userId };
  }

  /** Issues a short-lived signed JWT to act as a target user while embedding the original admin ID. */
  async impersonateUser(targetUserId: string, actor: AuthenticatedUser) {
    if (actor.impersonatedBy) {
      throw new BadRequestException(
        'Cannot impersonate another user while already impersonating',
      );
    }
    if (targetUserId === actor.id) {
      throw new BadRequestException('Cannot impersonate your own account');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: AUTH_USER_SELECT,
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }
    if (!target.isActive) {
      throw new BadRequestException('Cannot sign in as a disabled user');
    }
    if (
      target.role.name === 'super-admin' &&
      actor.role.name !== 'super-admin'
    ) {
      throw new ForbiddenException('Cannot impersonate a super-admin account');
    }

    assertAnyBranchAccess(
      actor,
      target.branches.map((ub) => ub.branch.id),
    );

    const accessToken = await this.jwtService.signAsync(
      {
        sub: target.id,
        email: target.email,
        impersonatedBy: actor.id,
      },
      { expiresIn: '2h' },
    );

    return {
      accessToken,
      user: {
        id: target.id,
        email: target.email,
        name: target.name,
        phone: target.phone,
        avatarUrl: target.avatarUrl,
        isActive: target.isActive,
        role: {
          id: target.role.id,
          name: target.role.name,
          label: target.role.label,
        },
        permissions: mapPermissions(target.role.permissions),
        branches: mapUserBranches(target.branches),
        impersonatedBy: {
          id: actor.id,
          email: actor.email,
          name: actor.name,
        },
      },
    };
  }

  /** Ends an active impersonation session and re-issues a fresh JWT for the original admin. */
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

    const accessToken = await this.jwtService.signAsync({
      sub: originalAdmin.id,
      email: originalAdmin.email,
    });

    return {
      accessToken,
      user: {
        id: originalAdmin.id,
        email: originalAdmin.email,
        name: originalAdmin.name,
        phone: originalAdmin.phone,
        avatarUrl: originalAdmin.avatarUrl,
        isActive: originalAdmin.isActive,
        role: {
          id: originalAdmin.role.id,
          name: originalAdmin.role.name,
          label: originalAdmin.role.label,
        },
        permissions: mapPermissions(originalAdmin.role.permissions),
        branches: mapUserBranches(originalAdmin.branches),
        impersonatedBy: null,
      },
    };
  }
}
