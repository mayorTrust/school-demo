import rateLimit from 'express-rate-limit';

function stripOperators(val) {
  if (Array.isArray(val)) {
    return val.map(stripOperators);
  }
  if (val && typeof val === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = stripOperators(v);
    }
    return clean;
  }
  return val;
}

export function sanitizeInput(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = stripOperators(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = stripOperators(req.query);
  }
  next();
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a few minutes and try again.' },
});

export const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

export function verifyCsrfOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const hasBearer = req.headers.authorization && req.headers.authorization.startsWith('Bearer ');
  if (hasBearer) return next();

  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const hasCustomHeader = Boolean(req.headers['x-requested-with']);

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return next();
    } catch {
      return res.status(403).json({ error: 'Invalid request origin' });
    }
  }
  if (hasCustomHeader) return next();
  return res.status(403).json({ error: 'Cross-origin request verification failed' });
}
