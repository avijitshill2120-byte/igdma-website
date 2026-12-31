import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

/**
 * Baseline production HTTP security headers.
 * Intentionally omits X-Frame-Options so embedded iframe previews continue to work.
 */
export function securityHeadersMiddleware(isProd: boolean) {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
    );
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    }
    next();
  };
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight in-memory sliding-window rate limiter keyed by client IP + bucket name.
 * Requires `app.set('trust proxy', 1)` when running behind cPanel Apache/Passenger/Cloudflare.
 */
export function createRateLimiter(options: {
  name: string;
  windowMs: number;
  max: number;
  message?: string;
}) {
  const buckets = new Map<string, RateBucket>();

  // Periodic cleanup to keep memory bounded in long-running Node processes.
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, Math.max(options.windowMs, 60_000));
  if (typeof timer.unref === 'function') timer.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.name}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      res.setHeader('X-RateLimit-Limit', String(options.max));
      res.setHeader('X-RateLimit-Remaining', String(options.max - 1));
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, options.max - existing.count);
    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (existing.count > options.max) {
      const retryAfter = Math.ceil((existing.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfter)));
      res.status(429).json({
        error: options.message || 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }

    next();
  };
}

/**
 * Validates outbound webhook URLs against SSRF (blocks non-HTTPS/HTTP, loopback,
 * link-local metadata, and private RFC1918 IP ranges).
 */
export function validateSafeWebhookUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, reason: 'Webhook URL is empty.' };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Webhook URL is not a valid URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Webhook URL must use https:// or http://.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^fc00:|^fd/i.test(host)
  ) {
    return { ok: false, reason: 'Webhook URL cannot target private or local addresses.' };
  }

  return { ok: true, url: parsed };
}

/**
 * Sends a signed JSON webhook payload to CRM_WEBHOOK_URL with a 6s timeout.
 */
export async function sendSignedWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>,
  secret?: string
): Promise<{ ok: boolean; status?: number; message: string }> {
  const check = validateSafeWebhookUrl(webhookUrl);
  if (!check.ok) {
    return { ok: false, message: check.reason };
  }

  const body = JSON.stringify(payload);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'IGDMA-Web/1.0',
  };

  if (secret && secret.trim()) {
    const signature = crypto
      .createHmac('sha256', secret.trim())
      .update(body)
      .digest('hex');
    headers['X-IGDMA-Signature'] = `sha256=${signature}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const upstream = await fetch(check.url.toString(), {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });
    return {
      ok: upstream.ok,
      status: upstream.status,
      message: upstream.ok
        ? `Webhook delivered (HTTP ${upstream.status}).`
        : `Webhook endpoint returned HTTP ${upstream.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Could not reach webhook endpoint.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function isValidEmail(raw: string): boolean {
  return raw.length >= 5 && raw.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw);
}
