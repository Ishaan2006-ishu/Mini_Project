const jwt = require('jsonwebtoken');
const { createHash, randomUUID } = require('node:crypto');
const credits = require('./credits');
const pricing = require('./pricing');
const User = require('../models/User');
const { profile } = require('./account');
const production = process.env.NODE_ENV === 'production';
const name = production ? '__Host-mm_refresh' : 'mm_refresh';
const options = { httpOnly: true, secure: production, path: '/',
  sameSite: production && process.env.REFRESH_CROSS_SITE === 'true' ? 'none' : 'lax' };
const hash = token => createHash('sha256').update(token).digest('hex');
const clear = { refreshHash: 1, refreshFamily: 1, refreshExpires: 1 };
const lifetime = 7 * 86400;

function credential(id, family, exp) {
  return jwt.sign({ id, family, exp, jti: randomUUID(), kind: 'refresh' },
    process.env.JWT_SECRET, { audience: 'mockmate-refresh', algorithm: 'HS256' });
}

function read(req) {
  const cookie = (req.get('Cookie') || '').split(';').map(s => s.trim())
    .find(s => s.startsWith(name + '='));
  if (!cookie) return null;
  const raw = cookie.slice(name.length + 1);
  try {
    const claims = jwt.verify(raw, process.env.JWT_SECRET,
      { algorithms: ['HS256'], audience: 'mockmate-refresh' });
    return claims.kind === 'refresh' ? { ...claims, raw } : null;
  } catch { return null; }
}

function respond(res, user, raw, exp) {
  const token = jwt.sign({ id: user._id, version: user.tokenVersion, kind: 'access' },
    process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '15m' });
  res.cookie(name, raw, { ...options, expires: new Date(exp * 1000) });
  return res.json({ success: true, token, user: profile(user) });
}

// One active family per account. Login, logout and reset supersede old access tokens.
async function begin(res, user) {
  const family = randomUUID();
  const exp = Math.floor(Date.now() / 1000) + lifetime;
  const raw = credential(user._id, family, exp);
  const save = session => User.findOneAndUpdate({
    _id: user._id, tokenVersion: user.tokenVersion || { $in: [0, null] },
  }, { $inc: { tokenVersion: 1 }, $set: { refreshHash: hash(raw), refreshFamily: family,
    refreshExpires: new Date(exp * 1000) } }, { session, returnDocument: 'after' });
  const saved = pricing.enabled() && process.env.DEV_STARTER_POLICY === 'google' && user.googleSub ?
    await credits.atomic(async session => {
      const account = await save(session);
      if (account) await credits.starter(account, session);
      return account;
    }) : await save(null);
  if (!saved) return res.status(409).json({ message: 'Account changed. Sign in again.' });
  return respond(res, saved, raw, exp);
}

async function revoke(claims) {
  await User.updateOne({ _id: claims.id, refreshFamily: claims.family },
    { $unset: clear, $inc: { tokenVersion: 1 } });
}

async function refresh(req, res) {
  const claims = read(req);
  if (claims) {
    const { id, family, exp, raw } = claims;
    const next = credential(id, family, exp);
    const saved = await User.findOneAndUpdate({ _id: id, refreshFamily: family,
      refreshHash: hash(raw), refreshExpires: { $gt: new Date() } },
    { $set: { refreshHash: hash(next) } }, { returnDocument: 'after' });
    if (saved) return respond(res, saved, next, exp);
    await revoke(claims);
  }
  res.clearCookie(name, options);
  return res.status(401).json({ message: 'Session expired. Sign in again.' });
}

async function logout(req, res) {
  const claims = read(req);
  if (claims) await revoke(claims);
  else if (req.get('Authorization')?.startsWith('Bearer ')) {
    // Some browsers reject cross-site cookies. Revoke only this access version.
    let access;
    try {
      access = jwt.verify(req.get('Authorization').slice(7), process.env.JWT_SECRET,
        { algorithms: ['HS256'] });
    } catch { /* Already expired or invalid. */ }
    if (access?.kind === 'access' && Number.isInteger(access.version)) {
      await User.updateOne({ _id: access.id, tokenVersion: access.version },
        { $unset: clear, $inc: { tokenVersion: 1 } });
    }
  }
  res.clearCookie(name, options);
  res.json({ success: true });
}

module.exports = { begin, refresh, logout, clear };
