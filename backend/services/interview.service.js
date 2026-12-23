const credits = require('./credits');
const pricing = require('./pricing');
const { createHash } = require('node:crypto');
const Session = require('../models/Session');
const ai = require('./interviewAI.service');
const { text, validateReport, unscored } = require('./interviewReport');

const levels = {
  fresher: { difficulty: 'easy', count: 5, level: 'Fresher' },
  junior: { difficulty: 'medium', count: 8, level: 'Junior' },
  senior: { difficulty: 'hard', count: 10, level: 'Senior' },
};
const MAX_ATTEMPTS = 3;
const LEASE_MS = 40000;
const TIMEOUT_MS = 30000;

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
const keyValid = key => typeof key === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(key);
const expired = row => Date.now() >= row.deadlineAt.getTime();
const answered = row => row.interview.turns.filter(turn => turn.answer);

function view(row) {
  const { _id, role, count, difficulty, deadlineAt, completedAt, interview } = row;
  const { state, level, version, turns, leaseUntil, report } = interview;
  const last = turns.at(-1);
  return {
    id: _id, _id, role, count, totalQuestions: count, difficulty, level, kind: 'voice', type: 'interview',
    state, version, deadlineAt, serverNow: new Date(), completedAt,
    busyUntil: leaseUntil || undefined,
    startKey: state === 'generating' ? interview.startKey : undefined,
    pendingKey: state === 'evaluating' ? last.requestKey : undefined,
    turns: turns.map(({ seq, question, answer, answerMode, quickFeedback }) =>
      ({ seq, question, answer, answerMode, quickFeedback })),
    report: completedAt ? report : undefined,
    overallScore: completedAt ? row.overallScore : undefined,
  };
}

async function load(user, id) {
  check(typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id), 400, 'Invalid interview ID.');
  const row = await Session.findOne({ _id: id, user, kind: 'voice', type: 'interview' }).lean();
  check(row && row.kind === 'voice' && row.type === 'interview', 404, 'Interview not found.');
  const config = levels[row.interview?.level?.toLowerCase()];
  check(config && config.count === row.count && row.deadlineAt instanceof Date &&
    Number.isFinite(row.deadlineAt.getTime()) && Number.isSafeInteger(row.interview.version) &&
    Array.isArray(row.interview.turns) && row.interview.turns.length <= row.count,
    409, 'This legacy or incomplete interview cannot be resumed.');
  return row;
}

// Every claim and commit advances the version. An interrupted or superseded
// provider call cannot publish a result after another request takes its place.
async function transition(row, changes, extra = {}, beforeDeadline = false) {
  const previous = row.interview;
  const filter = {
    _id: row._id, user: row.user, kind: 'voice', type: 'interview', completedAt: null,
    'interview.version': previous.version, 'interview.state': previous.state,
  };
  if (beforeDeadline) filter.$expr = { $gt: ['$deadlineAt', '$$NOW'] };
  const interview = { ...previous, ...changes, version: previous.version + 1 };
  const write = session => Session.findOneAndUpdate(filter, { $set: { interview, ...extra } },
    { session, returnDocument: 'after', runValidators: true }).lean();
  const terminal = changes.state === 'completed' || changes.state === 'failed';
  const updated = terminal ? await credits.finalize(row, Number.isFinite(extra.overallScore), write) : await write(null);
  check(updated, 409, 'Interview changed. Reload saved progress.');
  return updated;
}

function complete(row, report) {
  return transition(row, { state: 'completed', report, leaseUntil: null },
    { completedAt: new Date(), overallScore: report.overallScore });
}

function exhausted(row) {
  switch (row.interview.state) {
    case 'generating':
      return transition(row, { state: 'failed', leaseUntil: null });
    case 'evaluating':
      return transition(row, { state: 'ready', leaseUntil: null, attempts: 0 });
    case 'finalizing':
      return complete(row, unscored('Report generation failed. Confirmed answers and available feedback are preserved.'));
    default:
      throw new InterviewError(409, 'Invalid interview state.');
  }
}

