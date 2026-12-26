import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ListErrorLogsDto } from './dto/list-error-logs.dto.js';
import { TelegramService } from './telegram.service.js';

export interface RecordErrorInput {
  source: 'API' | 'WEB';
  level?: 'ERROR' | 'WARN';
  statusCode?: number;
  method?: string;
  path?: string;
  message: string;
  stack?: string;
  context?: Record<string, unknown>;
  userId?: string;
}

const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ErrorLogsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ErrorLogsService.name);
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly telegramService: TelegramService,
    private readonly configService: ConfigService,
  ) {}

  /** Starts the daily scheduled error log cleanup job. */
  onModuleInit() {
    this.cleanupTimer = setInterval(() => {
      void this.cleanupOldLogs().catch((err) => {
        this.logger.warn(
          `Scheduled error log cleanup failed: ${err instanceof Error ? err.message : String(err)}`,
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

  /** Persists an error log entry and dispatches a Telegram alert asynchronously. */
  async recordError(input: RecordErrorInput) {
    const created = await this.prisma.errorLog.create({
      data: {
        source: input.source,
        level: input.level ?? 'ERROR',
        statusCode: input.statusCode ?? null,
        method: input.method?.slice(0, 16) ?? null,
        path: input.path?.slice(0, 500) ?? null,
        message: input.message.slice(0, 2000),
        stack: input.stack?.slice(0, 10000) ?? null,
        context: (input.context as Prisma.InputJsonValue | undefined) ?? undefined,
        userId: input.userId ?? null,
      },
    });

    void this.telegramService
      .sendErrorAlert({
        id: created.id,
        source: created.source,
        level: created.level,
        statusCode: created.statusCode,
        method: created.method,
        path: created.path,
        message: created.message,
        stack: created.stack,
        createdAt: created.createdAt,
      })
      .then(async (sent) => {
        if (!sent) {
          return;
        }
        await this.prisma.errorLog
          .update({
            where: { id: created.id },
            data: { telegramSent: true },
          })
          .catch(() => undefined);
      });

    return created;
  }

  /** Lists paginated error logs filtered by source and search query. */
  async listErrorLogs(query: ListErrorLogsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();

    const where: Prisma.ErrorLogWhereInput = {
      ...(query.source ? { source: query.source } : {}),
      ...(search
        ? {
            OR: [
              { message: { contains: search, mode: 'insensitive' } },
              { path: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.errorLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.errorLog.count({ where }),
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

  /** Returns aggregated error monitoring metrics and a 7-day daily trend. */
  async getStats() {
    const now = new Date();
    const last24hDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7dDate = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    last7dDate.setUTCHours(0, 0, 0, 0);

    const [total, last24h, apiCount, webCount, telegramDelivered, recentLogs] =
      await Promise.all([
        this.prisma.errorLog.count(),
        this.prisma.errorLog.count({ where: { createdAt: { gte: last24hDate } } }),
        this.prisma.errorLog.count({ where: { source: 'API' } }),
        this.prisma.errorLog.count({ where: { source: 'WEB' } }),
        this.prisma.errorLog.count({ where: { telegramSent: true } }),
        this.prisma.errorLog.findMany({
          where: { createdAt: { gte: last7dDate } },
          select: { source: true, path: true, createdAt: true },
        }),
      ]);

    const dailyMap = new Map<string, { date: string; api: number; web: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, api: 0, web: 0 });
    }

    const routeCounts = new Map<
      string,
      { path: string; source: string; count: number }
    >();
    for (const row of recentLogs) {
      const dayKey = row.createdAt.toISOString().slice(0, 10);
      const bucket = dailyMap.get(dayKey);
      if (bucket) {
        if (row.source === 'API') {
          bucket.api += 1;
        } else {
          bucket.web += 1;
        }
      }
      if (row.path) {
        const routeKey = `${row.source}:${row.path}`;
        const existing = routeCounts.get(routeKey);
        if (existing) {
          existing.count += 1;
        } else {
          routeCounts.set(routeKey, {
            path: row.path,
            source: row.source,
            count: 1,
          });
        }
      }
    }

    const topRoutes = Array.from(routeCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      total,
      last24h,
      last7d: recentLogs.length,
      apiCount,
      webCount,
      telegramDelivered,
      telegramRate: total > 0 ? Math.round((telegramDelivered / total) * 100) : 100,
      dailySeries: Array.from(dailyMap.values()),
      topRoutes,
    };
  }

  /** Deletes error logs older than the configured retention period in days. */
  async cleanupOldLogs(retentionDaysOverride?: number) {
    const configuredDays = Number(
      this.configService.get<string>('ERROR_LOG_RETENTION_DAYS') ??
        process.env.ERROR_LOG_RETENTION_DAYS ??
        30,
    );
    const retentionDays =
      retentionDaysOverride && retentionDaysOverride > 0
        ? retentionDaysOverride
        : Number.isFinite(configuredDays) && configuredDays > 0
          ? configuredDays
          : 30;

    const cutoffDate = new Date(
      Date.now() - retentionDays * 24 * 60 * 60 * 1000,
    );

    const result = await this.prisma.errorLog.deleteMany({
      where: { createdAt: { lt: cutoffDate } },
    });

    if (result.count > 0) {
      this.logger.log(
        `Cleaned up ${result.count} error logs older than ${retentionDays} days`,
      );
    }

    return {
      deletedCount: result.count,
      retentionDays,
      cutoffDate: cutoffDate.toISOString(),
    };
  }

  /** Deletes all recorded error logs. */
  async clearAllLogs() {
    const result = await this.prisma.errorLog.deleteMany();
    return { deletedCount: result.count };
  }
}
