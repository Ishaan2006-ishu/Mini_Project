const router = require('express').Router();
const protect = require('../middleware/auth.middleware');
const Session = require('../models/Session');
const { bank, topics, levels } = require('../services/practiceBank');
const { AttemptError } = require('../services/mcq.service');

function endpoint(handler) {
  return async (req, res) => {
    try {
      res.json(await handler(req));
    } catch (error) {
      if (error instanceof AttemptError) return res.status(error.status).json({ message: error.message });
      res.status(503).json({ message: 'Practice unavailable. Please retry.' });
    }
  };
}

router.get('/topics', protect, endpoint(async req => {
  const list = Object.entries(topics).map(([topic, category]) => ({
    topic, category, prompts: Object.fromEntries(levels.map(level =>
      [level, bank[topic][level].map(q => q.questionText)])),
  }));
  const day = Math.floor(Date.now() / 86400000);
  const daily = list[day % list.length].topic;
  const done = await Session.exists({ user: req.user.id, kind: 'mcq', topic: daily, source: 'curated',
    completedAt: { $gte: new Date(day * 86400000), $lt: new Date((day + 1) * 86400000) } });
  return { topics: list, daily, done: Boolean(done) };
}));

const completed = user => ({ user, kind: 'mcq', completedAt: { $type: 'date' } });
const bookmark = value => endpoint(async req => {
  const match = /^([a-f0-9]{24}):(q[1-9]\d?)$/.exec(req.params.id);
  if (!match) throw new AttemptError(400, 'Invalid question.');
  const result = await Session.updateOne({ ...completed(req.user.id), _id: match[1],
    'questions.questionId': match[2] }, { $set: { 'questions.$.bookmarked': value } }, { timestamps: false });
  if (!result.matchedCount) throw new AttemptError(404, 'Completed question not found.');
  return { bookmarked: value };
});
router.post('/questions/:id/bookmark', protect, bookmark(true));
router.delete('/questions/:id/bookmark', protect, bookmark(false));

const revision = saved => endpoint(async req => {
  const { page = '1' } = req.query;
  if (typeof page !== 'string' || !/^[1-9]\d{0,6}$/.test(page)) throw new AttemptError(400, 'Invalid page.');
  const match = saved ? { bookmarked: true } : { isCorrect: false, userAnswer: { $type: 'string', $ne: '' } };
  const rows = await Session.find({ ...completed(req.user.id), questions: { $elemMatch: match } })
    .select('topic role questions completedAt').sort('-completedAt -_id').skip((Number(page) - 1) * 10).limit(11).lean();
  const questions = rows.slice(0, 10).flatMap(row => row.questions
    .filter(q => q.questionId && (saved ? q.bookmarked : q.isCorrect === false && q.userAnswer))
    .map(q => ({ sessionId: row._id, topic: row.topic || row.role, questionId: q.questionId,
      questionText: q.questionText, options: q.options, userAnswer: q.userAnswer,
      correctAnswer: q.correctAnswer, explanation: q.explanation, bookmarked: q.bookmarked })));
  return { questions, hasMore: rows.length > 10 };
});
router.get('/questions/bookmarks', protect, revision(true));
router.get('/practice/revision', protect, revision(false));
module.exports = router;
