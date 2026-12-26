import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import * as crypto from 'node:crypto';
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
import { ResendLoginOtpDto } from './dto/resend-login-otp.dto.js';
import { VerifyLoginOtpDto } from './dto/verify-login-otp.dto.js';
import { MailService } from './mail.service.js';

type AuthUserRecord = Prisma.UserGetPayload<{ select: typeof AUTH_USER_SELECT }>;

export interface LoginDirectResult {
  requiresTwoFactor: false;
  accessToken: string;
  user: AuthenticatedUser;
}

export interface LoginChallengeResult {
  requiresTwoFactor: true;
  challengeToken: string;
  maskedEmail: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  emailDeliveryEnabled: boolean;
}

export type LoginResult = LoginDirectResult | LoginChallengeResult;

interface TwoFactorConfig {
  enabled: boolean;
  emailEnabled: boolean;
  defaultOtp: string;
  otpTtlSeconds: number;
  maxAttempts: number;
  resendCooldownSeconds: number;
  maxSendsPerWindow: number;
  sendWindowSeconds: number;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    @Optional() private readonly activityLogsService?: ActivityLogsService,
    @Optional() private readonly mailService?: MailService,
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

  /** Authenticates a user by email and password, returning a JWT or a 2FA OTP challenge. */
  async login(dto: LoginDto, ipAddress?: string): Promise<LoginResult> {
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

    const twoFactor = this.getTwoFactorConfig();
    if (twoFactor.enabled) {
      return this.createAndSendOtpChallenge(
        user,
        dto.rememberMe !== false,
        twoFactor,
        ipAddress,
      );
    }

    const session = await this.issueLoginSession(
      user,
      dto.rememberMe !== false,
      ipAddress,
    );
    return {
      requiresTwoFactor: false,
      ...session,
    };
  }

