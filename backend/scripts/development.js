// npm run dev reads backend/.env in the server process. No database provisioning.
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const local = path.join(root, '.local');

function configure() {
  const { parsed } = require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
  if (!parsed?.MONGO_URI || parsed.MONGO_URI !== process.env.MONGO_URI) {
    throw Error('Check backend/.env and remove any conflicting shell MONGO_URI.');
  }
  if (process.env.NODE_ENV !== 'development') throw Error('Set NODE_ENV=development for npm run dev.');
  if (!process.env.JWT_SECRET) throw Error('Missing JWT_SECRET in backend/.env.');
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
