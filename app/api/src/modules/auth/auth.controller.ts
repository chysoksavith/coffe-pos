import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import {
  RATE_LIMITS,
  RateLimit,
} from '../../common/decorators/rate-limit.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../../common/types/auth.types.js';
import { sendSuccess } from '../../common/utils/api-response.js';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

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

  /** Signs in a user and returns a JWT access token with role and permissions. */
  @Post('login')
  @RateLimit({ limit: 10, ttlMs: 60_000 })
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto) {
    const result = await this.authService.login(dto);
    return sendSuccess(result, 'Login successful');
  }

  /** Returns the currently authenticated user profile and permissions. */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @RateLimit(RATE_LIMITS.PUBLIC_READ)
  me(@CurrentUser() user: AuthenticatedUser) {
    return sendSuccess(user, 'Current user fetched');
  }

  /** Updates the authenticated user's password. */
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
}
