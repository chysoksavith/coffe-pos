import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { RateLimit } from '../../common/decorators/rate-limit.decorator.js';
import { sendSuccess } from '../../common/utils/api-response.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Checks database connectivity and returns HTTP 503 when Postgres is unreachable. */
  @Get()
  @RateLimit({ limit: 30, ttlMs: 60_000 })
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return sendSuccess({ status: 'ok', database: 'connected' }, 'Healthy');
    } catch {
      throw new ServiceUnavailableException('Database disconnected');
    }
  }
}
