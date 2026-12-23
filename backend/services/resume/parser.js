// Runs in a disposable process with no inherited credentials or network permission.
const JSZip = require('jszip');
const mammoth = require('mammoth');
const invalid = () => { throw Error('Unsupported document'); };

async function docx(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  const entries = Object.values(zip.files);
  if (entries.length > 300 || !zip.file('word/document.xml') || !zip.file('[Content_Types].xml')) invalid();
  let total = 0;
  const safe = new JSZip();
  for (const entry of entries) {
    if (entry.dir) continue;
    const name = entry.name;
    if (entry.unsafeOriginalName !== name || /\\|^\/|:|vba|activex|embeddings|\.bin$|\.exe$/i.test(name)) invalid();
    const xml = /\.(xml|rels)$/i.test(name);
    if (!xml && !/^(word\/media|docProps)\/[^/]+\.(png|jpe?g|gif|bmp|tiff?|emf|wmf)$/i.test(name)) invalid();
    const chunks = [];
    await new Promise((resolve, reject) => {
      const stream = entry.internalStream('nodebuffer');
      stream.on('data', chunk => {
        total += chunk.length;
        if (total > 24 * 1024 * 1024) {
          stream.pause();
          reject(Error('Expanded archive too large'));
        } else if (xml) chunks.push(chunk);
      }).on('error', reject).on('end', resolve).resume();
    });
    if (!xml) continue;
    const source = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    if (/<!DOCTYPE|<!ENTITY|\0|macroEnabled|vbaProject|oleObject|altChunk|DDEAUTO/i.test(source)) invalid();
    if (name === '[Content_Types].xml' && !source.includes('wordprocessingml.document.main+xml')) invalid();
    if (name === 'word/document.xml' && !/<w:document\b/.test(source)) invalid();
    // Strip relationships, media and ancillary parts from the parser input.
    if (name === 'word/document.xml' || name === '[Content_Types].xml') safe.file(name, source);
  }
  const buffer = await safe.generateAsync({ type: 'nodebuffer' });
  return (await mammoth.extractRawText({ buffer, externalFileAccess: false })).value;
}

async function pdf(bytes) {
  const source = bytes.toString('latin1').replace(/#([a-f\d]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  if (!/%%EOF\s*$/.test(source) || /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA|RichMedia|XFA|Encrypt)\b/i.test(source)) invalid();
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: false });
  try {
    const info = await parser.getInfo();
    if (!info.total || info.total > 40) invalid();
    const result = await parser.getText({ pageJoiner: '' });
    return result.pages.map(page => page.text).join('\n');
  } finally { await parser.destroy(); }
}

async function extract(bytes, format) {
  const text = format === 'pdf' ? await pdf(bytes) : await docx(bytes);
  const clean = text.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim();
  if (clean.length > 30000) invalid();
  return clean;
}
if (require.main === module) {
  process.once('message', async ({ bytes, format }) => {
    try { process.send(await extract(bytes, format)); }
    catch { process.send(null); }
  });
}
module.exports = { extract };
