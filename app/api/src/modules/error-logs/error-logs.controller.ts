import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Query,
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
import { sendList, sendSuccess } from '../../common/utils/api-response.js';
import { ActivityLogsService } from '../activity-logs/activity-logs.service.js';
import { ListErrorLogsDto } from './dto/list-error-logs.dto.js';
import { ReportErrorDto } from './dto/report-error.dto.js';
import { ErrorLogsService } from './error-logs.service.js';

@Controller('error-logs')
export class ErrorLogsController {
  constructor(
    private readonly errorLogsService: ErrorLogsService,
    private readonly activityLogsService: ActivityLogsService,
  ) {}

  /** Records an error reported from the web frontend and sends a Telegram alert. */
  @Post('report')
  @RateLimit(RATE_LIMITS.STRICT)
  async report(@Body() dto: ReportErrorDto, @Req() req: Request) {
    const user = (req as { user?: { sub?: string } }).user;
    const log = await this.errorLogsService.recordError({
      source: dto.source ?? 'WEB',
      level: dto.level ?? 'ERROR',
      statusCode: dto.statusCode,
      method: dto.method,
      path: dto.path,
      message: dto.message,
      stack: dto.stack,
      context: dto.context,
      userId: user?.sub,
    });
    return sendSuccess({ id: log.id }, 'Error logged');
  }

  /** Returns aggregated error monitoring metrics and 7-day trend for admins. */
  @Get('stats')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('error-log:read')
  async getStats() {
    const stats = await this.errorLogsService.getStats();
    return sendSuccess(stats, 'Error log stats fetched');
  }

  /** Lists paginated error logs for admins. */
  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('error-log:read')
  async findAll(@Query() query: ListErrorLogsDto) {
    const { items, meta } = await this.errorLogsService.listErrorLogs(query);
    return sendList(
      items,
      meta.total,
      meta.page,
      meta.limit,
      'Error logs fetched',
    );
  }

  /** Triggers manual cleanup of old error logs beyond retention days. */
  @Post('cleanup')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('error-log:manage')
  async cleanup(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('days') days?: string,
  ) {
    const parsedDays = days ? Number.parseInt(days, 10) : undefined;
    const result = await this.errorLogsService.cleanupOldLogs(
      parsedDays && Number.isFinite(parsedDays) ? parsedDays : undefined,
    );
    void this.activityLogsService.record({
      userId: actor.id,
      action: 'ERROR_LOGS_CLEANUP',
      targetType: 'ErrorLog',
      summary: `Cleaned up ${result.deletedCount} error logs older than ${result.retentionDays} days`,
    });
    return sendSuccess(result, 'Old error logs cleaned up');
  }

  /** Clears all recorded error logs. */
  @Delete()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('error-log:manage')
  async clearAll(@CurrentUser() actor: AuthenticatedUser) {
    const result = await this.errorLogsService.clearAllLogs();
    void this.activityLogsService.record({
      userId: actor.id,
      action: 'ERROR_LOGS_CLEARED',
      targetType: 'ErrorLog',
      summary: `Cleared ${result.deletedCount} error logs`,
    });
    return sendSuccess(result, 'All error logs cleared');
  }
}
