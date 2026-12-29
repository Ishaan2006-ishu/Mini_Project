const database = 'mockmate_dev';

function developmentUri(value) {
  let target;
  try { target = new URL(value); } catch { throw Error('Invalid development Atlas URI.'); }
  if (target.protocol !== 'mongodb+srv:' || !target.hostname.toLowerCase().endsWith('.mongodb.net') ||
      target.hash || [...target.searchParams.keys()].some(k => k.toLowerCase() === 'dbname')) {
    throw Error('Use an Atlas SRV connection string without a dbName option.');
  }
  target.pathname = '/' + database;
  return target.href;
}

function manualFeatures() {
  if (process.env.NODE_ENV !== 'development' || !process.argv.includes('--development')) return false;
  try { return developmentUri(process.env.MONGO_URI) === process.env.MONGO_URI; }
  catch { return false; }
}

async function provision(db) {
  if (db.databaseName !== database || !manualFeatures()) throw Error('Refusing non-development database.');
  await require('../services/companyCatalogue').installReferences(db);
  const users = db.collection('users');
  await users.createIndex({ email: 1 }, { unique: true });
  await users.createIndex({ googleSub: 1 }, { unique: true, sparse: true });
  await db.collection('transactions').createIndex({ razorpayOrderId: 1 }, { unique: true });
  await db.collection('lablimits').createIndex({expiresAt:1},{expireAfterSeconds:0});
  await db.collection('coderuns').createIndex({user:1,createdAt:-1});
  await db.collection('fullmocks').createIndex({user:1,createdAt:-1});
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(c => c.name));
  for (const name of ['wallets', 'ledgerentries', 'creditreservations', 'entitlements', 'paymentclaims',
    'prepplans', 'fullmocks', 'coderuns', 'lablimits', 'webhookevents', 'sessions', 'resumeassets']) {
    if (existing.has(name)) continue;
    try { await db.createCollection(name); }
    catch (error) { if (error.code !== 48) throw error; }
  }
}
module.exports = { database, developmentUri, manualFeatures, provision };
