// Rate limiting utility
// In-memory rate limiting for MVP (per-process)
// Adapted from TatT pattern

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

const LIMITS: Record<string, RateLimitConfig> = {
  default: { windowMs: 60_000, maxRequests: 60 },
  create: { windowMs: 60_000, maxRequests: 10 },
  generate: { windowMs: 60_000, maxRequests: 5 },
  enhance: { windowMs: 60_000, maxRequests: 10 },
};

export function checkRateLimit(
  req: Request,
  action: string = 'default'
): { allowed: boolean; remaining: number; resetAt: number } {
  const config = LIMITS[action] || LIMITS.default;
  const ip = getClientIp(req);
  const key = `${action}:${ip}`;

  const now = Date.now();
  const entry = store.get(key);

  if (!entry || entry.resetAt < now) {
    store.set(key, { count: 1, resetAt: now + config.windowMs });
    return { allowed: true, remaining: config.maxRequests - 1, resetAt: now + config.windowMs };
  }

  entry.count++;
  if (entry.count > config.maxRequests) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  return { allowed: true, remaining: config.maxRequests - entry.count, resetAt: entry.resetAt };
}

export function rateLimitResponse(result: { remaining: number; resetAt: number }): Response {
  return Response.json(
    {
      error: 'Rate limit exceeded',
      code: 'RATE_LIMITED',
      remaining: result.remaining,
      resetAt: new Date(result.resetAt).toISOString(),
    },
    {
      status: 429,
      headers: { 'X-RateLimit-Remaining': String(result.remaining) },
    }
  );
}

function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'local';
}
