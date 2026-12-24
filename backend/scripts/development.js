// npm run dev deliberately never inherits the deployment database, signing key or billing policy.
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const dotenv = require('dotenv');
const { MongoClient } = require('mongoose').mongo;
const { port, address, replica, uri } = require('../config/local');
const root = path.resolve(__dirname, '..');
const local = path.join(root, '.local');
const db = path.join(local, 'database');
const settings = path.join(root, '.env.development.local');
const secret = () => randomBytes(32).toString('hex');
const offers = [100, 250].map(credits => ({
  kind: 'pack', planId: 'sandbox-' + credits, name: credits + ' practice credits',
  amount: credits * 10, credits,
}));

function configure() {
  if (process.env.NODE_ENV === 'production') throw Error('Use npm start for deployment.');
  if (!fs.existsSync(settings)) {
    if (fs.existsSync(path.join(db, 'WiredTiger'))) {
      throw Error('Restore .env.development.local before reopening the local database.');
    }
    fs.writeFileSync(settings, [
      'JWT_SECRET=' + secret(), 'RESUME_STORAGE_KEY=' + secret(),
      'DEV_DEMO_EMAILS=student@example.test', 'DEV_CREDIT_PRICES={}',
      'DEV_BILLING_OFFERS=' + JSON.stringify(offers),
      'RESUME_SCANNER=' + (process.platform === 'win32' ? 'amsi' : 'clamd'),
      'RESUME_AI=true', 'DEV_LOCAL_REPAIR=true', '',
    ].join('\n'), { flag: 'wx', mode: 0o600 });
  }
  const config = dotenv.parse(fs.readFileSync(settings));
  dotenv.config({ path: path.join(root, '.env'), quiet: true });
  for (const key of ['JWT_SECRET', 'RESUME_STORAGE_KEY', 'DEV_DEMO_EMAILS', 'DEV_CREDIT_PRICES',
    'DEV_BILLING_OFFERS', 'RESUME_SCANNER', 'DEV_LOCAL_REPAIR']) process.env[key] = config[key] || '';
  if (!/^[a-f0-9]{64}$/.test(config.JWT_SECRET) || !/^[a-f0-9]{64}$/.test(config.RESUME_STORAGE_KEY)) {
    throw Error('Restore local secrets in .env.development.local before continuing.');
  }
  Object.assign(process.env, {
    NODE_ENV: 'development', MONGO_URI: uri, PORT: '5800', CORS_ORIGIN: 'http://localhost:3000',
    DEV_CREDITS: 'true', DEV_STARTER_POLICY: 'demo', RESUME_UPLOADS: 'true',
    RESUME_AI: String(config.RESUME_AI === 'true' && !!(process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY)),
  });
  if (process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_URL) {
    process.env.OPENROUTER_API_URL = 'https://openrouter.ai/api/v1';
  }
  if (!process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')) {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
  }
  require('../services/pricing').prices();
  require('../services/pricing').catalogue();
}

async function prepareDatabase() {
  fs.mkdirSync(db, { recursive: true });
  const standalone = 'mongodb://' + address + '/?directConnection=true';
  const probe = new MongoClient(standalone, { serverSelectionTimeoutMS: 1200 });
  try {
    try { await probe.connect(); } catch {
      const executable = path.join(local, process.platform === 'win32' ? 'mongod.exe' : 'mongod');
      const child = spawn(fs.existsSync(executable) ? executable : 'mongod', [
        '--dbpath', db, '--bind_ip', '127.0.0.1', '--port', String(port), '--replSet', replica,
        '--logpath', path.join(local, 'mongo.log'), '--logappend', '--wiredTigerCacheSizeGB', '0.25',
        '--setParameter', 'diagnosticDataCollectionEnabled=false',
      ], {
        detached: true, windowsHide: true, stdio: 'ignore',
        env: Object.fromEntries(Object.entries(process.env).filter(([key]) =>
          ['PATH', 'SYSTEMROOT', 'TEMP', 'TMP', 'HOME'].includes(key.toUpperCase()))),
      });
      await new Promise((resolve, reject) => {
        child.once('error', () => reject(Error('Install mongod on PATH or in backend/.local.')));
        child.once('spawn', resolve);
      });
      child.unref();
    }
  } finally { await probe.close(); }
  const admin = new MongoClient(standalone, { serverSelectionTimeoutMS: 15000 });
  try {
    const command = data => admin.db('admin').command(data);
    const { parsed } = await command({ getCmdLineOpts: 1 });
    if (path.resolve(parsed.storage.dbPath) !== db || parsed.net.bindIp !== '127.0.0.1' ||
        parsed.replication?.replSet !== replica) throw Error('Unexpected MongoDB on local development port.');
    const hello = await command({ hello: 1 });
    if (!hello.setName && hello.isreplicaset) {
      await command({ replSetInitiate: { _id: replica, members: [{ _id: 0, host: address }] } });
    }
    const { config } = await command({ replSetGetConfig: 1 });
    if (config.members.length !== 1 || config.members[0].host !== address) throw Error('Unexpected replica members.');
  } finally { await admin.close(); }
  const connection = new MongoClient(uri);
  try {
    let primary = false;
    for (let i = 0; i < 60 && !primary; i++) {
      primary = (await connection.db('admin').command({ hello: 1 })).isWritablePrimary;
      if (!primary) await new Promise(resolve => setTimeout(resolve, 250));
    }
    if (!primary) throw Error('Local primary unavailable.');
    const database = connection.db();
    const users = database.collection('users');
    await database.collection('transactions').createIndex({ razorpayOrderId: 1 }, { unique: true });
    if (!await database.listCollections({ name: 'paymentclaims' }).hasNext()) {
      await database.createCollection('paymentclaims');
    }
    await users.createIndex({ email: 1 }, { unique: true });
    await users.createIndex({ googleSub: 1 }, { unique: true, sparse: true });
  } finally { await connection.close(); }
}

async function start() {
  configure();
  if (process.platform === 'win32' && process.env.RESUME_SCANNER === 'amsi') {
    fs.mkdirSync(local, { recursive: true });
    const compiler = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    const result = require('node:child_process').spawnSync(compiler, ['/nologo', '/target:library', '/out:' + path.join(local, 'ResumeScan.dll'),
      path.join(__dirname, 'ResumeScan.cs')], { windowsHide: true });
    if (result.status !== 0) throw Error('Install the .NET compiler or configure clamd.');
  }
  await prepareDatabase();
  console.log('Isolated local database on ' + address + ' | Test credits only');
  const monitor = require('nodemon');
  monitor({ exec: process.platform === 'win32' ? 'node --use-system-ca' : 'node', script: 'server.js', args: ['--isolated'], ignore: ['.local/**'] });
  monitor.on('quit', () => process.exit());
}
if (require.main === module) start().catch(error => {
  console.error('Local startup failed.', error.code || 'Check mongod, local port and .env.development.local.',
    /^(Install |Restore |Unexpected |Use npm )/.test(error.message) ? error.message : '');
  process.exitCode = 1;
});
module.exports = { configure };
