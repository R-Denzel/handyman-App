// Per-process guard for the single-server pilot. Use a shared store when scaling to multiple instances.
export function rateLimit({ windowMs = 60000, max = 30 } = {}) {
  const attempts = new Map();
  return (req, res, next) => {
    const now = Date.now();
    for (const [key, value] of attempts) if (value.reset <= now) attempts.delete(key);
    const key = req.ip;
    const value = attempts.get(key) || { count: 0, reset: now + windowMs };
    attempts.set(key, value);
    if (++value.count > max) {
      res.set('Retry-After', String(Math.ceil((value.reset - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
    }
    next();
  };
}
