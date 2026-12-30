const practice = require('./practiceBank');
const credits = require('./credits');
const pricing = require('./pricing');
const { CreditReservation } = require('../models/accounting');
const Session = require('../models/Session');
const interviews = require('./interview.service');
const { generateMcqQuestions } = require('./ai.service');

class AttemptError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function check(condition, status, message) {
  if (!condition) throw new AttemptError(status, message);
}

const types = ['practice', 'interview'];
const text = (value, max) => typeof value === 'string' && value.trim() && value.length <= max;
const canonical = value => value.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();

// Reject explicit answer annotations in the two candidate-visible fields.
const annotated = /(?:\b(?:correct\s*answer|answer(?:\s*key)?|explanation)\s*[:=]|\b(?:correct\s+)?answer\s+is\s+[A-D]\b|\[correct\]|\(correct\)|✅)/i;

function questionsFromProvider(raw, count) {
  const invalid = 'Invalid questions received. Please try again.';
  check(Array.isArray(raw) && raw.length === count, 502, invalid);
  const seen = new Set();
  return raw.map((q, index) => {
    check(text(q?.questionText, 3000) && text(q.explanation, 4000) &&
      typeof q.correctAnswer === 'string' && /^[A-D]$/.test(q.correctAnswer) &&
      Array.isArray(q.options) && q.options.length === 4, 502, invalid);
    const key = canonical(q.questionText).replace(/[?!.]+$/, '').trim();
    check(key && !seen.has(key) && !annotated.test(canonical(q.questionText)), 502, invalid);
    seen.add(key);
    const choices = new Set();
    const options = q.options.map((option, i) => {
      const label = 'ABCD'[i] + '.';
      check(text(option, 1000) && option.trim().startsWith(label), 502, invalid);
      const content = option.trim().slice(2).trim();
      check(content && canonical(content) && !annotated.test(canonical(content)) && !choices.has(canonical(content)), 502, invalid);
      choices.add(canonical(content));
      return label + ' ' + content;
    });
    return {
      questionId: 'q' + (index + 1), questionText: q.questionText.trim(),
      options, correctAnswer: q.correctAnswer, explanation: q.explanation.trim(),
    };
  });
}

function summary(row) {
  const { _id, role, type, kind, difficulty, company, count, durationMinutes,
    createdAt, deadlineAt, completedAt } = row;
  const data = { _id, id: _id, mockId: row.mockId, role, type, kind, difficulty, company, count,
    durationMinutes, createdAt, deadlineAt, completedAt };
  if (kind === 'mcq' && row.source) Object.assign(data, {
    topic: row.topic, source: row.source, untimed: row.untimed, retryOf: row.retryOf,
  });
  if (kind === 'voice') {
    data.state = row.interview?.state;
    data.mode = row.interviewContext?.mode;
    if (row.interview?.endsAt) data.deadlineAt = row.interview.endsAt;
    data.partial = row.interview?.report?.partial;
    data.legacy = !row.interview;
  }
  if (completedAt) data.overallScore = row.overallScore;
  return data;
}

function prompt(q) {
  return { questionId: q.questionId, questionText: q.questionText || q.question, options: q.options };
}

function view(row) {
  const data = summary(row);
  if (row.completedAt) {
    return {
      ...data, finalizedBy: row.finalizedBy,
      questions: row.questions.map(q => ({
        ...prompt(q), bookmarked: q.bookmarked, userAnswer: q.userAnswer, correctAnswer: q.correctAnswer,
        isCorrect: q.isCorrect, explanation: q.explanation, feedback: q.feedback, score: q.score,
      })),
    };
  }
  requireMcq(row);
  return {
    ...data, serverNow: new Date(), answerRevision: row.answerRevision,
    questions: row.questions.map(prompt),
    answers: row.questions.filter(q => q.userAnswer).map(q => ({
      questionId: q.questionId, userAnswer: q.userAnswer,
    })),
  };
}

async function reattempt(user, body) {
  const row = await load(user, body.retryOf);
  check(row.kind === 'mcq' && row.completedAt, 409, 'Complete the original assessment first.');
  const selected = body.questionId === undefined ? row.questions :
    row.questions.filter(q => q.questionId === body.questionId);
  check(selected.length > 0 && selected.length <= 30, 400, 'Unknown question.');
  const questions = questionsFromProvider(selected, selected.length);
  return createPractice({ user, role: row.role, company: row.company, difficulty: row.difficulty,
    type: 'practice', source: 'retry', topic: row.topic, count: questions.length,
    durationMinutes: row.durationMinutes, untimed: row.untimed === true, retryOf: String(row._id) },
  questions, body, body.questionId);
}

