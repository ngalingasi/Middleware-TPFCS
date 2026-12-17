// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Auth routes
// └──────────────────────────────────────────────────────────────────────────┘

const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const authController = require('../controllers/authController');
const otpAuthController = require('../controllers/otpAuthController');
const { requirePreauth } = require('../middleware/requirePreauth');
const { clientIp } = require('../utils/clientIp');
const { rateLimit, byIp, byLogin, byPreauthUser } = require('../middleware/rateLimit');

// Brute-force limits (in memory, per process). nginx and fail2ban add a second layer in front of these.
const TEN_MIN = 10 * 60 * 1000;
const ipPassword  = rateLimit({ windowMs: TEN_MIN, max: 20, key: byIp('pw-ip'),    message: 'Too many sign-in attempts. Please wait a few minutes.' });
const loginPassword = rateLimit({ windowMs: TEN_MIN, max: 10, key: byLogin('pw-login'), message: 'Too many sign-in attempts for this account. Please wait a few minutes.' });
const ipOtp       = rateLimit({ windowMs: TEN_MIN, max: 30, key: byIp('otp-ip'),   message: 'Too many attempts. Please wait a few minutes.' });
const userSend    = rateLimit({ windowMs: TEN_MIN, max: 10, key: byPreauthUser('otp-send'),   message: 'Too many codes requested. Please wait a few minutes.' });
const userVerify  = rateLimit({ windowMs: TEN_MIN, max: 15, key: byPreauthUser('otp-verify'), message: 'Too many wrong codes. Please wait a few minutes.' });

// Password-only login skips the OTP step, so it is OFF unless ALLOW_PASSWORD_ONLY_LOGIN=true (break-glass,
// e.g. while both SMS and email are down). Turn it back off afterwards. Every use is written to the log.
function passwordOnlyLoginGate(req, res, next) {
  if (process.env.ALLOW_PASSWORD_ONLY_LOGIN !== 'true') {
    return res.status(403).json({
      success: false,
      message: 'Password-only sign-in is disabled. Please sign in with a one-time code.',
    });
  }
  console.warn(`[SECURITY] password-only login used by "${req.body && req.body.username}" from ${clientIp(req)}`);
  next();
}

router.post(
  '/login',
  ipPassword,
  passwordOnlyLoginGate,
  loginPassword,
  [
    body('username').notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required')
  ],
  authController.login
);

router.post('/logout', authenticate, authController.logout);

// OTP 2FA login (3-step flow) - alternative to plain /login above

router.post(
  '/validate-credentials',
  ipPassword,
  loginPassword,
  [
    body('login').notEmpty().withMessage('Username or email is required'),
    body('password').notEmpty().withMessage('Password is required')
  ],
  otpAuthController.validateCredentials
);

// send-otp and verify-otp take the pre-auth token from validate-credentials, not a bare username
router.post(
  '/send-otp',
  ipOtp,
  requirePreauth,
  userSend,
  [
    body('channel').isIn(['email', 'sms']).withMessage('channel must be "email" or "sms"')
  ],
  otpAuthController.sendOtp
);

router.post(
  '/verify-otp',
  ipOtp,
  requirePreauth,
  userVerify,
  [
    body('otp').isLength({ min: 6, max: 6 }).withMessage('OTP must be 6 digits').isNumeric().withMessage('OTP must be numeric')
  ],
  otpAuthController.verifyOtp
);

router.get('/me', authenticate, authController.getCurrentUser);

router.post(
  '/change-password',
  authenticate,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
  ],
  authController.changePassword
);

router.post(
  '/register',
  authenticate,
  [
    body('username').isLength({ min: 3 }).withMessage('Username must be at least 3 characters'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('fullName').notEmpty().withMessage('Full name is required'),
    body('mobile').optional({ values: 'falsy' }).custom((v) => !!require('../utils/phone').normalize(v)).withMessage('Mobile must be a Tanzanian number, e.g. 0712345678 or 255712345678'),
    body('role').isIn(['ADMIN', 'USER', 'VIEWER']).withMessage('Invalid role')
  ],
  authController.register
);

module.exports = router;
