import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { AsyncLocalStorage } from 'node:async_hooks';

interface RecordedQuery {
  sql: string;
  durationMs: number;
}

interface QueryProfileStore {
  queries: RecordedQuery[];
}

export interface QueryProfileSummary {
  totalQueries: number;
  duplicateQueries: number;
  totalDbMs: number;
  duplicates: Array<{ sql: string; count: number }>;
}

const queryStore = new AsyncLocalStorage<QueryProfileStore>();
const logger = new Logger('QueryProfiler');

/** Returns true when query profiling is enabled via env in non-production/non-test environments. */
export function isQueryProfilerEnabled(): boolean {
  if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test') {
    return false;
  }
  const flag = process.env.ENABLE_QUERY_PROFILER?.trim().toLowerCase();
  if (flag === 'false' || flag === '0' || flag === 'off') {
    return false;
  }
  return true;
}

/** Records a Prisma SQL query into the active request's AsyncLocalStorage store. */
export function recordQuery(sql: string, durationMs: number): void {
  const store = queryStore.getStore();
  if (!store) {
    return;
  }
  store.queries.push({ sql, durationMs });
}

/** Computes total queries, duplicate/N+1 counts, and DB time for a list of recorded queries. */
export function summarizeQueryProfile(
  queries: RecordedQuery[],
): QueryProfileSummary {
  const counts = new Map<string, number>();
  let totalDbMs = 0;

  for (const item of queries) {
    totalDbMs += item.durationMs;
    const normalized = item.sql.trim();
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  const duplicates: Array<{ sql: string; count: number }> = [];
  let duplicateQueries = 0;

  for (const [sql, count] of counts.entries()) {
    if (count > 1) {
      duplicateQueries += count - 1;
      duplicates.push({ sql, count });
    }
  }

  return {
    totalQueries: queries.length,
    duplicateQueries,
    totalDbMs: Math.round(totalDbMs * 100) / 100,
    duplicates,
  };
}

/** Express middleware that profiles Prisma queries per HTTP request in development. */
export function queryProfilerMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!isQueryProfilerEnabled()) {
    next();
    return;
  }

  const store: QueryProfileStore = { queries: [] };
  const startedAt = performance.now();

  queryStore.run(store, () => {
    const originalEnd = res.end.bind(res);
    res.end = ((...args: Parameters<Response['end']>) => {
      if (!res.headersSent && store.queries.length > 0) {
        const summary = summarizeQueryProfile(store.queries);
        const totalReqMs =
          Math.round((performance.now() - startedAt) * 100) / 100;
        res.setHeader('X-Debug-Queries', String(summary.totalQueries));
        res.setHeader(
          'X-Debug-Duplicate-Queries',
          String(summary.duplicateQueries),
        );
        res.setHeader('X-Debug-Db-Ms', String(summary.totalDbMs));
        res.setHeader('X-Debug-Req-Ms', String(totalReqMs));
      }
      return originalEnd(...args);
    }) as Response['end'];

    res.on('finish', () => {
      const summary = summarizeQueryProfile(store.queries);
      if (summary.totalQueries === 0) {
        return;
      }

      const totalReqMs =
        Math.round((performance.now() - startedAt) * 100) / 100;
      const msg = `${req.method} ${req.originalUrl} ${res.statusCode} — ${summary.totalQueries} queries (${summary.duplicateQueries} duplicate), DB ${summary.totalDbMs}ms / Total ${totalReqMs}ms`;

      if (summary.duplicateQueries > 0) {
        logger.warn(msg);
        for (const dup of summary.duplicates) {
          logger.warn(`  [x${dup.count}] ${dup.sql}`);
        }
      } else {
        logger.log(msg);
      }
    });

    next();
  });
}
