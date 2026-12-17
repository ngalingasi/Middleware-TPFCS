// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 17/12/2026
// │ In-memory rate limiter for login / OTP routes (per IP and per account)
// └──────────────────────────────────────────────────────────────────────────┘

const { clientIp } = require('../utils/clientIp');

// Fixed-window counter held in this process. Fine for one Node process behind nginx; if the API is
// ever run as several processes, the counts are per process and a shared store (Redis) is needed.
function rateLimit({ windowMs, max, key, message }) {
  const hits = new Map(); // key -> { count, resetAt }

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, Math.max(windowMs, 60 * 1000));
  sweep.unref();

  return function limiter(req, res, next) {
    const k = key(req);
    if (!k) return next();

    const now = Date.now();
    let entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(k, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        message: message || 'Too many attempts. Please wait and try again.',
        retryAfter,
      });
    }
    next();
  };
}

const byIp = (prefix) => (req) => `${prefix}:${clientIp(req)}`;

const byLogin = (prefix) => (req) => {
  const login = req.body && (req.body.login || req.body.username);
  return typeof login === 'string' && login ? `${prefix}:${login.trim().toLowerCase()}` : null;
};

const byPreauthUser = (prefix) => (req) => (req.preauth ? `${prefix}:${req.preauth.userId}` : null);

module.exports = { rateLimit, byIp, byLogin, byPreauthUser };