  /** Verifies a 6-digit OTP code against a login challenge and issues a signed JWT. */
  async verifyLoginOtp(dto: VerifyLoginOtpDto, ipAddress?: string) {
    const tokenHash = this.hashChallengeToken(dto.challengeToken.trim());
    const challenge = await this.prisma.loginOtpChallenge.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: AUTH_USER_SELECT,
        },
      },
    });

    if (!challenge || challenge.consumedAt) {
      throw new UnauthorizedException(
        'Invalid or expired verification session. Please sign in again.',
      );
    }

    const now = new Date();
    if (challenge.expiresAt <= now) {
      await this.prisma.loginOtpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: now },
      });
      throw new UnauthorizedException(
        'Verification code has expired. Please request a new code.',
      );
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      await this.prisma.loginOtpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: now },
      });
      throw new HttpException(
        'Too many invalid verification attempts. Please sign in again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const submittedHash = this.hashOtpCode(challenge.id, dto.code.trim());
    const isCodeValid = this.timingSafeEqualHex(
      submittedHash,
      challenge.codeHash,
    );

    if (!isCodeValid) {
      const nextAttempts = challenge.attempts + 1;
      const isLocked = nextAttempts >= challenge.maxAttempts;
      await this.prisma.loginOtpChallenge.update({
        where: { id: challenge.id },
        data: {
          attempts: { increment: 1 },
          ...(isLocked ? { consumedAt: now } : {}),
        },
      });

      void this.activityLogsService?.record({
        userId: challenge.userId,
        action: 'AUTH_2FA_FAILED',
        targetType: 'User',
        targetId: challenge.userId,
        summary: `Failed 2FA OTP verification (${nextAttempts}/${challenge.maxAttempts})`,
        ipAddress,
      });

      if (isLocked) {
        throw new HttpException(
          'Too many invalid verification attempts. Please sign in again.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      throw new UnauthorizedException('Invalid verification code');
    }

    // Atomically mark challenge consumed so concurrent requests cannot reuse the same OTP.
    const consumed = await this.prisma.loginOtpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count === 0) {
      throw new UnauthorizedException(
        'Verification code has already been used. Please sign in again.',
      );
    }

    if (!challenge.user.isActive) {
      throw new ForbiddenException('Account is disabled');
    }

    return this.issueLoginSession(
      challenge.user,
      challenge.rememberMe,
      ipAddress,
      true,
    );
  }

  /** Rotates an active 2FA challenge and resends a fresh OTP after enforcing cooldown and window limits. */
  async resendLoginOtp(
    dto: ResendLoginOtpDto,
    ipAddress?: string,
  ): Promise<LoginChallengeResult> {
    const twoFactor = this.getTwoFactorConfig();
    if (!twoFactor.enabled) {
      throw new BadRequestException('Two-factor authentication is disabled');
    }

    const tokenHash = this.hashChallengeToken(dto.challengeToken.trim());
    const challenge = await this.prisma.loginOtpChallenge.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            isActive: true,
          },
        },
      },
    });

    if (!challenge || challenge.consumedAt) {
      throw new UnauthorizedException(
        'Invalid or expired verification session. Please sign in again.',
      );
    }

    if (!challenge.user.isActive) {
      throw new ForbiddenException('Account is disabled');
    }

    const elapsedMs = Date.now() - challenge.lastSentAt.getTime();
    const cooldownMs = twoFactor.resendCooldownSeconds * 1000;
    if (elapsedMs < cooldownMs) {
      const waitSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
      throw new HttpException(
        `Please wait ${waitSeconds} seconds before requesting a new verification code`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return this.createAndSendOtpChallenge(
      challenge.user,
      challenge.rememberMe,
      twoFactor,
      ipAddress,
    );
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

  /** Updates lastLoginAt, signs the access JWT, and records a login activity entry. */
  private async issueLoginSession(
    user: AuthUserRecord,
    rememberMe: boolean,
    ipAddress?: string,
    viaTwoFactor = false,
  ) {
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
    const accessToken = !rememberMe
      ? await this.jwtService.signAsync(payload, { expiresIn: '1d' })
      : await this.jwtService.signAsync(payload);

    void this.activityLogsService?.record({
      userId: user.id,
      action: viaTwoFactor ? 'AUTH_2FA_VERIFIED' : 'AUTH_LOGIN',
      targetType: 'User',
      targetId: user.id,
      summary: viaTwoFactor
        ? `Signed in with 2FA OTP as ${user.email}`
        : `Signed in as ${user.email}`,
      ipAddress,
    });

    return {
      accessToken,
      user: this.formatAuthUser(user),
    };
  }

  /** Creates a single-use hashed OTP challenge, enforces per-user send limits, and optionally emails it. */
  private async createAndSendOtpChallenge(
    user: { id: string; email: string; name: string },
    rememberMe: boolean,
    config: TwoFactorConfig,
    ipAddress?: string,
  ): Promise<LoginChallengeResult> {
    const windowStart = new Date(Date.now() - config.sendWindowSeconds * 1000);
    const recentSendCount = await this.prisma.loginOtpChallenge.count({
      where: {
        userId: user.id,
        createdAt: { gte: windowStart },
      },
    });
    if (recentSendCount >= config.maxSendsPerWindow) {
      throw new HttpException(
        'Too many verification codes requested. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (config.emailEnabled && !this.mailService?.isConfigured()) {
      throw new ServiceUnavailableException(
        'Email 2FA is enabled, but SMTP credentials are not configured',
      );
    }

    if (!config.emailEnabled && process.env.NODE_ENV === 'production') {
      this.logger.warn(
        'AUTH_2FA_EMAIL_ENABLED is false in production; using AUTH_2FA_DEFAULT_OTP fallback code.',
      );
    }

    const challengeId = crypto.randomUUID();
    const challengeToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = this.hashChallengeToken(challengeToken);
    const otpCode = config.emailEnabled
      ? crypto.randomInt(0, 1_000_000).toString().padStart(6, '0')
      : config.defaultOtp;
    const codeHash = this.hashOtpCode(challengeId, otpCode);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + config.otpTtlSeconds * 1000);

    // Supersede any previous active challenges for this user before issuing a new one.
    await this.prisma.loginOtpChallenge.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    });

    await this.prisma.loginOtpChallenge.create({
      data: {
        id: challengeId,
        userId: user.id,
        tokenHash,
        codeHash,
        rememberMe,
        maxAttempts: config.maxAttempts,
        expiresAt,
        lastSentAt: now,
        ipAddress: ipAddress || null,
      },
    });

    if (config.emailEnabled && this.mailService) {
      try {
        await this.mailService.sendLoginOtpEmail({
          to: user.email,
          code: otpCode,
          expiresInMinutes: Math.max(1, Math.ceil(config.otpTtlSeconds / 60)),
          recipientName: user.name,
        });
      } catch {
        await this.prisma.loginOtpChallenge.update({
          where: { id: challengeId },
          data: { consumedAt: new Date() },
        });
        throw new ServiceUnavailableException(
          'Unable to send verification email right now. Please try again later.',
        );
      }
    }

    void this.activityLogsService?.record({
      userId: user.id,
      action: 'AUTH_2FA_CHALLENGE',
      targetType: 'User',
      targetId: user.id,
      summary: config.emailEnabled
        ? `Sent 2FA OTP email to ${this.maskEmail(user.email)}`
        : `Issued 2FA OTP challenge (default dev code mode) for ${user.email}`,
      ipAddress,
    });

    return {
      requiresTwoFactor: true,
      challengeToken,
      maskedEmail: this.maskEmail(user.email),
      expiresInSeconds: config.otpTtlSeconds,
      resendCooldownSeconds: config.resendCooldownSeconds,
      emailDeliveryEnabled: config.emailEnabled,
    };
  }

  /** Reads 2FA feature flags, default OTP fallback, and rate-limit thresholds from environment variables. */
  private getTwoFactorConfig(): TwoFactorConfig {
    const enabled = process.env.AUTH_2FA_ENABLED === 'true';
    const emailEnabled = process.env.AUTH_2FA_EMAIL_ENABLED === 'true';
    const rawDefault = (process.env.AUTH_2FA_DEFAULT_OTP || '123456').trim();
    const defaultOtp = /^\d{6}$/.test(rawDefault) ? rawDefault : '123456';

    return {
      enabled,
      emailEnabled,
      defaultOtp,
      otpTtlSeconds: this.parsePositiveInt(
        process.env.AUTH_2FA_OTP_TTL_SECONDS,
        300,
      ),
      maxAttempts: this.parsePositiveInt(
        process.env.AUTH_2FA_MAX_ATTEMPTS,
        5,
      ),
      resendCooldownSeconds: this.parsePositiveInt(
        process.env.AUTH_2FA_RESEND_COOLDOWN_SECONDS,
        60,
      ),
      maxSendsPerWindow: this.parsePositiveInt(
        process.env.AUTH_2FA_MAX_SENDS_PER_WINDOW,
        5,
      ),
      sendWindowSeconds: this.parsePositiveInt(
        process.env.AUTH_2FA_SEND_WINDOW_SECONDS,
        900,
      ),
    };
  }

  /** Parses a positive integer environment value with a safe fallback default. */
  private parsePositiveInt(raw: string | undefined, fallback: number): number {
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }

  /** Hashes a challenge token with SHA-256 so raw tokens are never stored in the database. */
  private hashChallengeToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /** Computes an HMAC-SHA256 hash of an OTP code bound to its challenge ID and server secret. */
  private hashOtpCode(challengeId: string, code: string): string {
    const secret =
      process.env.AUTH_2FA_SECRET ||
      process.env.JWT_SECRET ||
      'coffe-pos-otp-secret';
    return crypto
      .createHmac('sha256', secret)
      .update(`${challengeId}:${code}`)
      .digest('hex');
  }

  /** Compares two equal-length hex digests in constant time to prevent timing side-channels. */
  private timingSafeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length) {
      return false;
    }
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  }

  /** Masks the local part of an email address for safe UI display (e.g. su***n@example.com). */
  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!local || !domain) {
      return '***';
    }
    if (local.length <= 2) {
      return `${local[0]}***@${domain}`;
    }
    return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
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
