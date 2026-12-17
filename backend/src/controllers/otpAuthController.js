// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ OTP auth controller
// └──────────────────────────────────────────────────────────────────────────┘

const crypto = require('crypto');
const { clientIp } = require('../utils/clientIp');
const { signPreauth } = require('../utils/otpToken');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const User = require('../models/User');
const UserSession = require('../models/UserSession');
const Otp = require('../models/Otp');
const emailService = require('../services/emailService');
const smsService = require('../services/smsService');

const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10);
const OTP_MAX_ATTEMPTS = parseInt(process.env.OTP_MAX_ATTEMPTS || '5', 10);
const OTP_RESEND_COOLDOWN_SECONDS = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10);
const OTP_MAX_PER_HOUR = parseInt(process.env.OTP_MAX_PER_HOUR || '5', 10);

// crypto.randomInt, not Math.random: the OTP must not be predictable
function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function maskEmail(email) {
  return email.replace(/(.{2})(.*)(@.*)/, (_, a, b, c) => a + '*'.repeat(Math.max(b.length, 3)) + c);
}

function maskPhone(phone) {
  const clean = String(phone).replace(/\D/g, '');
  if (clean.length < 6) return '****';
  return clean.slice(0, 3) + '*'.repeat(clean.length - 6) + clean.slice(-3);
}

async function validateCredentials(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { login, password } = req.body;

    const user = await User.findByUsernameOrEmail(login);
    if (!user || user.status !== 'ACTIVE') {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (user.must_change_password) {
      return res.status(200).json({
        success: false,
        mustChangePassword: true,
        message: 'You must change your password before continuing',
      });
    }

    const channels = [];
    if (user.email) channels.push({ type: 'email', display: maskEmail(user.email), label: 'Email' });
    if (user.mobile) channels.push({ type: 'sms', display: maskPhone(user.mobile), label: 'SMS' });

    if (channels.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No OTP delivery channel is configured for this account. Contact an administrator.',
      });
    }

    return res.json({
      success: true,
      message: 'Credentials valid. Please choose an OTP delivery channel.',
      data: { channels, preauthToken: signPreauth(user.id) },
    });
  } catch (error) {
    console.error('validateCredentials error:', error);
    res.status(500).json({ success: false, message: 'Failed to validate credentials' });
  }
}

// step 2 of 3: generate the OTP and send it over the chosen channel
async function sendOtp(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { channel } = req.body;

    if (!['email', 'sms'].includes(channel)) {
      return res.status(400).json({ success: false, message: 'channel must be "email" or "sms"' });
    }

    // req.preauth comes from requirePreauth: the password step was passed in the last few minutes
    const user = await User.findById(req.preauth.userId);
    if (!user || user.status !== 'ACTIVE') {
      return res.status(401).json({ success: false, code: 'PREAUTH_EXPIRED', message: 'Session expired. Please sign in again.' });
    }

    // cooldown + hourly cap per account: each send costs an SMS / email and gives an attacker fresh guesses
    const stats = await Otp.sendStats({ email: user.email });
    if (stats.secondsSinceLast !== null && stats.secondsSinceLast < OTP_RESEND_COOLDOWN_SECONDS) {
      const retryAfter = OTP_RESEND_COOLDOWN_SECONDS - stats.secondsSinceLast;
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ success: false, message: `Please wait ${retryAfter}s before requesting another code.`, retryAfter });
    }
    if (stats.lastHour >= OTP_MAX_PER_HOUR) {
      res.set('Retry-After', '3600');
      return res.status(429).json({ success: false, message: 'Too many codes requested. Please try again later.', retryAfter: 3600 });
    }

    Otp.cleanExpired().catch(() => {});

    const otpCode = generateOtp();
    await Otp.saveOtp({ email: user.email, otpCode, expiryMinutes: OTP_EXPIRY_MINUTES });

    if (channel === 'email') {
      await emailService.sendOtpEmail(user.email, otpCode, OTP_EXPIRY_MINUTES);
      return res.json({
        success: true,
        message: 'OTP sent to your email',
        data: { channel: 'email', maskedContact: maskEmail(user.email) },
      });
    }

    // channel === 'sms'
    if (!user.mobile) {
      return res.status(400).json({ success: false, message: 'No phone number on record for this account' });
    }

    await smsService.sendSmsBrandBox(
      `Your Middleware login OTP is: ${otpCode}. Valid for ${OTP_EXPIRY_MINUTES} minutes. Do not share this code.`,
      [user.mobile]
    );

    return res.json({
      success: true,
      message: 'OTP sent via SMS',
      data: { channel: 'sms', maskedContact: maskPhone(user.mobile) },
    });
  } catch (error) {
    console.error('sendOtp error:', error);
    res.status(500).json({ success: false, message: 'Failed to send OTP' });
  }
}

async function verifyOtp(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { otp } = req.body;

    const user = await User.findById(req.preauth.userId);
    if (!user || user.status !== 'ACTIVE') {
      return res.status(401).json({ success: false, code: 'PREAUTH_EXPIRED', message: 'Session expired. Please sign in again.' });
    }

    const check = await Otp.checkCode({ email: user.email, otpCode: otp, maxAttempts: OTP_MAX_ATTEMPTS });
    if (!check.ok) {
      const message = check.reason === 'locked'
        ? 'Too many wrong codes. Please request a new one.'
        : 'Invalid or expired OTP. Please request a new one.';
      return res.status(401).json({ success: false, message });
    }

    const validOtp = { id: check.id };

    await Otp.markUsed(validOtp.id);

    const token = jwt.sign(
      { userId: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await UserSession.create({
      userId: user.id,
      token,
      ipAddress: clientIp(req),
      userAgent: req.headers['user-agent'],
      expiresAt,
    });

    await User.updateLastLogin(user.id);

    return res.json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
        },
      },
    });
  } catch (error) {
    console.error('verifyOtp error:', error);
    res.status(500).json({ success: false, message: 'Failed to verify OTP' });
  }
}

module.exports = { validateCredentials, sendOtp, verifyOtp };
