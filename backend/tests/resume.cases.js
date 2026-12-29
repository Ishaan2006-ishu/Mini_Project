const { test } = require('node:test');
const assert = require('node:assert/strict');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const jwt = require('jsonwebtoken');
const { randomBytes } = require('node:crypto');
const User = require('../models/User');
const Resume = require('../models/ResumeAsset');
const files = require('../services/resume/files');
const parser = require('../services/resume/parser');
const assets = require('../services/resume/assets');
const content = require('../services/resume/content');
const analysis = require('../services/resume/analysis');
const ai = require('../services/interviewAI.service');
const docs = require('./resumeDocuments');
const user = '0123456789abcdef01234567';
const other = '0123456789abcdef01234568';
const report = { strengths: ['Clear examples'], weaknesses: ['Impact unclear'], improvements: ['Quantify outcomes'] };

function fixture(t) {
  process.env.RESUME_UPLOADS = 'true';
  process.env.RESUME_STORAGE_KEY = randomBytes(32).toString('hex');
  process.env.RESUME_SCANNER = 'clamd';
  process.env.RESUME_AI = 'true';
  t.after(() => {
    for (const k of Object.keys(process.env)) if (k.startsWith('RESUME_')) delete process.env[k];
  });
  const scan = t.mock.method(files.pipeline, 'scan', async () => true);
  const parse = t.mock.method(files.pipeline, 'parse', parser.extract);
  const provider = t.mock.method(ai, 'analyzeResume', async () => report);
  const rows = [];
  const student = { id: user };
  t.mock.method(User.collection, 'findOne', async q => ({ _id: q._id, name: 'Student' }));
  t.mock.method(User, 'updateOne', async (q, op) => {
    assert.equal(q._id, user);
    student.selectedResume = op.$set?.selectedResume;
  });
  t.mock.method(Resume.collection, 'insertOne', async doc => {
    rows.push(doc);
    return { acknowledged: true, insertedId: doc._id };
  });
  const find = q => rows.find(row => Object.entries(q).every(([key, value]) => {
    const actual = key === 'operation.key' ? row.operation?.key : row[key];
    if (key === 'processed') return !row.processed.includes(value.$ne);
    return value === null ? actual == null : String(actual) === String(value);
  }));
  t.mock.method(Resume.collection, 'findOne', async q => find(q) || null);
  function apply(q, op) {
    const row = find(q);
    if (!row) return null;
    Object.assign(row, op.$set);
    for (const key in op.$unset) delete row[key];
    for (const key in op.$inc) row[key] += op.$inc[key];
    for (const key in op.$push) row[key].push(op.$push[key]);
    return { ...row };
  }
  t.mock.method(Resume.collection, 'findOneAndUpdate', async (q, op) => apply(q, op));
  t.mock.method(Resume.collection, 'updateOne', async (q, op) => ({ modifiedCount: Number(!!apply(q, op)) }));
  t.mock.method(Resume.collection, 'deleteOne', async q => {
    const row = find(q);
    if (row) rows.splice(rows.indexOf(row), 1);
    return { deletedCount: Number(!!row) };
  });
  const upload = async (retain = false) => assets.upload(user, await docs.docx(), 'Fixture.docx', files.types.docx, retain);
  return { rows, student, upload, scan, parse, provider };
}