function fieldsFor(config, questions) {
  return { ...config, kind: 'mcq', deadlineAt: config.untimed ? null :
    new Date(Date.now() + config.durationMinutes * 60000), answerRevision: 0, questions };
}

// A network replay reopens the same free attempt. A new key creates an independent one.
async function createPractice(config, questions, body, selection) {
  check(typeof body.requestKey === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(body.requestKey),
    400, 'Missing start key.');
  const _id = pricing.digest(['practice', config.user, body.requestKey]).slice(0, 24);
  const startFingerprint = pricing.digest([config, selection]);
  try {
    return view(await Session.create({ ...fieldsFor(config, questions), _id, startFingerprint }));
  } catch (error) {
    if (error.code !== 11000) throw error;
    const prior = await Session.findOne({ _id, user: config.user, kind: 'mcq', startFingerprint });
    check(prior, 409, 'Start key already used.');
    return view(prior);
  }
}

async function start(user, body) {
  check(body?.selection === undefined || body.source === 'curated', 400, 'Only free practice supports question selection.');
  if (body?.source === 'retry') return reattempt(user, body);
  const zone = body?.source !== undefined || body?.topic !== undefined || body?.untimed !== undefined;
  if (zone) {
    check(typeof body.requestKey === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(body.requestKey),
      400, 'Missing start key.');
    check(['ai', 'curated'].includes(body.source) && typeof body.topic === 'string' &&
      Object.hasOwn(practice.topics, body.topic) && typeof body.untimed === 'boolean' &&
      body.type === 'practice', 400, 'Choose a supported practice topic and source.');
  }
  const { role, difficulty, count = 5, durationMinutes = 20, type = 'practice', company = null } = body || {};
  check(text(role, 120) && (company === null || text(company, 120)) &&
    types.includes(type) && ['easy', 'medium', 'hard'].includes(difficulty) &&
    Number.isInteger(count) && count >= 1 && count <= 30 &&
    Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 20,
    400, 'Invalid test configuration.');
  const config = { user, role: role.trim(), difficulty, count, durationMinutes, type, company: company?.trim() || null };
  let knowledge;
  if (zone) {
    Object.assign(config, { topic: body.topic, source: body.source, untimed: body.untimed });
    if (body.untimed) config.durationMinutes = null;
    if (config.company) {
      const target = await require('./companyCatalogue').byName(config.company);
      check(target?.roles.some(r => r.title === config.role && r.guide?.topics.includes(config.topic)),
        400, 'Choose a published company practice topic.');
      knowledge = require('./companyKnowledge').retrieve(target.roles.find(r => r.title === config.role),
        { ...config, round: config.topic === 'HR' ? 'behavioral' : 'technical' });
    }
    if (body.source === 'curated') {
      const pool = practice.bank[body.topic][difficulty];
      const { selection } = body;
      if (selection !== undefined) {
        check(Array.isArray(selection) && selection.length === count && new Set(selection).size === count &&
          selection.every(id => pool.some(item => item.id === id)), 400, 'Refresh the library and select questions from one level.');
      }
      check(count <= pool.length, 400, 'Insufficient curated questions.');
      const questions = practice.sample(body.topic, difficulty, count, selection);
      return createPractice(config, questionsFromProvider(questions, count), body, selection);
    }
  }
  let id;
  if (pricing.enabled()) {
    check(typeof body.requestKey === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(body.requestKey),
      400, 'Missing start key.');
    id = pricing.digest(['mcq', user, body.requestKey]).slice(0, 24);
    const fresh = await credits.atomic(session => credits.reserve(user, id, 'mcq',
      pricing.digest(config), body.quoteVersion, new Date(Date.now() + 3600000), session));
    if (!fresh) {
      const prior = await Session.findOne({ _id: id, user, kind: 'mcq' });
      check(prior, 409, 'Start in progress or failed. Reload to start a new attempt.');
      return view(prior);
    }
  }
  if (!id && zone) {
    const _id = pricing.digest(['practice', user, body.requestKey]).slice(0, 24);
    const existing = await Session.findOne({ _id, user, kind: 'mcq' });
    if (existing) {
      check(existing.startFingerprint === pricing.digest([config, undefined]), 409, 'Start key already used.');
      return view(existing);
    }
  }
  let questions;
  try {
    const raw = await generateMcqQuestions(config.role, difficulty, count, config.company, config.topic, knowledge);
    questions = questionsFromProvider(raw, count);
  } catch (error) {
    if (id) await credits.atomic(session => credits.transition(user, id, 'released', session));
    if (error instanceof AttemptError) throw error;
    throw new AttemptError(502, 'Unable to generate questions. Please try again.');
  }
  if (!id && zone) return createPractice(config, questions, body);
  const fields = fieldsFor(config, questions);
  if (!id) return view(await Session.create(fields));
  return credits.atomic(async session => {
    const held = await CreditReservation.updateOne({ _id: id, user, state: 'reserved' },
      { $set: fields.untimed ? { untimed: true, expiresAt: null } : { expiresAt: fields.deadlineAt } }, { session });
    check(held.matchedCount === 1, 409, 'Reservation expired.');
    const [saved] = await Session.create([{ ...fields, _id: id, creditReservationId: id }], { session });
    return view(saved);
  });
}

