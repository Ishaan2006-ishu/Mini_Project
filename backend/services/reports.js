const Session = require('../models/Session');
const { AttemptError, readOrSubmit } = require('./mcq.service');

function validateId(id) {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new AttemptError(400, 'Invalid report ID.');
}

async function read(user, id) {
  validateId(id);
  // Never trigger the session GET expiry/settlement path on an open attempt.
  const row = await Session.findOne({ user, _id: id }).select('completedAt').lean();
  if (!row?.completedAt) throw new AttemptError(404, 'Report not found.');
  return readOrSubmit(user, id);
}

async function retry(user, id, body) {
  validateId(id);
  const { seq, answer, requestKey } = body || {};
  if (!Number.isInteger(seq) || typeof answer !== 'string' || !answer.trim() || answer.length > 4000 ||
      typeof requestKey !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(requestKey)) {
    throw new AttemptError(400, 'Invalid retry.');
  }
  const attempt = { seq, answer: answer.trim(), requestKey, createdAt: new Date() };
  const filter = { user, _id: id, kind: 'voice', 'interview.state': 'completed',
    completedAt: { $type: 'date' }, 'interview.report.questionScores.seq': seq,
    'interview.turns': { $elemMatch: { seq, answer: { $type: 'string' } } } };
  const result = await Session.updateOne({ ...filter, 'retries.requestKey': { $ne: requestKey } },
    { $push: { retries: attempt } }, { runValidators: true, timestamps: false });
  if (!result.modifiedCount) {
    const row = await Session.findOne(filter).select('retries').lean();
    if (!row) throw new AttemptError(404, 'Reviewed answer not found.');
    const prior = row.retries?.find(r => r.requestKey === requestKey);
    if (!prior || prior.seq !== seq || prior.answer !== attempt.answer) throw new AttemptError(409, 'Retry changed.');
    attempt.createdAt = prior.createdAt;
  }
  return { retry: { seq, answer: attempt.answer, createdAt: attempt.createdAt } };
}

const score = n => Number.isFinite(n) ? n + '/10' : 'No score available';
function format(session) {
  const { report, mode, role, difficulty, completedAt, overallScore, turns, questions, retries } = session;
  const lines = ['MockMate | ' + role, [mode || session.kind || 'Legacy', difficulty, new Date(completedAt).toISOString()].join(' / '),
    'Overall: ' + score(overallScore)];
  if (session.source) lines.push([session.topic, session.source, session.untimed ? 'Untimed' : 'Timed'].filter(Boolean).join(' / '));
  if (turns) {
    lines.push('Coaching estimate only', turns.filter(t => t.answer).length + ' of ' + session.count + ' answered');
    if (report?.partial) lines.push('Partial report. ' + report.reason);
    if (!report) lines.push('Legacy record. Only saved details are available.');
    if (report) {
      lines.push(report.summary);
      for (const key of ['technicalScore', 'communicationScore', 'confidenceScore']) {
        if (Number.isFinite(report[key])) lines.push(key + ': ' + score(report[key]));
      }
      for (const skill of report.skills || []) lines.push(skill.label + ' ' + score(skill.score),
        (skill.seq ? 'Q' + skill.seq + ' - ' : 'Missing evidence - ') + skill.reasoning);
      for (const key of ['strengths', 'weaknesses', 'improvements']) {
        lines.push('', key.toUpperCase(), ...(report[key]?.length ? report[key] : ['No supporting evidence']));
      }
    }
    for (const turn of turns) {
      const review = report?.questionScores?.find(q => q.seq === turn.seq);
      lines.push('', turn.seq + '. ' + turn.question, turn.answer || (turn.skipped ? 'Skipped' : 'No answer'),
        turn.quickFeedback || '', score(review?.score ?? turn.score));
      if (review) lines.push('Evidence: ' + (review.evidence || 'No quote saved'), review.feedback,
        'Suggested answer: ' + (review.suggestedAnswer || 'Unavailable'));
      for (const retry of retries || []) if (retry.seq === turn.seq) lines.push('Separate practice: ' + retry.answer);
    }
  } else {
    if (questions.some(q => typeof q.isCorrect === 'boolean') &&
        questions.every(q => !q.userAnswer || typeof q.isCorrect === 'boolean')) {
      lines.push('Accuracy: ' + questions.filter(q => q.isCorrect).length + '/' + questions.length);
    }
    questions.forEach((q, i) => lines.push('', (i + 1) + '. ' + q.questionText, ...(q.options || []),
      'Answer: ' + (q.userAnswer || 'Unanswered'), 'Correct: ' + (q.correctAnswer || 'Unavailable'),
      q.explanation || q.feedback || 'No explanation saved'));
  }
  return lines.join('\n');
}

module.exports = { read, retry, format };
