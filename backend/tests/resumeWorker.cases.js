// Separate process so the normal backend suite never gains subprocess permission.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pipeline } = require('../services/resume/files');
const docs = require('./resumeDocuments');

assert.equal(process.permission?.has('net'), false);
test('isolated resume worker extracts synthetic PDF and DOCX and handles an image-only page', async () => {
  assert.match(await pipeline.parse(docs.pdf(), 'pdf'), /JavaScript/);
  assert.match(await pipeline.parse(await docs.docx(), 'docx'), /Fixture University/);
  assert.equal(await pipeline.parse(docs.pdf(''), 'pdf'), '');
});
test('isolated resume worker rejects oversized text and expanded DOCX content', async () => {
  const text = await docs.docx({ 'word/document.xml':
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' +
    'a'.repeat(30001) + '</w:t></w:r></w:p></w:body></w:document>' });
  await assert.rejects(pipeline.parse(text, 'docx'), { status: 422 });
  const archive = await docs.docx({ 'word/media/image.png': Buffer.alloc(24 * 1024 * 1024) });
  await assert.rejects(pipeline.parse(archive, 'docx'), { status: 422 });
});
