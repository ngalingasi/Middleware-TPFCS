// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ OTP model
// └──────────────────────────────────────────────────────────────────────────┘

const crypto = require('crypto');
const db = require('../config/database');

// Backs the 3-step OTP login flow: validate-credentials -> send-otp -> verify-otp
class Otp {
  async saveOtp({ email, otpCode, expiryMinutes }) {
    // Invalidate any previous unused OTP for this email first
    await db.query('UPDATE otp_verifications SET used = 1 WHERE email = ? AND used = 0', [email]);

    const [result] = await db.query(
      `INSERT INTO otp_verifications (email, otp_code, expires_at, used)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), 0)`,
      [email, otpCode, expiryMinutes]
    );
    return { id: result.insertId };
  }

  // Spends one guess against the newest live OTP for this email, then reports whether the code was right.
  // The guess is counted BEFORE the code is compared, in a single UPDATE, so a burst of parallel requests
  // can never get more than maxAttempts comparisons out of one OTP.
  // Returns { ok: true, id } | { ok: false, reason: 'none' | 'locked' | 'wrong' }
  async checkCode({ email, otpCode, maxAttempts }) {
    const [rows] = await db.query(
      `SELECT id, otp_code FROM otp_verifications
       WHERE email = ? AND used = 0 AND expires_at > NOW()
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [email]
    );
    if (rows.length === 0) return { ok: false, reason: 'none' };
    const row = rows[0];

    const [spent] = await db.query(
      'UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = ? AND used = 0 AND attempts < ?',
      [row.id, maxAttempts]
    );
    if (spent.affectedRows === 0) {
      await this.markUsed(row.id); // out of guesses: this code is dead, a new one must be requested
      return { ok: false, reason: 'locked' };
    }

    const a = Buffer.from(String(row.otp_code));
    const b = Buffer.from(String(otpCode));
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);
    return match ? { ok: true, id: row.id } : { ok: false, reason: 'wrong' };
  }

  // for the send-otp cooldown: seconds since the newest OTP was created (null if none), and how many in the last hour
  async sendStats({ email }) {
    const [rows] = await db.query(
      `SELECT COUNT(*) AS lastHour,
              TIMESTAMPDIFF(SECOND, MAX(created_at), NOW()) AS secondsSinceLast
       FROM otp_verifications
       WHERE email = ? AND created_at > DATE_SUB(NOW(), INTERVAL 1 HOUR)`,
      [email]
    );
    return {
      lastHour: Number(rows[0].lastHour) || 0,
      secondsSinceLast: rows[0].secondsSinceLast === null ? null : Number(rows[0].secondsSinceLast),
    };
  }

  async markUsed(id) {
    await db.query('UPDATE otp_verifications SET used = 1 WHERE id = ?', [id]);
  }

  async cleanExpired() {
    await db.query('DELETE FROM otp_verifications WHERE expires_at < DATE_SUB(NOW(), INTERVAL 1 HOUR)');
  }
}

module.exports = new Otp();
