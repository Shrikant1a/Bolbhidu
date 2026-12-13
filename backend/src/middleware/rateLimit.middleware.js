const { envConfig } = require('../config/env');

function createRateLimiter({ windowMs, max, keyPrefix = 'api', message }) {
  const buckets = new Map();

  // Periodically prune expired rate-limit windows to avoid memory growth
  const pruneTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (now >= entry.resetAt) {
        buckets.delete(key);
      }
    }
  }, Math.max(30_000, windowMs));
  if (typeof pruneTimer.unref === 'function') {
    pruneTimer.unref();
  }

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const clientKey =
      req.user?.id ||
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${keyPrefix}:${clientKey}`;

    let entry = buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(resetSeconds));
      return res.status(429).json({
        error: message || 'Too many requests. Please slow down and try again shortly.',
        retryAfterSeconds: resetSeconds,
      });
    }

    return next();
  };
}

const apiLimiter = createRateLimiter({
  windowMs: envConfig.rateLimitWindowMs,
  max: envConfig.rateLimitApiMax,
  keyPrefix: 'api',
});

const uploadLimiter = createRateLimiter({
  windowMs: envConfig.rateLimitWindowMs,
  max: envConfig.rateLimitUploadMax,
  keyPrefix: 'upload',
  message: 'Upload rate limit exceeded. Please wait before uploading more files.',
});

const aiProcessingLimiter = createRateLimiter({
  windowMs: envConfig.rateLimitWindowMs,
  max: envConfig.rateLimitAiMax,
  keyPrefix: 'ai',
  message: 'AI processing rate limit exceeded. Please wait before queuing more jobs.',
});

module.exports = {
  createRateLimiter,
  apiLimiter,
  uploadLimiter,
  aiProcessingLimiter,
};
