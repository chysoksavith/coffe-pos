import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import path from 'node:path';
import { AppModule, isObserveEnabled, ObserveInstrument } from './app.module.js';
import {
  isQueryProfilerEnabled,
  queryProfilerMiddleware,
} from './common/debug/query-profiler.js';

/** Sets standard HTTP security headers on every response. */
function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'",
  );
  if (process.env.NODE_ENV === 'production') {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
  }
  next();
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    isObserveEnabled() ? { instrument: ObserveInstrument } : undefined,
  );
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  if (process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1') {
    app.set('trust proxy', 1);
  }
  app.setGlobalPrefix('api/v1');
  app.use(securityHeaders);
  app.use(queryProfilerMiddleware);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    exposedHeaders: [
      'Retry-After',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
      ...(isQueryProfilerEnabled()
        ? [
            'X-Debug-Queries',
            'X-Debug-Duplicate-Queries',
            'X-Debug-Db-Ms',
            'X-Debug-Req-Ms',
          ]
        : []),
    ],
  });
  const uploadDir = path.resolve(
    process.cwd(),
    process.env.UPLOAD_DIR ?? 'uploads',
  );
  app.useStaticAssets(uploadDir, { prefix: '/uploads' });
  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
