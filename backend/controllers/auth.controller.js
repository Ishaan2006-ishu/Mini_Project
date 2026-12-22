const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const otp = require('../services/otp.service');
const { AUTH_CONSTANTS, APP_CONSTANTS } = require('../utils/constants');

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const invalidCode = res => fail(res, 400, 'Invalid or expired code. Request a new code if needed.');
const validPassword = value => typeof value === 'string' && value.length >= 6 &&
  Buffer.byteLength(value, 'utf8') <= 72;

exports.register = async (req, res) => {
  const { name, email, password } = req.body;
  if (typeof name !== 'string' || name.trim().length < 2 || name.length > 120) {
    return fail(res, 400, 'Enter a name between 2 and 120 characters.');
  }
  if (!validPassword(password)) {
    return fail(res, 400, 'Password must be at least 6 characters and at most 72 bytes.');
  }
  if (await User.findOne({ email })) {
    return fail(res, 409, 'This email is already registered. Please login.');
  }

  await otp.issue(email, 'registration', {
    name: name.trim(),
    password: await bcrypt.hash(password, AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS),
  });
  res.status(200).json({ success: true, message: 'OTP sent. Please verify to complete registration.' });
};

exports.verifyOtp = async (req, res) => {
  const { email, otp: code } = req.body;
  const record = await otp.consume(email, 'registration', code);
  if (!record) return invalidCode(res);

  await User.create({ email, name: record.name, password: record.password });
  res.status(201).json({ success: true, message: 'Email verified! Please login to continue.' });
};

exports.resendOtp = async (req, res) => {
  const sent = await otp.issue(req.body.email, 'registration');
  if (!sent) return fail(res, 400, 'No active registration. Please register again.');
  res.status(200).json({ success: true, message: 'New OTP sent.' });
};

exports.forgotPassword = async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if (user) await otp.issue(email, 'reset_password', { name: user.name });
  res.status(200).json({
    success: true, message: 'If the account exists, a reset code will be sent.',
  });
};

exports.resetPassword = async (req, res) => {
  const { email, otp: code, password } = req.body;
  if (!validPassword(password)) {
    return fail(res, 400, 'Password must be at least 6 characters and at most 72 bytes.');
  }
  if (!await otp.consume(email, 'reset_password', code)) return invalidCode(res);

  const hash = await bcrypt.hash(password, AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS);
  const user = await User.findOneAndUpdate(
    { email }, { $set: { password: hash }, $inc: { tokenVersion: 1 } }, { runValidators: true }
  );
  if (!user) return invalidCode(res);
  res.status(200).json({ success: true, message: 'Password reset successfully. Please login with your new password.' });
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (typeof password !== 'string' || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const token = jwt.sign({ id: user._id, version: user.tokenVersion ?? 0 }, process.env.JWT_SECRET, {
      expiresIn: APP_CONSTANTS.JWT_EXPIRES_IN,
    });

    res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: { id: user._id, name: user.name, email: user.email, isPremium: user.isPremium },
    });
  } catch (err) {
    next(err);
  }
};


// ── GET /api/auth/me ──────────────────────────────────────
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isPremium: user.isPremium,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};


// ── PATCH /api/auth/me ───────────────────────────────────
exports.updateMe = async (req, res, next) => {
  try {
    const name = req.body?.name;

    if (typeof name !== 'string' || name.trim().length < 2 || name.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'Enter a name between 2 and 120 characters.',
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { name: name.trim() },
      { returnDocument: 'after', runValidators: true }
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isPremium: user.isPremium,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
};