const { randomBytes } = require('node:crypto');
const { developmentUri } = require('../config/local');
const dotenv = require('dotenv');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const local = path.join(root, '.local');

function settings() {
  const file = path.join(root, '.env.development.local');
  if (!fs.existsSync(file)) {
    const secret = () => randomBytes(32).toString('hex');
    const offers = [100, 250].map(credits => ({
      kind: 'pack', planId: 'sandbox-' + credits, name: credits + ' practice credits',
      amount: credits * 10, credits,
    }));
    fs.writeFileSync(file, [
      'JWT_SECRET=' + secret(), 'RESUME_STORAGE_KEY=' + secret(),
      'DEV_DEMO_EMAILS=student@example.test', 'DEV_CREDIT_PRICES={}',
      'DEV_BILLING_OFFERS=' + JSON.stringify(offers),
      'RESUME_SCANNER=' + (process.platform === 'win32' ? 'amsi' : 'clamd'),
      'RESUME_AI=true', '',
    ].join('\n'), { flag: 'wx', mode: 0o600 });
  }
  const config = dotenv.parse(fs.readFileSync(file));
  if (![config.JWT_SECRET, config.RESUME_STORAGE_KEY].every(value => /^[a-f0-9]{64}$/i.test(value || '')) ||
      config.JWT_SECRET === process.env.JWT_SECRET || config.JWT_SECRET === config.RESUME_STORAGE_KEY) {
    throw Error('Check unique development keys in backend/.env.development.local.');
  }
  return config;
}

function configure() {
  const { parsed } = dotenv.config({ path: path.join(root, '.env'), quiet: true });
  if (!parsed?.MONGO_URI || parsed.MONGO_URI !== process.env.MONGO_URI) {
    throw Error('Check backend/.env and remove any conflicting shell MONGO_URI.');
  }
  if (process.env.NODE_ENV !== 'development') throw Error('Set NODE_ENV=development for npm run dev.');
  const config = settings();
  Object.assign(process.env, {
    MONGO_URI: developmentUri(parsed.MONGO_URI), PORT: '5800', CORS_ORIGIN: 'http://localhost:3000',
    JWT_SECRET: config.JWT_SECRET, RESUME_STORAGE_KEY: config.RESUME_STORAGE_KEY,
    DEV_CREDITS: 'true', DEV_STARTER_POLICY: 'new-students', DEV_DEMO_EMAILS: config.DEV_DEMO_EMAILS || '',
    DEV_CREDIT_PRICES: config.DEV_CREDIT_PRICES || '{}', DEV_BILLING_OFFERS: config.DEV_BILLING_OFFERS || '[]',
    RESUME_SCANNER: config.RESUME_SCANNER || 'clamd', RESUME_UPLOADS: 'true',
    RESUME_AI: String(config.RESUME_AI !== 'false' && Boolean(process.env.OPENROUTER_API_KEY)),
  });
  if (process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_URL) {
    process.env.OPENROUTER_API_URL = 'https://openrouter.ai/api/v1';
  }
  if (!process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')) {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
  }
  try {
    require('../services/pricing').prices();
    require('../services/pricing').catalogue();
  } catch { throw Error('Check development credit prices and sandbox offers.'); }
  if (process.env.RESUME_UPLOADS === 'true' && process.env.RESUME_SCANNER === 'amsi') {
    if (process.platform !== 'win32') throw Error('Configure clamd on this platform.');
    fs.mkdirSync(local, { recursive: true });
    const compiler = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    const result = require('node:child_process').spawnSync(compiler, ['/nologo', '/target:library', '/out:' + path.join(local, 'ResumeScan.dll'),
      path.join(__dirname, 'ResumeScan.cs')], { windowsHide: true });
    if (result.status !== 0) throw Error('Install the .NET compiler or configure clamd.');
  }
}

if (require.main === module) {
  const monitor = require('nodemon');
  monitor({
    exec: process.platform === 'win32' ? 'node --use-system-ca' : 'node',
    script: 'server.js', args: ['--development'], ignore: ['.local/**'],
  });
  monitor.on('quit', () => process.exit());
}
module.exports = { configure };
