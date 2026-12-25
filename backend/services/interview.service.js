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

const { check, InterviewError, configuration, snapshot, promptContext } = require('./interviewConfig');
const PAUSE_MS = 5 * 60000;
const terminalStates = ['completed', 'failed', 'expired', 'cancelled'];
const working = ['generating', 'evaluating', 'finalizing'];
const transitions = {
  created: ['generating', 'cancelled', 'expired'],
  generating: ['active', 'failed', 'cancelled', 'expired'],
  active: ['evaluating', 'paused', 'finalizing', 'completed', 'cancelled', 'expired'],
  paused: ['active', 'cancelled', 'expired'],
  evaluating: ['active', 'ready', 'failed', 'expired', 'cancelled'],
  ready: ['completed', 'finalizing', 'expired', 'cancelled'],
  finalizing: ['completed', 'failed', 'expired'],
};
const deadline = row => row.interview?.endsAt || row.deadlineAt;
const keyValid = key => typeof key === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(key);
const expired = row => Date.now() >= deadline(row).getTime();
const answered = row => row.interview.turns.filter(turn => turn.answer);

function view(row) {
  const { _id, role, count, difficulty, completedAt, interview } = row;
  const { state, level, version, turns, leaseUntil, report } = interview;
  const last = turns.at(-1);
  return {
    id: _id, _id, mockId: row.mockId, role, count, totalQuestions: count, difficulty, level, kind: 'voice', type: 'interview',
    state, version, deadlineAt: deadline(row), serverNow: new Date(), completedAt,
    ...(row.interviewContext && {
      contractVersion: 1, mode: row.interviewContext.mode, durationMinutes: row.durationMinutes,
      company: row.company, tone: row.interviewContext.tone, channel: row.interviewContext.channel,
      ...(row.interviewContext.practiceTemplate && { practiceTemplate: row.interviewContext.practiceTemplate }),
      topic: row.interviewContext.topic, pauseUntil: interview.pauseUntil, remainingMs: interview.remainingMs,
      pauseBudgetMs: interview.pauseBudgetMs, nextRunAt: interview.nextRunAt,
      jobId: interview.jobId, jobState: interview.jobState,
    }),
    busyUntil: leaseUntil || undefined,
    startKey: state === 'generating' ? interview.startKey : undefined,
    pendingKey: state === 'evaluating' ? last.requestKey : undefined,
    turns: turns.map(({ seq, question, answer, answerMode, skipped, quickFeedback }) =>
      ({ seq, question, answer, answerMode, skipped, quickFeedback })),
    retries: completedAt ? row.retries?.map(({ seq, answer, createdAt }) => ({ seq, answer, createdAt })) : undefined,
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
  const next = changes.state || previous.state;
  check(!terminalStates.includes(previous.state) && (next === previous.state ||
    transitions[previous.state]?.includes(next)), 409, 'Invalid interview transition.');
  const filter = {
    _id: row._id, user: row.user, kind: 'voice', type: 'interview', completedAt: null,
    'interview.version': previous.version, 'interview.state': previous.state,
  };
  if (beforeDeadline) filter.$expr = { $gt: [previous.endsAt ? '$interview.endsAt' : '$deadlineAt', '$$NOW'] };
  if (previous.state === 'paused' && next === 'active') {
    filter.$expr = { $gt: ['$interview.pauseUntil', '$$NOW'] };
  }
  const interview = { ...previous, ...changes, version: previous.version + 1 };
  const write = session => Session.findOneAndUpdate(filter, { $set: { interview, ...extra } },
    { session, returnDocument: 'after', runValidators: true }).lean();
  const terminal = terminalStates.includes(next);
  const updated = terminal ? await credits.finalize(row, Number.isFinite(extra.overallScore), write) : await write(null);
  check(updated, 409, 'Interview changed. Reload saved progress.');
  return updated;
}

function complete(row, report) {
  return transition(row, { state: 'completed', report, leaseUntil: null, jobState: 'done' },
    { completedAt: new Date(), overallScore: report.overallScore });
}

function terminate(row, state, reason) {
  return transition(row, { state, report: unscored(reason), leaseUntil: null, nextRunAt: null,
    jobState: state === 'failed' ? 'dead' : 'stopped' }, { completedAt: new Date(), overallScore: null });
}

function exhausted(row) {
  if (row.interviewContext) return terminate(row, 'failed', 'AI retries exhausted. Saved answers are preserved and any credit hold is released.');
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

function questionText(value, row) {
  const question = text(value);
  if (row.interviewContext && (!question.endsWith('?') || /[\x00-\x08\x0e-\x1f]/.test(question))) throw Error('Invalid question');
  return question;
}

async function evaluate(row, signal) {
  const { state, turns, level } = row.interview;
  const context = {
    ...await promptContext(row),
    role: row.role, difficulty: row.difficulty, level, totalQuestions: row.count,
    turns: answered(row).map(({ seq, question, answer }) => ({ seq, question, answer })),
  };
  if (state === 'generating') {
    const question = questionText(await ai.generateInterviewQuestion(context, signal), row);
    return { state: 'active', turns: [{ seq: 1, question }] };
  }
  if (state === 'finalizing') {
    const result = await ai.generateInterviewReport(context, signal);
    return { report: validateReport(result, context.turns, row.count, context.mode) };
  }
  const isLast = turns.length === row.count || expired(row);
  if (turns.at(-1).skipped) {
    if (isLast) return { state: 'ready', turns };
    context.previousQuestions = turns.map(turn => turn.question);
  }
  const result = await ai.evaluateInterviewAnswer({ ...context, isLast }, signal);
  const quickFeedback = turns.at(-1).skipped ? undefined : text(result.quickFeedback);
  const updated = [...turns.slice(0, -1), { ...turns.at(-1), quickFeedback }];
  if (isLast || expired(row)) return { state: 'ready', turns: updated };
  const question = questionText(result.nextQuestion, row);
  const normalize = value => value.toLowerCase().replace(/\s+/g, ' ').trim();
  if (turns.some(turn => normalize(turn.question) === normalize(question))) throw Error('Repeated question');
  return { state: 'active', turns: [...updated, { seq: turns.length + 1, question }] };
}

async function run(row, changes = {}) {
  const current = row.interview;
  check(!row.completedAt && (!current.leaseUntil || current.leaseUntil <= new Date()),
    409, 'Evaluation in progress. Reload saved progress shortly.');
  const attempts = changes.state ? 0 : current.attempts;
  if (attempts >= MAX_ATTEMPTS) return exhausted(row);
  check(!current.nextRunAt || current.nextRunAt <= new Date(), 409, 'Please wait before retrying.');
  const job = row.interviewContext ? {
    jobId: changes.state || !current.jobId ? row._id + '-' + current.version : current.jobId,
    jobState: 'running', nextRunAt: null,
  } : {};
  const claimed = await transition(row, {
    ...job,
    ...changes, attempts: attempts + 1, leaseUntil: new Date(Date.now() + LEASE_MS),
  }, {}, changes.state === 'evaluating');
  if (!row.interviewContext) return perform(claimed);
  // The session is also the durable job record. A slow provider can finish after HTTP 202.
  let timer;
  try {
    return await Promise.race([perform(claimed), new Promise(resolve => {
      timer = setTimeout(() => resolve(claimed), 1500);
    })]);
  } finally { clearTimeout(timer); }
}

async function perform(claimed) {
  let response;
  try {
    response = await bounded(signal => evaluate(claimed, signal));
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      const code = ['Missing question evidence', 'Invalid question', 'Repeated question', 'Unverified quote',
        'Missing skill', 'Missing evidence', 'Invalid score'].includes(error?.message)
        ? error.message : 'Provider or response validation error';
      console.warn('Interview step failed', claimed.interview.state, code);
    }
    if (claimed.interview.attempts >= MAX_ATTEMPTS) return exhausted(claimed);
    await transition(claimed, { leaseUntil: null, ...(claimed.interviewContext && {
      jobState: 'retry', nextRunAt: new Date(Date.now() + 1000 * claimed.interview.attempts),
    }) });
    throw new InterviewError(502, 'AI unavailable. Reload the saved interview and retry.', claimed._id);
  }
  // A failed database acknowledgement must never be treated as an AI failure.
  if (response.report) return complete(claimed, response.report);
  if (claimed.interviewContext && claimed.interview.state === 'generating' && expired(claimed)) {
    return terminate(claimed, 'expired', 'Interview expired before the first question.');
  }
  return transition(claimed, { ...response, attempts: 0, leaseUntil: null, jobState: 'done' });
}

async function start(user, body, account) {
  const { role, level, requestKey } = body || {};
  const selector = typeof level === 'string' && level.toLowerCase();
  check(typeof role === 'string' && role.trim() && role.length <= 120 &&
    Object.hasOwn(levels, selector) && keyValid(requestKey), 400, 'Invalid role, level or request key.');
  const config = levels[selector];
  const id = createHash('sha256').update(JSON.stringify(['voice', user, requestKey])).digest('hex').slice(0, 24);
  const studio = body.mode !== undefined ? configuration(body, config) : null;
  check(studio || !['durationMinutes', 'tone', 'jobDescription', 'resumeId', 'topic', 'channel', 'company']
    .some(k => Object.hasOwn(body, k)), 400, 'Choose an interview mode.');
  const fingerprint = pricing.digest(studio || [role.trim(), config.level]);
  const durationMinutes = studio?.durationMinutes || config.count * 3;
  const activity = studio?.mode || 'technical';
  if (studio) {
    const prior = await Session.findOne({ _id: id, user, kind: 'voice' }).lean();
    if (prior) {
      check(prior.startFingerprint === fingerprint, 409, 'Start key already used for another configuration.');
      return inspect(prior);
    }
  }
  let row;
  try {
    const fields = {
      _id: id, user, role: role.trim(), difficulty: studio?.difficulty || config.difficulty, count: config.count,
      startFingerprint: fingerprint,
      ...(studio && { company: studio.company || null, interviewContext: await snapshot(account, studio) }),
      durationMinutes, deadlineAt: new Date(Date.now() + durationMinutes * 60000),
      kind: 'voice', type: 'interview', overallScore: null,
      interview: { ...(studio && { pauseBudgetMs: PAUSE_MS }), level: config.level, startKey: requestKey, state: studio ? 'created' : 'generating', version: 0, attempts: 0, turns: [] },
    };
    if (pricing.enabled() && !['resume', 'jd'].includes(activity)) {
      row = await credits.atomic(async session => {
        const fresh = await credits.reserve(user, id, activity, fingerprint, body.quoteVersion,
          new Date(+fields.deadlineAt + 3600000 + (studio ? PAUSE_MS : 0)), session);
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
  check(row.startFingerprint ? row.startFingerprint === fingerprint : !studio, 409, 'Start configuration changed.');
  if (row.interview.state === 'created') return run(row, { state: 'generating' });
  if (row.interview.state !== 'generating') return row;
  if (expired(row)) return exhausted(row);
  return run(row);
}

async function respond(user, id, body) {
  const row = await inspect(await load(user, id));
  const { seq, answer, answerMode, requestKey } = body || {};
  const skip = body?.skip === true;
  check(!skip || (row.interviewContext && answer === undefined && answerMode === undefined),
    400, 'Skip must be separate from an answer.');
  check(Number.isInteger(seq) && seq > 0 && seq <= row.count && keyValid(requestKey) &&
    (skip || typeof answer === 'string' && answer.trim() && answer.length <= 4000 &&
    ['voice', 'text'].includes(answerMode)), 400, 'Invalid answer, mode, sequence or request key.');
  const { state, turns } = row.interview;
  const prior = turns.find(turn => turn.requestKey === requestKey);
  if (prior) {
    check(prior.seq === seq && (skip ? prior.skipped : prior.answer === answer.trim() && prior.answerMode === answerMode),
      409, 'Request key already used for another answer.');
    if (prior === turns.at(-1) && state === 'evaluating') return run(row);
    return row;
  }
  const last = turns.at(-1);
  check(!row.completedAt && state === 'active' && last && !last.answer &&
    seq === last.seq && seq === turns.length && !expired(row),
    409, 'Stale or expired turn. Reload saved progress.');
  const confirmed = skip ? { ...last, skipped: true, requestKey } : { ...last, answer: answer.trim(), answerMode, requestKey, answeredAt: new Date() };
  return run(row, { state: 'evaluating', turns: [...turns.slice(0, -1), confirmed] });
}

async function finish(user, id, body) {
  const original = await load(user, id);
  const row = await inspect(original);
  if (!original.completedAt && row.interview.state === 'expired') return row;
  const { state, version } = row.interview;
  if (row.completedAt && state === 'completed') return row;
  check(!row.completedAt && body?.version === version &&
    ['active', 'ready', 'finalizing'].includes(state), 409, 'Stale or busy interview. Reload saved progress.');
  if (!answered(row).length) {
    if (state === 'ready') return complete(row, unscored('All questions were skipped. No answer evidence.'));
    check(expired(row), 409, 'Answer at least one question before ending early.');
    return complete(row, unscored('Time expired before any answer was confirmed.'));
  }
  // Finalization freezes the transcript. Retries can only evaluate those same answers.
  return run(row, state === 'finalizing' ? {} : { state: 'finalizing' });
}

async function inspect(row) {
  if (!row.interviewContext || row.completedAt) return row;
  const state = row.interview.state;
  if (state === 'paused') {
    if (row.interview.pauseUntil <= new Date()) return terminate(row, 'expired', 'Pause allowance expired.');
  } else if (expired(row) && (!answered(row).length || Date.now() >= +deadline(row) + 3600000)) {
    return terminate(row, 'expired', 'Interview expired without a final score.');
  }
  return row;
}

async function control(user, id, body, action) {
  const row = await inspect(await load(user, id));
  const current = row.interview;
  check(row.interviewContext, 409, 'This control requires an Interview Studio session.');
  if (current.state === 'expired' || (action === 'cancel' && current.state === 'cancelled')) return row;
  check(!row.completedAt && body?.version === current.version, 409, 'Interview changed. Reload saved progress.');
  const now = Date.now();
  if (action === 'cancel') {
    check(['created', 'active', 'generating', 'evaluating', 'ready', 'paused'].includes(current.state), 409, 'This interview can no longer be cancelled.');
    return terminate(row, 'cancelled', 'Interview cancelled. No score was created.');
  }
  if (action === 'pause') {
    check(current.state === 'active' && !expired(row) && current.pauseBudgetMs > 0, 409, 'Pause unavailable.');
    return transition(row, { state: 'paused', pausedAt: new Date(now),
      pauseUntil: new Date(now + current.pauseBudgetMs), remainingMs: +deadline(row) - now }, {}, true);
  }
  if (action === 'resume' && current.state === 'paused') {
    return transition(row, { state: 'active', endsAt: new Date(now + current.remainingMs),
      pauseBudgetMs: Math.max(0, +current.pauseUntil - now), remainingMs: null, pausedAt: null, pauseUntil: null });
  }
  if (action === 'resume' && current.state === 'created') return run(row, { state: 'generating' });
  check(action === 'resume' && working.includes(current.state), 409, 'Nothing to resume.');
  return run(row);
}

async function abandon(row) {
  if (row.interviewContext && !row.completedAt && expired(row)) {
    return terminate(row, 'expired', 'Interview expired before scoring.');
  }
  if (!row.completedAt && expired(row) && row.interview.state !== 'failed') {
    await complete(row, unscored('Interview expired before scoring. Reserved credits released.'));
  }
}

module.exports = { levels, PAUSE_MS, inspect, control, abandon, InterviewError, view, start, respond, finish };
