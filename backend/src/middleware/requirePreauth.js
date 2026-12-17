// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 17/12/2026
// │ Requires the pre-auth token from validate-credentials (body.preauthToken) before send-otp / verify-otp
// └──────────────────────────────────────────────────────────────────────────┘

const { verifyPreauth } = require('../utils/otpToken');

function requirePreauth(req, res, next) {
  const preauth = verifyPreauth(req.body && req.body.preauthToken);
  if (!preauth) {
    return res.status(401).json({
      success: false,
      code: 'PREAUTH_EXPIRED',
      message: 'Session expired. Please sign in again.',
    });
  }
  req.preauth = preauth;
  next();
}

module.exports = { requirePreauth };
