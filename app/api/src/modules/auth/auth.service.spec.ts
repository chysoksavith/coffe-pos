import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import type { MailService } from './mail.service.js';

describe('AuthService', () => {
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    role: {
      findFirst: ReturnType<typeof vi.fn>;
    };
    loginOtpChallenge: {
      count: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
  };
  let jwtService: { signAsync: ReturnType<typeof vi.fn> };
  let mailService: {
    isConfigured: ReturnType<typeof vi.fn>;
    sendLoginOtpEmail: ReturnType<typeof vi.fn>;
  };
  let service: AuthService;
  const envBackup = {
    ALLOW_PUBLIC_REGISTER: process.env.ALLOW_PUBLIC_REGISTER,
    AUTH_2FA_ENABLED: process.env.AUTH_2FA_ENABLED,
    AUTH_2FA_EMAIL_ENABLED: process.env.AUTH_2FA_EMAIL_ENABLED,
    AUTH_2FA_DEFAULT_OTP: process.env.AUTH_2FA_DEFAULT_OTP,
    AUTH_2FA_MAX_ATTEMPTS: process.env.AUTH_2FA_MAX_ATTEMPTS,
    AUTH_2FA_RESEND_COOLDOWN_SECONDS:
      process.env.AUTH_2FA_RESEND_COOLDOWN_SECONDS,
    AUTH_2FA_MAX_SENDS_PER_WINDOW: process.env.AUTH_2FA_MAX_SENDS_PER_WINDOW,
  };

  beforeEach(() => {
    process.env.ALLOW_PUBLIC_REGISTER = 'true';
    process.env.AUTH_2FA_ENABLED = 'false';
    process.env.AUTH_2FA_EMAIL_ENABLED = 'false';
    process.env.AUTH_2FA_DEFAULT_OTP = '123456';
    process.env.AUTH_2FA_MAX_ATTEMPTS = '5';
    process.env.AUTH_2FA_RESEND_COOLDOWN_SECONDS = '60';
    process.env.AUTH_2FA_MAX_SENDS_PER_WINDOW = '5';

    prisma = {
      user: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      role: {
        findFirst: vi.fn(),
      },
      loginOtpChallenge: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({}),
        findUnique: vi.fn(),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    jwtService = { signAsync: vi.fn().mockResolvedValue('signed-jwt') };
    mailService = {
      isConfigured: vi.fn().mockReturnValue(true),
      sendLoginOtpEmail: vi.fn().mockResolvedValue(undefined),
    };
    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      undefined,
      mailService as unknown as MailService,
    );
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(envBackup)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it('blocks public registration when ALLOW_PUBLIC_REGISTER is not true', async () => {
    delete process.env.ALLOW_PUBLIC_REGISTER;

    await expect(
      service.register({
        name: 'Alice',
        email: 'alice@coffepos.local',
        password: 'Password123!',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects duplicate emails on register', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });

    await expect(
      service.register({
        name: 'Alice',
        email: 'alice@coffepos.local',
        password: 'Password123!',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('registers a user with the default role and embeds tokenVersion in JWT', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.role.findFirst.mockResolvedValue({ id: 'role-cashier' });
    prisma.user.create.mockResolvedValue({
      id: 'u2',
      email: 'cashier@coffepos.local',
      name: 'Bob',
      phone: '012345678',
      avatarUrl: null,
      isActive: true,
      tokenVersion: 0,
      role: {
        id: 'role-cashier',
        name: 'cashier',
        label: 'Cashier',
        permissions: [{ permission: { key: 'menu:read' } }],
      },
      branches: [],
    });

    const result = await service.register({
      name: '  Bob  ',
      email: 'CASHIER@coffepos.local',
      password: 'Password123!',
      phone: '012345678',
    });

    expect(result.accessToken).toBe('signed-jwt');
    expect(result.user.email).toBe('cashier@coffepos.local');
    expect(result.user.permissions).toEqual(['menu:read']);
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'u2',
      email: 'cashier@coffepos.local',
      tv: 0,
    });
  });

  it('rejects login when password is invalid', async () => {
    const hash = await argon2.hash('CorrectPass123!');
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'admin@coffepos.local',
      name: 'Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      tokenVersion: 0,
      passwordHash: hash,
      role: { id: 'r1', name: 'admin', label: 'Admin', permissions: [] },
      branches: [],
    });

    await expect(
      service.login({
        email: 'admin@coffepos.local',
        password: 'WrongPassword!',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects login for disabled accounts', async () => {
    const hash = await argon2.hash('CorrectPass123!');
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'disabled@coffepos.local',
      name: 'Disabled',
      phone: null,
      avatarUrl: null,
      isActive: false,
      tokenVersion: 0,
      passwordHash: hash,
      role: { id: 'r1', name: 'cashier', label: 'Cashier', permissions: [] },
      branches: [],
    });

    await expect(
      service.login({
        email: 'disabled@coffepos.local',
        password: 'CorrectPass123!',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('uses 1d token expiry and embeds tv when rememberMe is false', async () => {
    const hash = await argon2.hash('CorrectPass123!');
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'admin@coffepos.local',
      name: 'Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      tokenVersion: 3,
      passwordHash: hash,
      role: {
        id: 'r1',
        name: 'admin',
        label: 'Admin',
        permissions: [{ permission: { key: 'user:manage' } }],
      },
      branches: [],
    });
    prisma.user.update.mockResolvedValue({});

    const result = await service.login({
      email: 'admin@coffepos.local',
      password: 'CorrectPass123!',
      rememberMe: false,
    });

    expect(jwtService.signAsync).toHaveBeenCalledWith(
      { sub: 'u1', email: 'admin@coffepos.local', tv: 3 },
      { expiresIn: '1d' },
    );
    expect(result.requiresTwoFactor).toBe(false);
    if (!result.requiresTwoFactor) {
      expect(result.user.permissions).toEqual(['user:manage']);
    }
  });

  it('issues 2FA challenge with default OTP 123456 when email delivery is disabled and verifies it', async () => {
    process.env.AUTH_2FA_ENABLED = 'true';
    process.env.AUTH_2FA_EMAIL_ENABLED = 'false';
    const hash = await argon2.hash('CorrectPass123!');
    const mockUser = {
      id: 'u1',
      email: 'admin@coffepos.local',
      name: 'Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      tokenVersion: 1,
      passwordHash: hash,
      role: {
        id: 'r1',
        name: 'admin',
        label: 'Admin',
        permissions: [{ permission: { key: 'user:manage' } }],
      },
      branches: [],
    };
    prisma.user.findUnique.mockResolvedValue(mockUser);
    prisma.user.update.mockResolvedValue({});

    let storedChallenge: Record<string, unknown> | null = null;
    prisma.loginOtpChallenge.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) => {
        storedChallenge = {
          ...data,
          attempts: 0,
          consumedAt: null,
          user: mockUser,
        };
        return Promise.resolve(storedChallenge);
      },
    );

    const loginResult = await service.login({
      email: 'admin@coffepos.local',
      password: 'CorrectPass123!',
      rememberMe: true,
    });

    expect(loginResult.requiresTwoFactor).toBe(true);
    expect(mailService.sendLoginOtpEmail).not.toHaveBeenCalled();
    if (!loginResult.requiresTwoFactor) {
      throw new Error('Expected 2FA challenge');
    }
    expect(loginResult.emailDeliveryEnabled).toBe(false);
    expect(loginResult.maskedEmail).toBe('ad***n@coffepos.local');

    prisma.loginOtpChallenge.findUnique.mockResolvedValue(storedChallenge);
    const verified = await service.verifyLoginOtp({
      challengeToken: loginResult.challengeToken,
      code: '123456',
    });

    expect(verified.accessToken).toBe('signed-jwt');
    expect(verified.user.email).toBe('admin@coffepos.local');
  });

  it('locks the 2FA challenge after max failed OTP attempts', async () => {
    process.env.AUTH_2FA_ENABLED = 'true';
    process.env.AUTH_2FA_EMAIL_ENABLED = 'false';
    process.env.AUTH_2FA_MAX_ATTEMPTS = '2';

    const hash = await argon2.hash('CorrectPass123!');
    const mockUser = {
      id: 'u1',
      email: 'admin@coffepos.local',
      name: 'Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      tokenVersion: 0,
      passwordHash: hash,
      role: { id: 'r1', name: 'admin', label: 'Admin', permissions: [] },
      branches: [],
    };
    prisma.user.findUnique.mockResolvedValue(mockUser);

    let storedChallenge: Record<string, unknown> = {};
    prisma.loginOtpChallenge.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) => {
        storedChallenge = {
          ...data,
          attempts: 0,
          consumedAt: null,
          user: mockUser,
        };
        return Promise.resolve(storedChallenge);
      },
    );

    const challenge = await service.login({
      email: 'admin@coffepos.local',
      password: 'CorrectPass123!',
    });
    if (!challenge.requiresTwoFactor) {
      throw new Error('Expected 2FA challenge');
    }

    prisma.loginOtpChallenge.findUnique.mockImplementation(() =>
      Promise.resolve(storedChallenge),
    );
    prisma.loginOtpChallenge.update.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) => {
        if (data.attempts) {
          storedChallenge.attempts = Number(storedChallenge.attempts) + 1;
        }
        if (data.consumedAt) {
          storedChallenge.consumedAt = data.consumedAt;
        }
        return Promise.resolve(storedChallenge);
      },
    );

    await expect(
      service.verifyLoginOtp({
        challengeToken: challenge.challengeToken,
        code: '000000',
      }),
    ).rejects.toThrow(UnauthorizedException);

    await expect(
      service.verifyLoginOtp({
        challengeToken: challenge.challengeToken,
        code: '000000',
      }),
    ).rejects.toThrow(HttpException);

    expect(storedChallenge.consumedAt).toBeInstanceOf(Date);
  });

  it('sends a random 6-digit OTP via MailService when email delivery is enabled and rejects missing SMTP', async () => {
    process.env.AUTH_2FA_ENABLED = 'true';
    process.env.AUTH_2FA_EMAIL_ENABLED = 'true';
    const hash = await argon2.hash('CorrectPass123!');
    const mockUser = {
      id: 'u1',
      email: 'admin@coffepos.local',
      name: 'Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      tokenVersion: 0,
      passwordHash: hash,
      role: { id: 'r1', name: 'admin', label: 'Admin', permissions: [] },
      branches: [],
    };
    prisma.user.findUnique.mockResolvedValue(mockUser);

    mailService.isConfigured.mockReturnValueOnce(false);
    await expect(
      service.login({
        email: 'admin@coffepos.local',
        password: 'CorrectPass123!',
      }),
    ).rejects.toThrow(ServiceUnavailableException);

    mailService.isConfigured.mockReturnValue(true);
    let storedChallenge: Record<string, unknown> = {};
    prisma.loginOtpChallenge.create.mockImplementation(
      ({ data }: { data: Record<string, unknown> }) => {
        storedChallenge = {
          ...data,
          attempts: 0,
          consumedAt: null,
          user: mockUser,
        };
        return Promise.resolve(storedChallenge);
      },
    );

    const challenge = await service.login({
      email: 'admin@coffepos.local',
      password: 'CorrectPass123!',
    });
    if (!challenge.requiresTwoFactor) {
      throw new Error('Expected 2FA challenge');
    }

    expect(mailService.sendLoginOtpEmail).toHaveBeenCalledTimes(1);
    const sentArgs = mailService.sendLoginOtpEmail.mock.calls[0]?.[0] as {
      to: string;
      code: string;
    };
    expect(sentArgs.to).toBe('admin@coffepos.local');
    expect(sentArgs.code).toMatch(/^\d{6}$/);

    prisma.loginOtpChallenge.findUnique.mockResolvedValue(storedChallenge);
    prisma.user.update.mockResolvedValue({});
    const verified = await service.verifyLoginOtp({
      challengeToken: challenge.challengeToken,
      code: sentArgs.code,
    });
    expect(verified.accessToken).toBe('signed-jwt');
  });

  it('enforces resend cooldown and per-user sliding-window send limits', async () => {
    process.env.AUTH_2FA_ENABLED = 'true';
    process.env.AUTH_2FA_EMAIL_ENABLED = 'false';
    process.env.AUTH_2FA_RESEND_COOLDOWN_SECONDS = '60';
    process.env.AUTH_2FA_MAX_SENDS_PER_WINDOW = '5';

    prisma.loginOtpChallenge.findUnique.mockResolvedValue({
      id: 'ch-1',
      userId: 'u1',
      rememberMe: true,
      consumedAt: null,
      lastSentAt: new Date(),
      user: {
        id: 'u1',
        email: 'admin@coffepos.local',
        name: 'Admin',
        isActive: true,
      },
    });

    await expect(
      service.resendLoginOtp({ challengeToken: 'raw-token' }),
    ).rejects.toThrow(HttpException);

    // Simulate cooldown elapsed, but sliding window cap already reached.
    prisma.loginOtpChallenge.findUnique.mockResolvedValue({
      id: 'ch-1',
      userId: 'u1',
      rememberMe: true,
      consumedAt: null,
      lastSentAt: new Date(Date.now() - 120_000),
      user: {
        id: 'u1',
        email: 'admin@coffepos.local',
        name: 'Admin',
        isActive: true,
      },
    });
    prisma.loginOtpChallenge.count.mockResolvedValue(5);

    await expect(
      service.resendLoginOtp({ challengeToken: 'raw-token' }),
    ).rejects.toThrow(HttpException);
  });

  it('increments tokenVersion on changePassword and logout', async () => {
    const hash = await argon2.hash('OldPass123!');
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      passwordHash: hash,
    });
    prisma.user.update.mockResolvedValue({});

    await service.changePassword('u1', {
      currentPassword: 'OldPass123!',
      newPassword: 'NewPassword123!',
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u1' },
        data: expect.objectContaining({
          tokenVersion: { increment: 1 },
        }),
      }),
    );

    await service.logout({
      id: 'u-cashier',
      email: 'c@local',
      name: 'Cashier',
      phone: null,
      avatarUrl: null,
      isActive: true,
      role: { id: 'r', name: 'cashier', label: 'Cashier' },
      permissions: [],
      branches: [],
      impersonatedBy: { id: 'u-admin', email: 'a@local', name: 'Admin' },
    });

    expect(prisma.user.update).toHaveBeenLastCalledWith({
      where: { id: 'u-admin' },
      data: { tokenVersion: { increment: 1 } },
    });
  });

  it('allows super-admin to impersonate any active user with impersonatorTv', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'u-cashier',
        email: 'cashier@coffepos.local',
        name: 'Cashier A',
        phone: null,
        avatarUrl: null,
        isActive: true,
        tokenVersion: 1,
        role: {
          id: 'r-cashier',
          name: 'cashier',
          label: 'Cashier',
          permissions: [{ permission: { key: 'branch:read' } }],
        },
        branches: [
          {
            isDefault: true,
            branch: { id: 'b1', code: 'HQ-01', name: 'Main', isActive: true },
          },
        ],
      })
      .mockResolvedValueOnce({ tokenVersion: 4 });

    const actor = {
      id: 'u-super',
      email: 'superadmin@superadmin.com',
      name: 'Super Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      role: { id: 'r-super', name: 'super-admin', label: 'Super Admin' },
      permissions: [],
      branches: [],
      impersonatedBy: null,
    };

    const result = await service.impersonateUser('u-cashier', actor);

    expect(jwtService.signAsync).toHaveBeenCalledWith(
      {
        sub: 'u-cashier',
        email: 'cashier@coffepos.local',
        tv: 1,
        impersonatedBy: 'u-super',
        impersonatorTv: 4,
      },
      { expiresIn: '2h' },
    );
    expect(result.user.impersonatedBy).toEqual({
      id: 'u-super',
      email: 'superadmin@superadmin.com',
      name: 'Super Admin',
    });
  });

  it('blocks non-super-admin from impersonating a user with higher permissions', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'u-admin',
        email: 'admin@coffepos.local',
        name: 'Org Admin',
        phone: null,
        avatarUrl: null,
        isActive: true,
        tokenVersion: 0,
        role: {
          id: 'r-admin',
          name: 'admin',
          label: 'Admin',
          permissions: [
            { permission: { key: 'user:manage' } },
            { permission: { key: 'role:manage' } },
          ],
        },
        branches: [
          {
            isDefault: true,
            branch: { id: 'b1', code: 'HQ-01', name: 'Main', isActive: true },
          },
        ],
      })
      .mockResolvedValueOnce({ tokenVersion: 0 });

    const branchMgr = {
      id: 'u-mgr',
      email: 'mgr@coffepos.local',
      name: 'Branch Mgr',
      phone: null,
      avatarUrl: null,
      isActive: true,
      role: { id: 'r-mgr', name: 'branch-manager', label: 'Branch Manager' },
      permissions: ['user:manage', 'branch:read'],
      branches: [
        { id: 'b1', code: 'HQ-01', name: 'Main', isDefault: true, isActive: true },
      ],
      impersonatedBy: null,
    };

    await expect(
      service.impersonateUser('u-admin', branchMgr),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks nested impersonation', async () => {
    const impersonatedActor = {
      id: 'u-cashier',
      email: 'cashier@coffepos.local',
      name: 'Cashier A',
      phone: null,
      avatarUrl: null,
      isActive: true,
      role: { id: 'r-cashier', name: 'cashier', label: 'Cashier' },
      permissions: ['user:manage'],
      branches: [],
      impersonatedBy: {
        id: 'u-super',
        email: 'superadmin@superadmin.com',
        name: 'Super Admin',
      },
    };

    await expect(
      service.impersonateUser('u-other', impersonatedActor),
    ).rejects.toThrow(BadRequestException);
  });

  it('issues a bounded 8h token on exitImpersonation and checks admin privileges', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-super',
      email: 'superadmin@superadmin.com',
      name: 'Super Admin',
      phone: null,
      avatarUrl: null,
      isActive: true,
      tokenVersion: 2,
      role: {
        id: 'r-super',
        name: 'super-admin',
        label: 'Super Admin',
        permissions: [],
      },
      branches: [],
    });

    await service.exitImpersonation({
      id: 'u-cashier',
      email: 'cashier@local',
      name: 'Cashier',
      phone: null,
      avatarUrl: null,
      isActive: true,
      role: { id: 'r-c', name: 'cashier', label: 'Cashier' },
      permissions: [],
      branches: [],
      impersonatedBy: {
        id: 'u-super',
        email: 'superadmin@superadmin.com',
        name: 'Super Admin',
      },
    });

    expect(jwtService.signAsync).toHaveBeenCalledWith(
      {
        sub: 'u-super',
        email: 'superadmin@superadmin.com',
        tv: 2,
      },
      { expiresIn: '8h' },
    );
  });
});
