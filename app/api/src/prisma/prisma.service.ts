import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  isQueryProfilerEnabled,
  recordQuery,
} from '../common/debug/query-profiler.js';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    const connectionString = config.getOrThrow<string>('DATABASE_URL');
    const adapter = new PrismaPg({ connectionString });
    const profiling = isQueryProfilerEnabled();

    super({
      adapter,
      ...(profiling
        ? { log: [{ emit: 'event' as const, level: 'query' as const }] }
        : {}),
    });

    if (profiling) {
      (
        this as unknown as {
          $on: (
            event: 'query',
            cb: (e: { query: string; duration: number }) => void,
          ) => void;
        }
      ).$on('query', (event) => {
        recordQuery(event.query, event.duration);
      });
    }
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
