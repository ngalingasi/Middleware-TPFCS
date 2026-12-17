// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 17/12/2026
// │ Pre-auth token: proves the password step passed, required by send-otp and verify-otp
// └──────────────────────────────────────────────────────────────────────────┘

const jwt = require('jsonwebtoken');

const AUDIENCE = 'otp-preauth';
const EXPIRES_IN = process.env.PREAUTH_EXPIRES_IN || '10m';

// Issued by validate-credentials after the password is right. It is not a session token:
// it has a different audience and no user_sessions row, so the API will not accept it for anything else.
function signPreauth(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { audience: AUDIENCE, expiresIn: EXPIRES_IN });
}

// returns { userId } or null
function verifyPreauth(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { audience: AUDIENCE });
    return decoded && decoded.userId ? { userId: decoded.userId } : null;
  } catch (err) {
    return null;
  }
}

module.exports = { signPreauth, verifyPreauth };
