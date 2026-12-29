const User = require('../models/User');
const Session = require('../models/Session');
const Transaction = require('../models/Transaction');

const limits = { name: 120, college: 160, education: 160, targetRole: 120,
  targetCompany: 120, preparationGoals: 1000, targetDate: 10 };
function profile(user) {
  const fields = Object.fromEntries(Object.keys(limits).map(key => [key, user[key] || '']));
  return { ...fields, id: user._id, email: user.email, role: user.role || 'student',
    skills: user.skills || [], graduationYear: user.graduationYear ?? null,
    googleLinked: Boolean(user.googleSub), onboarded: Boolean(user.onboarded),
    deletionRequestedAt: user.deletionRequestedAt || null, isPremium: Boolean(user.isPremium),
    createdAt: user.createdAt };
}

function parseProfile(body) {
  if (!body || Array.isArray(body) || typeof body !== 'object') return null;
  const patch = {};
  for (const [field, max] of Object.entries(limits)) {
    if (!Object.hasOwn(body, field)) continue;
    const value = body[field];
    if (typeof value !== 'string' || value.length > max) return null;
    patch[field] = value.trim();
  }
  if (patch.name != null && patch.name.length < 2) return null;
  if (patch.targetDate) {
    const date = new Date(patch.targetDate);
    if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== patch.targetDate) return null;
  }
  if ('graduationYear' in body) {
    const year = body.graduationYear;
    if (year !== null && (!Number.isInteger(year) || year < 1900 || year > 2200)) return null;
    patch.graduationYear = year;
  }
  if ('skills' in body) {
    if (!Array.isArray(body.skills) || body.skills.length > 40 ||
      body.skills.some(s => typeof s !== 'string' || !s.trim() || s.length > 60)) return null;
    patch.skills = [...new Set(body.skills.map(s => s.trim()))];
  }
  if (body.onboarded === true) patch.onboarded = true;
  return Object.keys(patch).length ? patch : null;
}

async function exportData(user) {
  const [sessions, transactions] = await Promise.all([
    Session.find({ user: user.id }).select('role company topic source untimed retryOf questions.bookmarked type kind difficulty count durationMinutes createdAt completedAt deadlineAt overallScore questions.questionText questions.question questions.userAnswer questions.isCorrect questions.feedback questions.score interviewContext.mode interviewContext.topic interviewContext.tone interviewContext.channel interview.level interview.state interview.turns.skipped interview.turns.seq interview.turns.question interview.turns.answer interview.turns.answerMode interview.turns.answeredAt interview.turns.quickFeedback interview.report retries.seq retries.answer retries.createdAt').lean(),
    Transaction.find({ user: user.id }).select('planId planName planPeriod amount currency status createdAt updatedAt').lean(),
  ]);
  const resumes = await require('../models/ResumeAsset').find({ user: user.id })
    .select('name format revision fields retained createdAt analysis.revision analysis.createdAt analysis.compared analysis.strengths analysis.weaknesses analysis.improvements analysis.compatibility analysis.rationale analysis.gaps').lean();
  const preparation = await require('../models/PrepPlan').findOne({ user: user.id })
    .select('active proposal completed messages mentor revision -_id').lean();
  const data = { profile: profile(user), companyGoals: user.companyGoals, sessions, transactions, resumes, preparation };
  if (require('./pricing').enabled()) {
    const { LedgerEntry, Entitlement } = require('../models/accounting');
    data.ledger = await LedgerEntry.find({ user: user.id })
      .select('-_id type availableDelta reservedDelta available reserved createdAt').lean();
    data.entitlements = await Entitlement.find({ user: user.id })
      .select('-_id planId startsAt expiresAt activity limit used status').lean();
  }
  return data;
}

async function requestDeletion(user) {
  const saved = await User.findOneAndUpdate({ _id: user.id, deletionRequestedAt: null },
    { $set: { deletionRequestedAt: new Date() } }, { returnDocument: 'after' });
  return saved || User.findById(user.id);
}
module.exports = { profile, parseProfile, exportData, requestDeletion };
