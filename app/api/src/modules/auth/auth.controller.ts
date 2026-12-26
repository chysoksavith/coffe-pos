import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import {
  RATE_LIMITS,
  RateLimit,
} from '../../common/decorators/rate-limit.decorator.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { sendSuccess } from '../../common/utils/api-response.js';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResendLoginOtpDto } from './dto/resend-login-otp.dto.js';
import { VerifyLoginOtpDto } from './dto/verify-login-otp.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** Registers a new account using the default role. */
  @Post('register')
  @RateLimit({ limit: 5, ttlMs: 60_000 })
  async register(@Body() dto: RegisterDto) {
    const result = await this.authService.register(dto);
    return sendSuccess(result, 'User registered successfully');
  }

  /** Signs in a user and returns either a JWT session or a 2FA OTP challenge. */
  @Post('login')
  @RateLimit({ limit: 10, ttlMs: 60_000 })
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const result = await this.authService.login(dto, req.ip);
    const message = result.requiresTwoFactor
      ? 'Verification code required'
      : 'Login successful';
    return sendSuccess(result, message);
  }

  /** Verifies a 6-digit login 2FA OTP code and issues a signed JWT access token. */
  @Post('login/verify-otp')
  @RateLimit({ limit: 10, ttlMs: 60_000 })
  @HttpCode(HttpStatus.OK)
  async verifyLoginOtp(@Body() dto: VerifyLoginOtpDto, @Req() req: Request) {
    const result = await this.authService.verifyLoginOtp(dto, req.ip);
    return sendSuccess(result, 'Login successful');
  }

  /** Resends a fresh 6-digit login 2FA OTP code subject to cooldown and rate limits. */
  @Post('login/resend-otp')
  @RateLimit({ limit: 5, ttlMs: 60_000 })
  @HttpCode(HttpStatus.OK)
  async resendLoginOtp(@Body() dto: ResendLoginOtpDto, @Req() req: Request) {
    const result = await this.authService.resendLoginOtp(dto, req.ip);
    return sendSuccess(result, 'Verification code resent');
  }

  /** Returns the currently authenticated user profile and permissions. */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @RateLimit(RATE_LIMITS.PUBLIC_READ)
  me(@CurrentUser() user: AuthenticatedUser) {
    return sendSuccess(user, 'Current user fetched');
  }

  /** Updates the authenticated user's password and revokes prior sessions. */
  @Patch('password')
  @UseGuards(JwtAuthGuard)
  @RateLimit({ limit: 5, ttlMs: 60_000 })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    const result = await this.authService.changePassword(user.id, dto);
    return sendSuccess(result, 'Password updated successfully');
  }

  /** Revokes active JWT sessions for the authenticated account. */
  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logout(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.authService.logout(user);
    return sendSuccess(result, 'Logged out successfully');
  }

  /** Ends an active impersonation session and restores the original admin session. */
  @Post('impersonate/exit')
  @UseGuards(JwtAuthGuard)
  @RateLimit(RATE_LIMITS.STRICT)
  @HttpCode(HttpStatus.OK)
  async exitImpersonation(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.authService.exitImpersonation(user);
    return sendSuccess(result, 'Returned to admin account');
  }

  /** Signs in as a target user for troubleshooting without knowing their password. */
  @Post('impersonate/:userId')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('user:manage')
  @RateLimit(RATE_LIMITS.STRICT)
  @HttpCode(HttpStatus.OK)
  async impersonate(
    @Param('userId') userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.authService.impersonateUser(userId, actor);
    return sendSuccess(result, 'Signed in as target user');
  }
}
