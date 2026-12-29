const Resume = require('../../models/ResumeAsset');
const User = require('../../models/User');
const files = require('./files');
const content = require('./content');
const { check } = files;

function owner(user, id) {
  check(typeof id === 'string' && /^[a-f0-9]{24}$/.test(id), 400, 'Invalid resume ID.');
  return { _id: id, user };
}
async function load(user, id, projection = '') {
  const row = await Resume.findOne(owner(user, id)).select(projection).lean();
  check(row, 404, 'Resume not found.');
  return row;
}
function view(row) {
  const { _id, name, revision, format, createdAt, fields, retained, analysis } = row;
  const feedback = analysis && { ...analysis };
  if (feedback) {
    delete feedback.key;
    delete feedback.fingerprint;
  }
  return { id: String(_id), name, revision, format, createdAt, fields, retained, analysis: feedback,
    quality: content.review(fields) };
}

async function upload(user, bytes, name, type, retain) {
  const { text, format, hash } = await files.ingest(bytes, name, type);
  const row = new Resume({ user, name, format, hash, retained: retain, fields: content.extract(text) });
  if (retain) row.blob = files.storage.seal(bytes, user, row.id);
  await row.save();
  return view(row.toObject());
}

async function download(user, id) {
  const row = await Resume.findOne(owner(user, id)).select('+blob');
  check(row?.blob && row.retained, 404, 'Original file unavailable.');
  return { bytes: files.storage.open(row.blob, user, id), format: row.format };
}

async function list(user) {
  const versions = await Resume.find({ user: user.id }).select('name revision createdAt retained format')
    .sort({ createdAt: -1, _id: -1 }).lean();
  return { versions, selected: versions.find(v => String(v._id) === String(user.selectedResume))?._id || null,
    uploads: files.configured(), ai: process.env.RESUME_AI === 'true' };
}

// Only a minimal snapshot is prepared. No file, JD or provider output goes into an interview.
function snapshot(row) {
  check(content.readable(row.fields), 422, 'Review and enter readable resume text before selecting.');
  const { text, skills, projects, education, experience } = content.evidence(row.fields);
  return { resumeId: String(row._id), revision: row.revision, skills, projects, education, experience,
    ...(!skills && !projects && !education && !experience && { excerpt: text.slice(0, 1000) }) };
}
async function context(user, includeReview = false) {
  if (!user.selectedResume) return null;
  const row = await Resume.findOne(owner(user.id, String(user.selectedResume))).lean();
  if (!row || !content.readable(row.fields)) return null;
  const data = snapshot(row);
  if (includeReview && row.analysis?.revision === row.revision) {
    const { strengths, improvements } = row.analysis;
    data.review = { strengths: strengths?.slice(0, 2), improvements: improvements?.slice(0, 2) };
  }
  return data;
}

async function edit(user, id, body) {
  const filter = owner(user, id);
  check(Number.isSafeInteger(body?.revision), 400, 'Specify the resume revision.');
  if (typeof body.selected === 'boolean') {
    const row = await load(user, id);
    check(row.revision === body.revision, 409, 'Reload the current revision.');
    const preview = body.selected ? snapshot(row) : null;
    await User.updateOne({ _id: user, ...(!body.selected && { selectedResume: id }) },
      body.selected ? { $set: { selectedResume: id } } : { $unset: { selectedResume: 1 } });
    return { resume: view(row), context: preview };
  }
  const remove = body.removeOriginal === true;
  check(remove || body.fields, 400, 'No changes provided.');
  const update = remove ? { $unset: { blob: 1 }, $set: { retained: false } } :
    { $set: { fields: content.validate(body.fields) }, $inc: { revision: 1 }, $unset: { analysis: 1 } };
  const row = await Resume.findOneAndUpdate({ ...filter, revision: body.revision, operation: null },
    update, { returnDocument: 'after' }).lean();
  check(row, 409, 'Version changed or busy. Refresh and retry.');
  return { resume: view(row) };
}
async function remove(user, id, revision) {
  check(Number.isSafeInteger(revision), 400, 'Specify the resume revision.');
  const result = await Resume.deleteOne({ ...owner(user, id), revision, operation: null });
  check(result.deletedCount, 409, 'Version unavailable, changed or busy.');
  await User.updateOne({ _id: user, selectedResume: id }, { $unset: { selectedResume: 1 } });
  return { deleted: true };
}

module.exports = { owner, load, view, upload, download, list, context, edit, remove };
