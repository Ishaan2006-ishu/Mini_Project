const sessions = require('../services/authSession');
const account = require('../services/account');
const google = require('../services/googleIdentity');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const otp = require('../services/otp.service');
const { AUTH_CONSTANTS } = require('../utils/constants');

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

  await User.create({
    name: name.trim(), email, welcomeEligible: true,
    password: await bcrypt.hash(password, AUTH_CONSTANTS.BCRYPT_SALT_ROUNDS),
  });
  res.status(201).json({ success: true, message: 'Account created. Please sign in.' });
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
    { email }, { $unset: sessions.clear, $set: { password: hash }, $inc: { tokenVersion: 1 } }, { runValidators: true }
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
    if (!user?.password) {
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

    return await sessions.begin(res, user);
  } catch (err) { next(err); }
};

exports.google = async (req, res) => {
  if (!await google.ready()) return fail(res, 503, 'Google sign-in is not configured.');
  const identity = await google.verify(req.body?.credential);
  if (!identity) return fail(res, 401, 'Could not verify Google identity.');
  const { googleSub, email } = identity;
  if (req.body.link === true) {
    const user = await User.findById(req.user.id).select('+password');
    if (!user?.password || user.email !== email || user.googleSub ||
        typeof req.body.password !== 'string' || !await bcrypt.compare(req.body.password, user.password)) {
      return fail(res, 403, 'Confirm your password and use the same Google email.');
    }
    const linked = await User.findOneAndUpdate({ _id: user._id, email, googleSub: null,
      password: user.password }, { $set: { googleSub } }, { returnDocument: 'after' });
    if (!linked) return fail(res, 409, 'Account changed. Reload your profile.');
    return res.json({ success: true, user: account.profile(linked) });
  }
  let user = await User.findOne({ googleSub });
  if (!user) {
    if (await User.exists({ email })) {
      return fail(res, 409, 'Sign in with your password and link Google from Profile.');
    }
    user = await User.create({ ...identity, welcomeEligible: true });
  }
  return sessions.begin(res, user);
};

exports.getMe = (req, res) => res.json({ success: true, user: account.profile(req.user) });

exports.updateMe = async (req, res) => {
  const fields = account.parseProfile(req.body);
  if (!fields) return fail(res, 400, 'Check your profile fields and try again.');
  const user = await User.findByIdAndUpdate(req.user.id, { $set: fields },
    { returnDocument: 'after', runValidators: true });
  if (!user) return fail(res, 404, 'User not found.');
  res.json({ success: true, user: account.profile(user) });
};

exports.exportMe = async (req, res) => {
  res.attachment('mockmate-data.json').json(await account.exportData(req.user));
};

exports.deleteRequest = async (req, res) => {
  if (req.body?.confirm !== true) return fail(res, 400, 'Confirmation required.');
  const user = await account.requestDeletion(req.user);
  if (!user) return fail(res, 404, 'User not found.');
  res.status(202).json({ success: true, user: account.profile(user) });
};
