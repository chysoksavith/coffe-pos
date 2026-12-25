import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import {
  RATE_LIMIT_KEY,
  type RateLimitOptions,
  SKIP_RATE_LIMIT_KEY,
} from '../decorators/rate-limit.decorator.js';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const DEFAULT_RATE_LIMIT: RateLimitOptions = {
  limit: 100,
  ttlMs: 60_000,
};

const MAX_STORE_ENTRIES = 10_000;

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly store = new Map<string, RateLimitEntry>();

  constructor(private readonly reflector: Reflector) {}

  /** Enforces per-IP, per-route fixed-window rate limiting and sets standard rate-limit headers. */
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const skip = this.reflector.getAllAndOverride<boolean>(
      SKIP_RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skip) {
      return true;
    }

    const options =
      this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? DEFAULT_RATE_LIMIT;

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const now = Date.now();
    const key = this.buildKey(request, context);
    const existing = this.store.get(key);

    let entry: RateLimitEntry;
    if (!existing || existing.resetAt <= now) {
      this.pruneIfNeeded(now);
      entry = { count: 1, resetAt: now + options.ttlMs };
      this.store.set(key, entry);
    } else {
      existing.count += 1;
      entry = existing;
    }

    const remaining = Math.max(0, options.limit - entry.count);
    const resetSeconds = Math.ceil(entry.resetAt / 1000);

    response.setHeader('X-RateLimit-Limit', String(options.limit));
    response.setHeader('X-RateLimit-Remaining', String(remaining));
    response.setHeader('X-RateLimit-Reset', String(resetSeconds));

    if (entry.count > options.limit) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((entry.resetAt - now) / 1000),
      );
      response.setHeader('Retry-After', String(retryAfterSeconds));
      throw new HttpException(
        'Too many requests, please try again later',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  /** Builds a query-string-independent key from client IP and controller handler. */
  private buildKey(request: Request, context: ExecutionContext): string {
    const ip = request.ip || request.socket?.remoteAddress || 'unknown';
    const controller = context.getClass().name;
    const handler = context.getHandler().name;
    return `${ip}:${controller}:${handler}`;
  }

  /** Evicts expired entries (and oldest entry if still full) to bound memory usage. */
  private pruneIfNeeded(now: number): void {
    if (this.store.size < MAX_STORE_ENTRIES) {
      return;
    }

    for (const [key, entry] of this.store) {
      if (entry.resetAt <= now) {
        this.store.delete(key);
      }
    }

    if (this.store.size >= MAX_STORE_ENTRIES) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
  }
}