async function bounded(operation) {
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([
      operation(controller.signal),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(Error('Interview provider timed out'));
        }, TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function evaluate(row, signal) {
  const { state, turns, level } = row.interview;
  const context = {
    role: row.role, difficulty: row.difficulty, level, totalQuestions: row.count,
    turns: answered(row).map(({ seq, question, answer }) => ({ seq, question, answer })),
  };
  if (state === 'generating') {
    const question = text(await ai.generateInterviewQuestion(context, signal));
    return { state: 'active', turns: [{ seq: 1, question }] };
  }
  if (state === 'finalizing') {
    const result = await ai.generateInterviewReport(context, signal);
    return { report: validateReport(result, context.turns, row.count) };
  }
  const isLast = turns.length === row.count || expired(row);
  const result = await ai.evaluateInterviewAnswer({ ...context, isLast }, signal);
  const quickFeedback = text(result.quickFeedback);
  const updated = [...turns.slice(0, -1), { ...turns.at(-1), quickFeedback }];
  if (isLast || expired(row)) return { state: 'ready', turns: updated };
  const question = text(result.nextQuestion);
  if (turns.some(turn => turn.question === question)) throw Error('Repeated question');
  return { state: 'active', turns: [...updated, { seq: turns.length + 1, question }] };
}

async function run(row, changes = {}) {
  const current = row.interview;
  check(!row.completedAt && (!current.leaseUntil || current.leaseUntil <= new Date()),
    409, 'Evaluation in progress. Reload saved progress shortly.');
  const attempts = changes.state ? 0 : current.attempts;
  if (attempts >= MAX_ATTEMPTS) return exhausted(row);
  const claimed = await transition(row, {
    ...changes, attempts: attempts + 1, leaseUntil: new Date(Date.now() + LEASE_MS),
  }, {}, changes.state === 'evaluating');
  let response;
  try {
    response = await bounded(signal => evaluate(claimed, signal));
  } catch {
    if (claimed.interview.attempts >= MAX_ATTEMPTS) return exhausted(claimed);
    await transition(claimed, { leaseUntil: null });
    throw new InterviewError(502, 'AI unavailable. Reload the saved interview and retry.', row._id);
  }
  // A failed database acknowledgement must never be treated as an AI failure.
  if (response.report) return complete(claimed, response.report);
  return transition(claimed, { ...response, attempts: 0, leaseUntil: null });
}

async function start(user, body) {
  const { role, level, requestKey } = body || {};
  const selector = typeof level === 'string' && level.toLowerCase();
  check(typeof role === 'string' && role.trim() && role.length <= 120 &&
    Object.hasOwn(levels, selector) && keyValid(requestKey), 400, 'Invalid role, level or request key.');
  const config = levels[selector];
  const id = createHash('sha256').update(JSON.stringify(['voice', user, requestKey])).digest('hex').slice(0, 24);
  const durationMinutes = config.count * 3;
  let row;
  try {
    const fields = {
      _id: id, user, role: role.trim(), difficulty: config.difficulty, count: config.count,
      durationMinutes, deadlineAt: new Date(Date.now() + durationMinutes * 60000),
      kind: 'voice', type: 'interview', overallScore: null,
      interview: { level: config.level, startKey: requestKey, state: 'generating', version: 0, attempts: 0, turns: [] },
    };
    if (pricing.enabled()) {
      const fingerprint = pricing.digest([fields.role, config.level]);
      row = await credits.atomic(async session => {
        const fresh = await credits.reserve(user, id, 'technical', fingerprint, body.quoteVersion,
          new Date(+fields.deadlineAt + 3600000), session);
        if (!fresh) return null;
        const [doc] = await Session.create([{ ...fields, creditReservationId: id }], { session });
        return doc.toObject();
      });
      if (!row) row = await load(user, id);
    } else {
      row = (await Session.create(fields)).toObject();
    }
  } catch (err) {
    if (err.code !== 11000) throw err;
    row = await load(user, id);
    check(row.role === role.trim() && row.interview.level === config.level &&
      row.interview.startKey === requestKey, 409, 'Start key already used for a different configuration.');
  }
  if (row.interview.state !== 'generating') return row;
  if (expired(row)) return exhausted(row);
  return run(row);
}

async function respond(user, id, body) {
  const row = await load(user, id);
  const { seq, answer, answerMode, requestKey } = body || {};
  check(Number.isInteger(seq) && seq > 0 && seq <= row.count && keyValid(requestKey) &&
    typeof answer === 'string' && answer.trim() && answer.length <= 4000 &&
    ['voice', 'text'].includes(answerMode), 400, 'Invalid answer, mode, sequence or request key.');
  const { state, turns } = row.interview;
  const prior = turns.find(turn => turn.requestKey === requestKey);
  if (prior) {
    check(prior.seq === seq && prior.answer === answer.trim() && prior.answerMode === answerMode,
      409, 'Request key already used for another answer.');
    if (prior === turns.at(-1) && state === 'evaluating') return run(row);
    return row;
  }
  const last = turns.at(-1);
  check(!row.completedAt && state === 'active' && last && !last.answer &&
    seq === last.seq && seq === turns.length && !expired(row),
    409, 'Stale or expired turn. Reload saved progress.');
  const confirmed = { ...last, answer: answer.trim(), answerMode, requestKey, answeredAt: new Date() };
  return run(row, { state: 'evaluating', turns: [...turns.slice(0, -1), confirmed] });
}

async function finish(user, id, body) {
  const row = await load(user, id);
  const { state, version } = row.interview;
  if (row.completedAt && state === 'completed') return row;
  check(!row.completedAt && body?.version === version &&
    ['active', 'ready', 'finalizing'].includes(state), 409, 'Stale or busy interview. Reload saved progress.');
  if (!answered(row).length) {
    check(expired(row), 409, 'Answer at least one question before ending early.');
    return complete(row, unscored('Time expired before any answer was confirmed.'));
  }
  // Finalization freezes the transcript. Retries can only evaluate those same answers.
  return run(row, state === 'finalizing' ? {} : { state: 'finalizing' });
}

async function abandon(row) {
  if (!row.completedAt && expired(row) && row.interview.state !== 'failed') {
    await complete(row, unscored('Interview expired before scoring. Reserved credits released.'));
  }
}

module.exports = { abandon, InterviewError, view, start, respond, finish };
