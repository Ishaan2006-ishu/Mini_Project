const crypto = require('node:crypto');
const net = require('node:net');
const { fork, spawn } = require('node:child_process');
const path = require('node:path');

const limit = 10 * 1024 * 1024;
const types = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
class ResumeError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function check(ok, status, message) {
  if (!ok) throw new ResumeError(status, message);
}

function configured() {
  return process.env.RESUME_UPLOADS === 'true' && /^[a-f0-9]{64}$/i.test(process.env.RESUME_STORAGE_KEY || '') &&
    (process.env.RESUME_SCANNER === 'clamd' || windowsScanner());
}

// Keep authenticated ciphertext in the same private document as the version.
// The object cannot be substituted across accounts or versions.
function cipherKey() {
  check(/^[a-f0-9]{64}$/i.test(process.env.RESUME_STORAGE_KEY || ''), 503, 'Private storage unavailable.');
  return Buffer.from(process.env.RESUME_STORAGE_KEY, 'hex');
}
const storage = {
  seal(bytes, owner, id) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', cipherKey(), iv);
    cipher.setAAD(Buffer.from(owner + ':' + id));
    const data = Buffer.concat([cipher.update(bytes), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]);
  },
  open(blob, owner, id) {
    const decipher = crypto.createDecipheriv('aes-256-gcm', cipherKey(), blob.subarray(0, 12));
    decipher.setAuthTag(blob.subarray(12, 28));
    decipher.setAAD(Buffer.from(owner + ':' + id));
    return Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()]);
  },
};

function windowsScanner() {
  return process.platform === 'win32' && process.env.NODE_ENV === 'development' &&
    process.env.MONGO_URI === require('../../config/local').uri && process.env.RESUME_SCANNER === 'amsi';
}

function scanWindows(bytes, format) {
  return new Promise((resolve, reject) => {
    const exe = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const child = spawn(exe, ['-NoProfile', '-NonInteractive', '-Command',
      'Add-Type -Path .\\ResumeScan.dll -ErrorAction Stop; exit [ResumeScan]::Read($env:FORMAT, [int]$env:SIZE)'], {
      cwd: path.resolve(__dirname, '../../.local'),
      windowsHide: true, timeout: 20000, stdio: ['pipe', 'pipe', 'ignore'],
      env: { FORMAT: format, SIZE: String(bytes.length), SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP },
    });
    let reply = '';
    child.once('error', reject);
    child.stdin.once('error', reject);
    child.stdout.on('data', data => { reply += data; });
    child.once('close', code => {
      if (code !== 0 || !['CLEAN', 'REJECT'].includes(reply.trim())) return reject(Error('scan'));
      resolve(reply.trim() === 'CLEAN');
    });
    child.stdin.end(bytes);
  });
}

// Local ClamAV INSTREAM. Only the exact clean verdict permits parsing.
function scan(bytes, format) {
  if (windowsScanner()) return scanWindows(bytes, format);
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: '127.0.0.1', port: 3310 });
    const timer = setTimeout(() => socket.destroy(Error('timeout')), 15000);
    let reply = '';
    socket.on('connect', () => {
      socket.write('zINSTREAM\0');
      for (let offset = 0; offset < bytes.length; offset += 65536) {
        const part = bytes.subarray(offset, offset + 65536);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(part.length);
        socket.write(size);
        socket.write(part);
      }
      socket.write(Buffer.alloc(4));
    });
    socket.on('data', chunk => {
      reply += chunk.toString('ascii');
      if (reply.length > 1024) return socket.destroy(Error('scan'));
      if (!reply.includes('\0')) return;
      if (reply === 'stream: OK\0') resolve(true);
      else if (reply.endsWith(' FOUND\0')) resolve(false);
      else reject(Error('scan'));
      socket.destroy();
    });
    socket.on('error', reject);
    socket.on('close', () => { clearTimeout(timer); reject(Error('closed')); });
  });
}

function parse(bytes, format) {
  return new Promise((resolve, reject) => {
    const file = require.resolve('./parser');
    const child = fork(file, [], {
      serialization: 'advanced', silent: true, windowsHide: true, env: {},
      execArgv: ['--permission', '--allow-addons', '--max-old-space-size=192',
        '--allow-fs-read=' + file, '--allow-fs-read=' + path.resolve(__dirname, '../../node_modules')],
    });
    child.stdout.resume();
    child.stderr.resume();
    const timer = setTimeout(() => child.kill(), 15000);
    const fail = () => reject(new ResumeError(422, 'Cannot safely read this document. Try a simpler PDF or DOCX.'));
    child.once('error', () => { clearTimeout(timer); fail(); });
    child.on('exit', () => { clearTimeout(timer); fail(); });
    child.once('message', result => {
      if (typeof result === 'string' && result.length <= 30000) resolve(result);
      else fail();
      child.kill();
    });
    child.send({ bytes, format });
  });
}

const pipeline = { scan, parse };
async function ingest(bytes, name, type) {
  check(configured(), 503, 'Uploads require private storage and malware scanning.');
  check(Buffer.isBuffer(bytes) && bytes.length, 400, 'Choose a non-empty document.');
  check(bytes.length <= limit, 413, 'Choose a file up to 10 MB.');
  check(typeof name === 'string' && /^[^/\\:\x00-\x1f\x7f]{1,120}\.(pdf|docx)$/i.test(name),
    415, 'Choose a PDF or DOCX filename.');
  const format = name.split('.').pop().toLowerCase();
  const signature = format === 'pdf' ? '%PDF-' : 'PK\x03\x04';
  check(type === types[format] && bytes.subarray(0, signature.length).toString('latin1') === signature,
    415, 'Document contents must match the file type.');
  const clean = await pipeline.scan(bytes, format).catch(() => null);
  check(clean !== false, 422, 'The security scan rejected this document.');
  check(clean === true, 503, 'Security scan unavailable. No file was saved.');
  const text = await pipeline.parse(bytes, format);
  check(typeof text === 'string' && text.length <= 30000, 422, 'Invalid extraction.');
  return { text, format, hash: crypto.createHash('sha256').update(bytes).digest('hex') };
}
module.exports = { limit, types, ResumeError, check, configured, storage, pipeline, ingest };