async function history(user, params = {}, reportsOnly = false) {
  const { mode, difficulty, date, page = '1' } = params;
  const filter = { user };
  if (reportsOnly) filter.completedAt = { $type: 'date' };
  check(typeof page === 'string' && /^[1-9]\d{0,6}$/.test(page), 400, 'Invalid page.');
  if (mode) {
    check(['technical', 'hr', 'jd', 'company', 'resume', 'mcq', 'legacy'].includes(mode), 400, 'Invalid mode.');
    if (mode === 'mcq') filter.kind = 'mcq';
    else if (mode === 'legacy') {
      filter.kind = { $ne: 'mcq' };
      filter['interviewContext.mode'] = { $exists: false };
    } else filter['interviewContext.mode'] = mode;
  }
  if (difficulty) {
    check(['easy', 'medium', 'hard'].includes(difficulty), 400, 'Invalid difficulty.');
    filter.difficulty = difficulty;
  }
  if (date) {
    check(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date), 400, 'Invalid date.');
    const range = { $gte: new Date(date), $lt: new Date(Date.parse(date) + 86400000) };
    filter.$or = [{ completedAt: range }, { completedAt: null, createdAt: range }];
  }
  const rows = await Session.find(filter)
    .select('role type kind topic source untimed retryOf difficulty company count durationMinutes createdAt deadlineAt completedAt overallScore interviewContext.mode interview.endsAt interview.state interview.report.partial')
    .sort('-createdAt -_id').skip((Number(page) - 1) * 20).limit(21).lean();
  return { sessions: rows.slice(0, 20).map(summary), hasMore: rows.length > 20, page: Number(page) };
}

const untimed = row => row.untimed === true && row.type === 'practice' && row.deadlineAt == null &&
  ['curated', 'retry', 'ai'].includes(row.source);

function requireMcq(row) {
  check(row.kind === 'mcq' && types.includes(row.type) && row.questions.length > 0 &&
    (untimed(row) || Number.isFinite(row.deadlineAt?.getTime())) && Number.isSafeInteger(row.answerRevision),
    409, 'This attempt cannot be resumed. Start a new test.');
}

async function load(user, id) {
  check(typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id), 400, 'Invalid session ID.');
  const doc = await Session.findOne({ _id: id, user });
  check(doc, 404, 'Session not found.');
  return doc.toObject();
}

function parseAnswers(row, body) {
  const { answers } = body || {};
  const invalid = 'Invalid answers. Check the question IDs and choices.';
  check(Array.isArray(answers) && answers.length <= row.questions.length, 400, invalid);
  check(Object.keys(body).every(key => key === 'answers' || key === 'revision') &&
    (body.revision === undefined || (Number.isSafeInteger(body.revision) && body.revision >= 0)),
    400, 'Invalid answer request.');
  const map = new Map();
  for (const item of answers) {
    check(item && typeof item === 'object' && !Array.isArray(item) &&
      Object.keys(item).length === 2 && typeof item.questionId === 'string' &&
      typeof item.userAnswer === 'string', 400, invalid);
    const { questionId, userAnswer } = item;
    const q = row.questions.find(q => q.questionId === questionId);
    check(q && !map.has(questionId), 400, invalid);
    // Accept an exact displayed option (original client) or its canonical letter.
    const index = q.options.indexOf(userAnswer);
    const choice = index < 0 ? userAnswer : 'ABCD'[index];
    check(choice === '' || /^[A-D]$/.test(choice), 400, invalid);
    map.set(questionId, choice);
  }
  return map;
}

