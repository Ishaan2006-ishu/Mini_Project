const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const client = new OAuth2Client();

async function verify(credential) {
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience || typeof credential !== 'string' || !credential || credential.length > 8192) return null;
  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience });
    const data = ticket.getPayload();
    if (!data || data.aud !== audience || data.email_verified !== true ||
        !['accounts.google.com', 'https://accounts.google.com'].includes(data.iss) ||
        typeof data.sub !== 'string' || !data.sub || data.sub.length > 255 ||
        typeof data.email !== 'string' || data.email.length > 254 ||
        !/^[\w.-]+@[\w.-]+\.\w{2,}$/.test(data.email) ||
        !Number.isFinite(data.exp) || data.exp * 1000 <= Date.now()) return null;
    const name = typeof data.name === 'string' ? data.name.trim().slice(0, 120) : '';
    return { googleSub: data.sub, email: data.email.toLowerCase(), name: name.length >= 2 ? name : 'Student' };
  } catch { return null; }
}

// Schema initialization must never build this index on a shared deployment.
async function ready() {
  if (!process.env.GOOGLE_CLIENT_ID) return false;
  const indexes = await User.collection.indexes();
  const unique = field => indexes.some(i => i.unique && !i.partialFilterExpression &&
    i.key[field] === 1 && Object.keys(i.key).length === 1 && (field !== 'googleSub' || i.sparse));
  return unique('googleSub') && unique('email');
}
module.exports = { verify, ready };
