const catalogue = require('./companyCatalogue');
const Resume = require('../models/ResumeAsset');
const assets = require('./resume/assets');
const { redact } = require('./resume/content');
const pricing = require('./pricing');

class InterviewError extends Error {
  constructor(status, message, sessionId) {
    super(message);
    this.status = status;
    this.sessionId = sessionId;
  }
}
function check(ok, status, message) {
  if (!ok) throw new InterviewError(status, message);
}

const modes = ['hr', 'technical', 'resume', 'jd', 'company'];
function input(value = '', max = 120) {
  check(typeof value === 'string' && value.length <= max && !value.includes('\0'), 400, 'Invalid interview text.');
  return value.trim();
}

function configuration(body, level) {
  const { mode, durationMinutes, difficulty = level.difficulty, tone = 'neutral', channel = 'text' } = body;
  check(modes.includes(mode), 400, 'Choose a supported interview mode.');
  check([10, 20, 30].includes(durationMinutes), 400, 'Choose 10, 20 or 30 minutes.');
  check(['easy', 'medium', 'hard'].includes(difficulty) && ['neutral', 'supportive', 'challenging'].includes(tone) &&
    ['text', 'voice'].includes(channel), 400, 'Invalid difficulty, tone or answer preference.');
  const round = body.round ?? 'technical';
  check(['technical', 'behavioral'].includes(round), 400, 'Choose a valid practice round.');
  const jd = input(body.jobDescription, 4000);
  const resumeId = input(body.resumeId, 24);
  const company = input(body.company);
  check(mode !== 'jd' || jd, 400, 'Paste a job description for this mode.');
  check(mode !== 'company' || company, 400, 'Select a company and a listed role.');
  check(mode !== 'resume' || resumeId, 400, 'Select a readable resume in Resume Studio.');
  if (resumeId) check(/^[a-f0-9]{24}$/.test(resumeId) && Number.isSafeInteger(body.resumeRevision) &&
    body.resumeRevision > 0, 400, 'Specify a valid resume revision.');
  return { mode, ...(mode === 'company' && { round }), durationMinutes, difficulty, tone, channel, company, role: input(body.role),
    level: level.level, topic: input(body.topic, 250), jd, resumeId, resumeRevision: resumeId ? body.resumeRevision : null };
}

async function snapshot(account, config) {
  const { mode, company, role, topic, channel, tone, jd, resumeId, resumeRevision } = config;
  const context = {
    version: 1, mode, channel, tone, topic: redact(topic), company: redact(company),
    profile: { skills: (account.skills || []).slice(0, 12).map(s => redact(s).slice(0, 60)),
      goals: redact(account.preparationGoals || '').slice(0, 400) },
    jobDescription: redact(jd).slice(0, 4000),
  };
  if (mode === 'company') {
    const template = await catalogue.byName(company);
    const selection = template?.roles.find(r => r.title === role);
    check(selection && selection.status !== 'unpublished', 400, 'Choose an active role for this company.');
    context.templateDate = template.updatedAt;
    if (selection.guide) {
      context.practiceTemplate = {
        ...require('./companyKnowledge').retrieve(selection, config), revision: template.revision,
      };
    }
  }
  if (resumeId) {
    check(String(account.selectedResume) === resumeId, 409, 'Refresh the selected resume.');
    const evidence = await assets.context(account);
    check(evidence && evidence.revision === resumeRevision, 409, 'Review and select a readable resume revision.');
    // Pin a single write-once copy per revision under the asset so deletion erases the evidence.
    const field = 'interviewSnapshots.r' + resumeRevision;
    const result = await Resume.updateOne({ _id: resumeId, user: account.id, revision: resumeRevision,
      [field]: { $exists: false } }, { $set: { [field]: evidence } });
    context.resume = { id: resumeId, revision: resumeRevision, digest: pricing.digest(evidence) };
    if (!result.modifiedCount) check(await pinned(account.id, context.resume), 409, 'Resume changed. Review it again.');
  }
  return context;
}

async function pinned(user, ref) {
  const key = 'r' + ref.revision;
  const row = await Resume.findOne({ _id: ref.id, user }).select('interviewSnapshots.' + key).lean();
  const data = row?.interviewSnapshots?.[key];
  return data && pricing.digest(data) === ref.digest ? data : null;
}

async function promptContext(row) {
  const stored = row.interviewContext;
  if (!stored) return {};
  const { resume, ...context } = stored;
  if (resume) {
    const data = await pinned(row.user, resume);
    check(data, 409, 'Selected resume was deleted.');
    const { skills, experience, projects, education, excerpt } = data;
    context.resume = { skills, experience, projects, education, excerpt };
  }
  return context;
}
module.exports = { InterviewError, check, configuration, snapshot, promptContext };