module.exports = app => {
  function request(path, method, account, body) {
    const req = new IncomingMessage(new Socket());
    req.method = method;
    req.url = path === '/coach/chat' ? '/api/coach/chat' : '/api/resumes' + path;
    if (Buffer.isBuffer(body)) {
      req.headers['content-type'] = files.types.docx;
      req.headers['content-length'] = String(body.length);
      req.headers['x-resume-name'] = 'synthetic.docx';
      req.push(body);
      req.push(null);
    } else req.body = body;
    if (account) req.headers.authorization = 'Bearer ' + jwt.sign({ id: account }, process.env.JWT_SECRET);
    const res = new ServerResponse(req);
    return new Promise((resolve, reject) => {
      res.end = data => {
        res.emit('finish');
        resolve({ status: res.statusCode, body: JSON.parse(data) });
      };
      app.handle(req, res, () => reject(Error('Unexpected route')));
    });
  }

  test('resume extraction handles inline section headings without dropping project details', () => {
    const data = content.extract('Skills — React, SQL\nKey projects - Portfolio: filter design\nIndustry experience: intern\nEducation: college');
    assert.equal(data.skills, 'React, SQL');
    assert.equal(data.projects, 'Portfolio: filter design');
    assert.equal(data.experience, 'intern');
    assert.equal(data.education, 'college');
  });

  test('resume authentication, type, size, signatures and disabled storage fail closed', async t => {
    const { scan } = fixture(t);
    assert.equal((await request('', 'GET')).status, 401);
    for (const [bytes, name, type, status] of [
      [Buffer.alloc(files.limit + 1), 'a.pdf', files.types.pdf, 413],
      [docs.pdf(), '../a.pdf', files.types.pdf, 415],
      [docs.pdf(), 'a.docx', files.types.docx, 415],
      [docs.pdf(), 'a.pdf', 'text/plain', 415],
      [Buffer.alloc(0), 'a.pdf', files.types.pdf, 400],
    ]) await assert.rejects(files.ingest(bytes, name, type), { status });
    delete process.env.RESUME_STORAGE_KEY;
    await assert.rejects(files.ingest(docs.pdf(), 'a.pdf', files.types.pdf), { status: 503 });
    assert.equal(scan.mock.callCount(), 0);
  });

  test('mentor document previews require authentication and scanning and never create a resume', async t => {
    const { rows, scan } = fixture(t);
    const bytes = await docs.docx();
    assert.equal((await request('/coach/chat', 'POST', null, bytes)).status, 401);
    const result = await request('/coach/chat', 'POST', other, bytes);
    assert.equal(result.status, 200);
    assert.ok(result.body.text.length);
    assert.equal(scan.mock.callCount(), 1);
    scan.mock.mockImplementation(async () => false);
    assert.equal((await request('/coach/chat', 'POST', other, bytes)).status, 422);
    assert.equal(rows.length, 0);
  });

  test('resume authenticated raw upload runs validation before saving and defaults to text only', async t => {
    const { rows, scan } = fixture(t);
    const result = await request('', 'POST', user, await docs.docx());
    assert.equal(result.status, 200);
    assert.equal(result.body.resume.retained, false);
    assert.equal(rows[0].blob, undefined);
    assert.equal(scan.mock.callCount(), 1);
  });

  test('resume scanner rejection and outage never parse or persist bytes', async t => {
    const { scan, parse, rows, upload } = fixture(t);
    scan.mock.mockImplementationOnce(async () => false);
    await assert.rejects(upload(), { status: 422 });
    scan.mock.mockImplementationOnce(async () => { throw Error('private error'); });
    await assert.rejects(upload(), { status: 503 });
    assert.equal(parse.mock.callCount(), 0);
    assert.equal(rows.length, 0);
  });

  test('resume worker rejects macros, XML entities, active PDFs and corrupt archives', async () => {
    for (const extra of [{ 'word/vbaProject.bin': 'dummy' }, { 'word/document.xml': '<!DOCTYPE w>' }]) {
      await assert.rejects(parser.extract(await docs.docx(extra), 'docx'));
    }
    await assert.rejects(parser.extract(docs.pdf('/JavaScript'), 'pdf'));
    await assert.rejects(parser.extract(Buffer.from('invalid'), 'docx'));
  });

  test('resume DOCX fields, owner boundaries, retention, revisions, selection and deletion', async t => {
    const { student, rows, upload } = fixture(t);
    const first = await upload(true);
    const second = await upload();
    assert.equal(first.fields.projects, 'Synthetic portfolio');
    assert.equal(first.fields.education, 'Fixture University');
    assert.equal(first.fields.experience, 'Student developer');
    assert.match(first.fields.skills, /React/);
    assert.ok(!first.blob && !first.hash);
    assert.equal(second.retained, false);
    const path = '/' + first.id;
    assert.equal((await request(path, 'GET', user)).body.resume.id, first.id);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      assert.equal((await request(path, method, other, { revision: 1 })).status, 404);
    }
    await assert.rejects(assets.download(other, first.id), { status: 404 });
    const download = await assets.download(user, first.id);
    assert.equal(download.bytes.subarray(0, 2).toString(), 'PK');
    assert.throws(() => files.storage.open(rows[0].blob, other, first.id));
    await assets.edit(user, first.id, { revision: 1, removeOriginal: true });
    await assert.rejects(assets.download(user, first.id), { status: 404 });
    const fields = { ...first.fields, skills: 'React' };
    const edit = await request(path, 'PATCH', user, { fields, revision: 1 });
    assert.equal(edit.body.resume.revision, 2);
    await assert.rejects(assets.edit(user, first.id, { fields, revision: 1 }), { status: 409 });
    await assets.edit(user, first.id, { revision: 2, selected: true });
    assert.equal((await assets.context(student)).skills, 'React');
    assert.equal((await request(path, 'DELETE', user, { revision: 2 })).status, 200);
    assert.equal(await assets.context(student), null);
    assert.equal(rows.length, 1);
    assert.equal(String(rows[0]._id), second.id);
  });

  test('resume scanned PDF requires manual text before selection or AI', async t => {
    const { parse, provider } = fixture(t);
    parse.mock.mockImplementationOnce(async () => '');
    const row = await assets.upload(user, docs.pdf(''), 'scan.pdf', files.types.pdf, false);
    assert.equal(row.quality.readable, false);
    await assert.rejects(assets.edit(user, row.id, { revision: 1, selected: true }), { status: 422 });
    await assert.rejects(analysis.analyze(user, row.id, { revision: 1, requestKey: 'fixture-key' }), { status: 422 });
    assert.equal(provider.mock.callCount(), 0);
    const fields = content.extract('Education: Synthetic student at a fictional university');
    const edited = await assets.edit(user, row.id, { revision: 1, fields });
    assert.equal(edited.resume.quality.readable, true);
  });

  test('resume comparison charges once, retries safely, validates evidence and releases on failure', async t => {
    const { upload, provider } = fixture(t);
    const { db, quoteVersion } = await require('./credits.cases').funded(t, 'resume');
    const row = await upload();
    const body = { requestKey: 'analysis-001', revision: 1, quoteVersion, jobDescription: 'React developer' };
    const route = '/' + row.id + '/analyze';
    assert.equal((await request(route, 'POST', other, body)).status, 404);
    provider.mock.mockImplementationOnce(async () => {
      assert.equal(db.Wallet[0].reserved, 10);
      return { ...report, compatibility: 70, gaps: [], rationale: 'React listed' };
    });
    for (let i = 0; i < 2; i++) {
      const result = await request(route, 'POST', user, body);
      assert.equal(result.body.resume.analysis.compatibility, 70);
    }
    assert.equal(provider.mock.callCount(), 1);
    assert.equal(db.Wallet[0].available, 90);
    await assert.rejects(analysis.analyze(user, row.id, { ...body, jobDescription: 'Other' }), { status: 409 });
    await assert.rejects(analysis.analyze(user, row.id, { ...body, requestKey: 'analysis-002' }), { status: 502 });
    assert.equal(db.Wallet[0].available, 90);
    assert.equal(db.Wallet[0].reserved, 0);
    assert.equal(db.CreditReservation[1].state, 'released');
  });

  test('resume expired analysis recovery releases once and fences late results', async t => {
    const { upload, provider, rows } = fixture(t);
    const { db, quoteVersion } = await require('./credits.cases').funded(t, 'resume');
    const row = await upload();
    const waiting = Promise.withResolvers();
    const started = Promise.withResolvers();
    provider.mock.mockImplementationOnce(async () => {
      started.resolve();
      return waiting.promise;
    });
    const first = analysis.analyze(user, row.id, { revision: 1, requestKey: 'expired-test', quoteVersion });
    await started.promise;
    rows[0].operation.until = new Date(0);
    await require('../services/repair').repair(db.CreditReservation[0]);
    await analysis.recover(user, row.id);
    waiting.resolve(report);
    await assert.rejects(first, { status: 409 });
    assert.equal(db.Wallet[0].reserved, 0);
    assert.equal(db.Wallet[0].available, 100);
    assert.equal(rows[0].analysis, undefined);
  });

  test('resume concurrent analyses share a single claim and prevent deletion during work', async t => {
    const { upload, provider } = fixture(t);
    const row = await upload();
    const body = { requestKey: 'concurrent', revision: 1 };
    const waiting = Promise.withResolvers();
    const started = Promise.withResolvers();
    provider.mock.mockImplementationOnce(async () => {
      started.resolve();
      return waiting.promise;
    });
    const first = analysis.analyze(user, row.id, body);
    await started.promise;
    await assert.rejects(analysis.analyze(user, row.id, body), { status: 409 });
    await assert.rejects(assets.remove(user, row.id, 1), { status: 409 });
    waiting.resolve(report);
    await first;
    assert.equal(provider.mock.callCount(), 1);
  });

  test('resume analysis rejects invalid output and oversized JD, minimizes contact details', async t => {
    const { upload } = fixture(t);
    const row = await upload();
    await assert.rejects(analysis.analyze(user, row.id, { revision: 1, requestKey: 'fixture-key',
      jobDescription: 'a'.repeat(8001) }), { status: 400 });
    assert.throws(() => content.report({ ...report, compatibility: 101 }, true));
    assert.doesNotMatch(content.redact('user@example.invalid 1234567890'), /@|1234567890/);
    const result = await analysis.analyze(user, row.id, { revision: 1, requestKey: 'fixture-key' });
    assert.deepEqual(result.analysis.strengths, report.strengths);
    assert.equal(result.analysis.compatibility, undefined);
  });
};
