const Resume = require('../../models/ResumeAsset');
const credits = require('../credits');
const pricing = require('../pricing');
const ai = require('../interviewAI.service');
const { check, ResumeError } = require('./files');
const assets = require('./assets');
const content = require('./content');

const write = (paid, fn) => paid ? credits.atomic(fn) : fn(null);

async function finish(user, id, operation, analysis) {
  return write(operation.paid, async session => {
    const update = { $unset: { operation: 1 } };
    if (analysis) update.$set = { analysis };
    const saved = await Resume.findOneAndUpdate({
      ...assets.owner(user, id), 'operation.key': operation.key, revision: operation.revision,
    }, update, { session, returnDocument: 'after' }).lean();
    if (!saved) return null;
    if (operation.paid) await credits.transition(user, operation.key, analysis ? 'settled' : 'released', session);
    return saved;
  });
}

async function recover(user, id) {
  const row = await assets.load(user, id, '+operation');
  if (row.operation && row.operation.until <= new Date()) await finish(user, id, row.operation);
}
async function repair(hold) {
  const row = await Resume.findOne({ user: hold.user, 'operation.key': hold._id }).select('+operation').lean();
  if (row && row.operation.until <= new Date()) await finish(String(hold.user), String(row._id), row.operation);
}

async function analyze(user, id, body) {
  check(process.env.RESUME_AI === 'true', 503, 'Resume analysis is disabled.');
  const { requestKey, revision, quoteVersion, jobDescription = '' } = body || {};
  check(typeof requestKey === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(requestKey) &&
    Number.isSafeInteger(revision) && typeof jobDescription === 'string' && jobDescription.length <= 8000,
    400, 'Invalid analysis request.');
  const jd = jobDescription.trim();
  const row = await assets.load(user, id, '+processed');
  check(row.revision === revision, 409, 'Review the latest version first.');
  check(content.readable(row.fields), 422, 'Enter readable resume text before analysis.');
  const key = pricing.digest(['resume', user, id, requestKey]);
  const fingerprint = pricing.digest([id, revision, jd]);
  if (row.analysis?.key === key && row.analysis.fingerprint === fingerprint) return assets.view(row);
  check(!row.processed?.includes(key), 409, 'Request already used. Refresh to see saved results.');
  const operation = { key, revision, paid: pricing.enabled(), until: new Date(Date.now() + 90000) };
  await write(operation.paid, async session => {
    const claimed = await Resume.updateOne({ ...assets.owner(user, id), revision, operation: null,
      processed: { $ne: key } }, { $set: { operation }, $push: { processed: key } }, { session });
    check(claimed.modifiedCount === 1, 409, 'Analysis running or version changed. Refresh before retrying.');
    if (operation.paid) {
      const fresh = await credits.reserve(user, key, 'resume', fingerprint, quoteVersion, operation.until, session);
      check(fresh, 409, 'Analysis already requested.');
    }
  });
  let analysis;
  try {
    const result = await ai.analyzeResume({ resume: content.evidence(row.fields),
      jobDescription: content.redact(jd) }, AbortSignal.timeout(30000));
    analysis = { key, fingerprint, revision, compared: Boolean(jd), createdAt: new Date(),
      ...content.report(result, Boolean(jd)) };
  } catch {
    await finish(user, id, operation);
    throw new ResumeError(502, 'Analysis failed. No credits charged. Please retry.');
  }
  // A lost database acknowledgement must never trigger a second debit or refund.
  const saved = await finish(user, id, operation, analysis);
  check(saved, 409, 'Analysis expired. Refresh to check the result.');
  return assets.view(saved);
}
module.exports = { analyze, recover, repair };
