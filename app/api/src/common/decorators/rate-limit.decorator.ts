import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rate_limit';
export const SKIP_RATE_LIMIT_KEY = 'skip_rate_limit';

export interface RateLimitOptions {
  /** Maximum number of requests allowed within the window. */
  limit: number;
  /** Time window duration in milliseconds. */
  ttlMs: number;
}

/** Standard rate-limit presets for public and user-facing endpoints. */
export const RATE_LIMITS = {
  PUBLIC_READ: { limit: 60, ttlMs: 60_000 },
  USER_WRITE: { limit: 30, ttlMs: 60_000 },
  USER_MUTATION: { limit: 20, ttlMs: 60_000 },
  STRICT: { limit: 10, ttlMs: 60_000 },
} as const satisfies Record<string, RateLimitOptions>;

/** Sets a custom rate limit (max requests per time window) on a controller or route. */
export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_KEY, options);

/** Skips global rate limiting for a controller or route. */
export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);
