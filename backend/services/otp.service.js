const { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } = require('node:crypto');
const Otp = require('../models/Otp');
const { AUTH_CONSTANTS: config } = require('../utils/constants');
const { sendOtpEmail } = require('../utils/sendEmail');

// Reuse the existing unique _id index for one slot per email and purpose.
// Old plaintext documents have random IDs and expire through the existing TTL.
function slot(email, purpose) {
  const _id = createHash('sha256').update(JSON.stringify([email, purpose])).digest('hex').slice(0, 24);
  return { _id, email, purpose };
}

function digest(email, purpose, nonce, code) {
  return createHmac('sha256', process.env.JWT_SECRET)
    .update(JSON.stringify(['mockmate-otp-v1', email, purpose, nonce, code]))
    .digest('hex');
}

function active(email, purpose) {
  return {
    ...slot(email, purpose),
    createdAt: { $gt: new Date(Date.now() - config.OTP_EXPIRY_SECONDS * 1000) },
    attempts: { $lt: config.OTP_MAX_ATTEMPTS },
  };
}

async function issue(email, purpose, details) {
  const min = 10 ** (config.OTP_LENGTH - 1);
  const code = String(randomInt(min, min * 10));
  const nonce = randomBytes(16).toString('hex');
  const fields = { nonce, otpHash: digest(email, purpose, nonce, code), createdAt: new Date() };

  // Resend rotates the code in place without restoring failed attempts or
  // recreating a consumed challenge. New requests replace the whole slot.
  const record = details
    ? await Otp.findOneAndUpdate(slot(email, purpose),
      { $set: { ...fields, ...details, attempts: 0 } }, { upsert: true, returnDocument: 'after' })
    : await Otp.findOneAndUpdate(active(email, purpose), { $set: fields }, { returnDocument: 'after' });
  if (!record) return false;
  try {
    await sendOtpEmail(email, record.name, code, purpose);
  } catch {
    await Otp.deleteOne({ ...slot(email, purpose), nonce });
    throw new Error('Unable to deliver verification email. Please try again.');
  }
  return true;
}

async function consume(email, purpose, code) {
  if (typeof code !== 'string' || code.length !== config.OTP_LENGTH || !/^\d+$/.test(code)) return null;
  // Reserve an attempt before comparing so concurrent guesses share the cap.
  const filter = active(email, purpose);
  const record = await Otp.findOneAndUpdate(filter, { $inc: { attempts: 1 } }, { returnDocument: 'after' });
  if (!record) return null;
  const candidate = digest(email, purpose, record.nonce, code);
  if (!timingSafeEqual(Buffer.from(candidate), Buffer.from(record.otpHash))) return null;
  // Only the winner may act on this code. A concurrent resend changes nonce.
  return Otp.findOneAndDelete({
    ...slot(email, purpose), nonce: record.nonce,
    createdAt: { $gt: new Date(Date.now() - config.OTP_EXPIRY_SECONDS * 1000) },
  });
}

module.exports = { issue, consume };
