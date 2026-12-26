import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ListActivityLogsDto } from './dto/list-activity-logs.dto.js';

export interface RecordActivityInput {
  userId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ActivityLogsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ActivityLogsService.name);
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  /** Starts the daily scheduled activity log cleanup job. */
  onModuleInit() {
    this.cleanupTimer = setInterval(() => {
      void this.cleanupOldLogs().catch((err) => {
        this.logger.warn(
          `Scheduled activity log cleanup failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    }, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  /** Stops the scheduled cleanup timer on module shutdown. */
  onModuleDestroy() {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  /** Records an activity log entry safely without throwing on failure. */
  async record(input: RecordActivityInput): Promise<void> {
    try {
      await this.prisma.activityLog.create({
        data: {
          userId: input.userId ?? null,
          action: input.action.slice(0, 64),
          targetType: input.targetType?.slice(0, 64) ?? null,
          targetId: input.targetId?.slice(0, 64) ?? null,
          summary: input.summary.slice(0, 500),
          metadata: (input.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
          ipAddress: input.ipAddress?.slice(0, 64) ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to record activity "${input.action}": ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Lists paginated activity logs with actor info and optional filters. */
  async listActivityLogs(query: ListActivityLogsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where: Prisma.ActivityLogWhereInput = {
      ...(query.action ? { action: query.action } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
      ...(search
        ? {
            OR: [
              { summary: { contains: search, mode: 'insensitive' } },
              { action: { contains: search, mode: 'insensitive' } },
              { targetType: { contains: search, mode: 'insensitive' } },
              { user: { name: { contains: search, mode: 'insensitive' } } },
              { user: { email: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      }),
      this.prisma.activityLog.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /** Returns aggregated activity monitoring metrics and a 7-day daily trend. */
  async getStats() {
    const now = new Date();
    const last24hDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7dDate = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    last7dDate.setUTCHours(0, 0, 0, 0);

    const [total, last24h, recentLogs] = await Promise.all([
      this.prisma.activityLog.count(),
      this.prisma.activityLog.count({ where: { createdAt: { gte: last24hDate } } }),
      this.prisma.activityLog.findMany({
        where: { createdAt: { gte: last7dDate } },
        select: {
          action: true,
          userId: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    const dailyMap = new Map<string, { date: string; count: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, count: 0 });
    }

    const activeUsers24h = new Set<string>();
    const actionMap = new Map<string, number>();
    const userMap = new Map<
      string,
      { userId: string; name: string; email: string; count: number }
    >();

    for (const row of recentLogs) {
      const dayKey = row.createdAt.toISOString().slice(0, 10);
      const bucket = dailyMap.get(dayKey);
      if (bucket) {
        bucket.count += 1;
      }

      if (row.userId && row.createdAt >= last24hDate) {
        activeUsers24h.add(row.userId);
      }

      actionMap.set(row.action, (actionMap.get(row.action) ?? 0) + 1);

      if (row.user) {
        const existing = userMap.get(row.user.id);
        if (existing) {
          existing.count += 1;
        } else {
          userMap.set(row.user.id, {
            userId: row.user.id,
            name: row.user.name,
            email: row.user.email,
            count: 1,
          });
        }
      }
    }

    const actionBreakdown = Array.from(actionMap.entries())
      .map(([action, count]) => ({ action, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const topUsers = Array.from(userMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      total,
      last24h,
      last7d: recentLogs.length,
      uniqueUsers24h: activeUsers24h.size,
      topAction: actionBreakdown[0]?.action ?? null,
      dailySeries: Array.from(dailyMap.values()),
      actionBreakdown,
      topUsers,
    };
  }

  /** Deletes activity logs older than the configured retention period in days. */
  async cleanupOldLogs(retentionDaysOverride?: number) {
    const configuredDays = Number(
      this.configService.get<string>('ACTIVITY_LOG_RETENTION_DAYS') ??
        process.env.ACTIVITY_LOG_RETENTION_DAYS ??
        90,
    );
    const retentionDays =
      retentionDaysOverride && retentionDaysOverride > 0
        ? retentionDaysOverride
        : Number.isFinite(configuredDays) && configuredDays > 0
          ? configuredDays
          : 90;

    const cutoffDate = new Date(
      Date.now() - retentionDays * 24 * 60 * 60 * 1000,
    );

    const result = await this.prisma.activityLog.deleteMany({
      where: { createdAt: { lt: cutoffDate } },
    });

    if (result.count > 0) {
      this.logger.log(
        `Cleaned up ${result.count} activity logs older than ${retentionDays} days`,
      );
    }

    return {
      deletedCount: result.count,
      retentionDays,
      cutoffDate: cutoffDate.toISOString(),
    };
  }

  /** Deletes all recorded activity logs. */
  async clearAllLogs() {
    const result = await this.prisma.activityLog.deleteMany();
    return { deletedCount: result.count };
  }
}