function activeFilter(row, expired) {
  return {
    _id: row._id, user: row.user, kind: 'mcq', type: row.type,
    completedAt: null, deadlineAt: row.deadlineAt, answerRevision: row.answerRevision,
    // Evaluate the time boundary again inside the conditional database write.
    ...(untimed(row) ? { untimed: true } : {
      $expr: { [expired ? '$lte' : '$gt']: ['$deadlineAt', '$$NOW'] },
    }),
  };
}

async function save(user, id, body) {
  const row = await load(user, id);
  requireMcq(row);
  check(!row.completedAt, 409, 'Test already completed.');
  const answers = parseAnswers(row, body);
  check(body.revision !== undefined, 400, 'Missing answer revision.');
  check(body.revision === row.answerRevision && (untimed(row) || Date.now() < row.deadlineAt.getTime()),
    409, 'Test expired or changed. Reload to see the latest answers.');
  const fields = {};
  row.questions.forEach((q, i) => {
    fields['questions.' + i + '.userAnswer'] = answers.get(q.questionId) || '';
  });
  const updated = await Session.findOneAndUpdate(activeFilter(row, false),
    { $set: fields, $inc: { answerRevision: 1 } }, { returnDocument: 'after' });
  check(updated, 409, 'Test expired or changed. Reload to see the latest answers.');
  return { answerRevision: updated.answerRevision, serverNow: new Date() };
}

function grade(row, answers, expired) {
  let correct = 0;
  const questions = row.questions.map(q => {
    const userAnswer = (expired ? q.userAnswer : answers.get(q.questionId)) || '';
    const isCorrect = userAnswer !== '' && userAnswer === q.correctAnswer;
    if (isCorrect) correct++;
    return { ...q, userAnswer, isCorrect, score: isCorrect ? 10 : 0, feedback: q.explanation };
  });
  return {
    questions, overallScore: Number((10 * correct / questions.length).toFixed(1)),
    finalizedBy: expired ? 'deadline' : 'submit',
    completedAt: expired ? row.deadlineAt : new Date(),
  };
}

// GET and POST share the expiry path. At the boundary only persisted answers
// count. A losing writer reloads the winner or a more recent draft.
async function readOrSubmit(user, id, body, submit = false) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await load(user, id);
    if (!submit && row.type === 'interview' && row.kind === 'voice' && row.interview) {
      return interviews.view(await interviews.inspect(row));
    }
    if (!submit && row.type === 'interview' && (row.kind === 'voice' ||
        (!row.kind && row.questions.every(q => !q.options?.length)))) {
      return { ...summary(row), kind: 'voice', legacy: true, turns: row.questions.map((q, index) => ({
        seq: index + 1, question: q.questionText || q.question, answer: q.userAnswer,
        quickFeedback: q.feedback || q.explanation, score: q.score,
      })) };
    }
    if (!submit && row.completedAt) return view(row);
    requireMcq(row);
    const answers = submit ? parseAnswers(row, body) : null;
    if (row.completedAt) return view(row);
    const expired = !untimed(row) && Date.now() >= row.deadlineAt.getTime();
    if (!submit && !expired) return view(row);
    if (!expired) {
      check((body.revision ?? 0) === row.answerRevision, 409, 'Answers changed. Reload before submitting.');
    }
    const result = await credits.finalize(row, true, session => Session.findOneAndUpdate(activeFilter(row, expired),
      { $set: grade(row, answers, expired) }, { session, returnDocument: 'after', runValidators: true }));
    if (result) return view(result);
  }
  throw new AttemptError(409, 'Test changed. Reload to see the latest result.');
}

module.exports = { fieldsFor, questionsFromProvider, AttemptError, start, history, save, readOrSubmit };
