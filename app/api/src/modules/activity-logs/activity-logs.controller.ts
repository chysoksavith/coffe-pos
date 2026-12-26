import { Controller, Delete, Get, Post, Query, UseGuards } from '@nestjs/common';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { sendList, sendSuccess } from '../../common/utils/api-response.js';
import { ActivityLogsService } from './activity-logs.service.js';
import { ListActivityLogsDto } from './dto/list-activity-logs.dto.js';

@Controller('activity-logs')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ActivityLogsController {
  constructor(private readonly activityLogsService: ActivityLogsService) {}

  /** Returns aggregated activity monitoring metrics and 7-day trend. */
  @Get('stats')
  @RequirePermissions('activity-log:read')
  async getStats() {
    const stats = await this.activityLogsService.getStats();
    return sendSuccess(stats, 'Activity log stats fetched');
  }

  /** Lists paginated user and admin activity logs. */
  @Get()
  @RequirePermissions('activity-log:read')
  async findAll(@Query() query: ListActivityLogsDto) {
    const { items, meta } = await this.activityLogsService.listActivityLogs(query);
    return sendList(items, meta.total, meta.page, meta.limit, 'Activity logs fetched');
  }

  /** Triggers manual cleanup of old activity logs beyond retention days. */
  @Post('cleanup')
  @RequirePermissions('activity-log:manage')
  async cleanup(@Query('days') days?: string) {
    const parsedDays = days ? Number.parseInt(days, 10) : undefined;
    const result = await this.activityLogsService.cleanupOldLogs(
      parsedDays && Number.isFinite(parsedDays) ? parsedDays : undefined,
    );
    return sendSuccess(result, 'Old activity logs cleaned up');
  }

  /** Clears all recorded activity logs. */
  @Delete()
  @RequirePermissions('activity-log:manage')
  async clearAll() {
    const result = await this.activityLogsService.clearAllLogs();
    return sendSuccess(result, 'All activity logs cleared');
  }
}
