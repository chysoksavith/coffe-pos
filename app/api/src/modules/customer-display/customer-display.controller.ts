import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Sse,
  UseGuards,
  type MessageEvent,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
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
import { CustomerDisplayService } from './customer-display.service.js';
import { CreateDisplaySessionDto } from './dto/create-display-session.dto.js';
import { UpdateDisplayStateDto } from './dto/update-display-state.dto.js';

@Controller('customer-display')
export class CustomerDisplayController {
  constructor(
    private readonly customerDisplayService: CustomerDisplayService,
  ) {}

  /** Creates a branch-scoped customer display pairing session for the cashier POS. */
  @Post('sessions')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('customer_display:manage')
  async createSession(
    @Body() dto: CreateDisplaySessionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const session = await this.customerDisplayService.createSession(dto, actor);
    return sendSuccess(session, 'Customer display session created');
  }

  /** Returns the current pairing status and connected tablet count for a session. */
  @Get('sessions/:code/status')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('customer_display:manage')
  getSessionStatus(
    @Param('code') code: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const status = this.customerDisplayService.getSessionStatus(code, actor);
    return sendSuccess(status, 'Customer display status fetched');
  }

  /** Pushes the latest POS order snapshot to all customer tablets paired with the session. */
  @Post('sessions/:code/state')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('customer_display:manage')
  updateState(
    @Param('code') code: string,
    @Body() dto: UpdateDisplayStateDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = this.customerDisplayService.updateState(code, dto, actor);
    return sendSuccess(result, 'Customer display state updated');
  }

  /** Closes a customer display pairing session and disconnects paired tablets. */
  @Delete('sessions/:code')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('customer_display:manage')
  closeSession(
    @Param('code') code: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = this.customerDisplayService.closeSession(code, actor);
    return sendSuccess(result, 'Customer display session closed');
  }

  /** Validates a pairing code before a customer tablet subscribes to the SSE stream. */
  @Get('sessions/:code/validate')
  @RateLimit(RATE_LIMITS.PUBLIC_READ)
  validateSession(@Param('code') code: string) {
    const result = this.customerDisplayService.validateSession(code);
    return sendSuccess(result, 'Customer display session valid');
  }

  /** Streams live customer-facing order snapshots to a paired tablet over SSE. */
  @Sse('sessions/:code/stream')
  @RateLimit(RATE_LIMITS.PUBLIC_READ)
  streamSession(@Param('code') code: string): Observable<MessageEvent> {
    return this.customerDisplayService.streamSession(code);
  }
}
