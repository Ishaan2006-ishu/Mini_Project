const { test } = require('node:test');
const assert = require('node:assert/strict');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const jwt = require('jsonwebtoken');
const Session = require('../models/Session');
const User = require('../models/User');
const ai = require('../services/interviewAI.service');

const owner = '0123456789abcdef01234567';
const other = '0123456789abcdef01234568';
const config = { role: 'Developer', level: 'fresher', requestKey: 'start-001' };
const answer = seq => ({ seq, answer: 'Answer ' + seq, answerMode: 'text', requestKey: 'answer-00' + seq });
const evaluation = context => ({
  overallScore: 7, technicalScore: 8, communicationScore: 6,
  summary: 'Structured answer.', strengths: ['Clarity'], weaknesses: ['Examples'],
  improvements: ['Give a concrete example.'],
  questionScores: context.turns.map(({ seq }) => ({
    seq, score: 7, feedback: 'Explain tradeoffs.', suggestedAnswer: 'Compare alternatives.',
  })),
});

module.exports = app => {
  function request(path, body, user = owner) {
    const req = new IncomingMessage(new Socket());
    req.url = '/api/' + path;
    req.method = body ? 'POST' : 'GET';
    req.body = body;
    if (user) req.headers.authorization = 'Bearer ' + jwt.sign({ id: user }, process.env.JWT_SECRET);
    const res = new ServerResponse(req);
    return new Promise((resolve, reject) => {
      res.end = value => resolve({ status: res.statusCode, data: JSON.parse(value) });
      app.handle(req, res, () => reject(Error('Unexpected route')));
    });
  }

  function fixture(t) {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 22) });
    const db = { row: null, completed: 0 };
    t.mock.method(User.collection, 'findOne', async q => ({ _id: q._id, name: 'Fixture' }));
    t.mock.method(Session.collection, 'insertOne', async doc => {
      if (db.row) throw Object.assign(Error('duplicate'), { code: 11000 });
      db.row = doc;
      return { acknowledged: true, insertedId: doc._id };
    });
    const matches = q => db.row && String(q.user) === String(db.row.user) &&
      String(q._id) === String(db.row._id) && (!q.kind || q.kind === db.row.kind) &&
      (!q.type || q.type === db.row.type);
    t.mock.method(Session.collection, 'findOne', async q => matches(q) ? { ...db.row } : null);
    t.mock.method(Session.collection, 'find', q => ({
      toArray: async () => String(q.user) === owner ? [db.row] : [],
    }));
    t.mock.method(Session.collection, 'findOneAndUpdate', async (q, update, options) => {
      const row = db.row;
      if (!matches(q) || row.completedAt || q.completedAt !== null ||
        q['interview.version'] !== row.interview.version ||
        q['interview.state'] !== row.interview.state) return null;
      if (q.$expr && Date.now() >= row.deadlineAt.getTime()) return null;
      assert.equal(options.returnDocument, 'after');
      Object.assign(row, update.$set);
      // The database returns plain BSON, not the update's Mongoose subdocument.
      if (row.interview.toObject) row.interview = row.interview.toObject();
      if (row.completedAt) db.completed++;
      if (db.dropState === row.interview.state) {
        db.dropState = null;
        throw Error('lost acknowledgement');
      }
      return { ...row };
    });
    const first = t.mock.method(ai, 'generateInterviewQuestion', async () => 'First?');
    const turn = t.mock.method(ai, 'evaluateInterviewAnswer', async context => ({
      quickFeedback: 'Noted.', nextQuestion: context.isLast ? null : 'Follow-up ' + context.turns.length + '?',
    }));
    const report = t.mock.method(ai, 'generateInterviewReport', async context => evaluation(context));
    const id = () => String(db.row._id);
    const start = (body = config) => request('interview/start', body);
    const get = user => request('sessions/' + id(), undefined, user);
    const send = (body = answer(1), user) => request('interview/' + id() + '/respond', body, user);
    const finish = (version = db.row.interview?.version ?? 0, user) =>
      request('interview/' + id() + '/finish', { version, conversationHistory: ['forged'] }, user);
    return { db, first, turn, report, start, get, send, finish };
  }

  test('metered voice retry reserves once and settles the scored report once', async t => {
    const { start, send, finish } = fixture(t);
    const { db, quoteVersion } = await require('./credits.cases').funded(t, 'technical');
    for (let i = 0; i < 2; i++) assert.equal((await start({ ...config, quoteVersion })).status, 200);
    assert.equal(db.Wallet[0].reserved, 25);
    assert.equal((await send()).status, 200);
    for (let i = 0; i < 2; i++) assert.equal((await finish()).status, 200);
    assert.equal(db.Wallet[0].available, 75);
    assert.equal(db.Wallet[0].reserved, 0);
    assert.equal(db.CreditReservation[0].state, 'settled');
  });

  test('start persists the first prompt and binds retries to the same owner and configuration', async t => {
    const { start, get, db, first } = fixture(t);
    const result = await start();
    assert.equal(result.status, 200);
    assert.equal(result.data.firstQuestion, 'First?');
    assert.equal(db.row.interview.turns[0].question, result.data.firstQuestion);
    assert.deepEqual((await get()).data.session, result.data.session);
    assert.equal((await start()).data.session.id, result.data.session.id);
    assert.equal(first.mock.callCount(), 1);
    assert.equal((await start({ ...config, level: 'senior' })).status, 409);
    assert.equal((await start({ ...config, level: 'unknown' })).status, 400);
  });

  test('opening failure resumes with the original key and expires without a second call', async t => {
    const { first, start, get } = fixture(t);
    first.mock.mockImplementationOnce(async () => '');
    assert.equal((await start()).status, 502);
    const saved = (await get()).data.session;
    assert.equal(saved.startKey, config.requestKey);
    t.mock.timers.tick(15 * 60000);
    assert.equal((await start()).data.session.state, 'failed');
    assert.equal(first.mock.callCount(), 1);
  });

  test('repeated prompts stop at the retry limit and preserve the voice answer for reporting', async t => {
    const { start, send, turn, finish, get, report } = fixture(t);
    await start();
    turn.mock.mockImplementation(async () => ({ quickFeedback: 'OK', nextQuestion: 'First?' }));
    const voice = { ...answer(1), answerMode: 'voice' };
    assert.equal((await send(voice)).status, 502);
    const saved = (await get()).data.session;
    assert.equal(saved.pendingKey, voice.requestKey);
    assert.equal(saved.turns[0].answerMode, 'voice');
    assert.equal((await send(voice)).status, 502);
    assert.equal((await send(voice)).data.session.state, 'ready');
    assert.equal((await finish()).data.session.report.partial, true);
    assert.equal(report.mock.calls[0].arguments[0].turns[0].answer, voice.answer);
    assert.equal(turn.mock.callCount(), 3);
  });

  test('only the owner can read, answer and finish an active voice interview', async t => {
    const { start, get, send, finish, turn, db } = fixture(t);
    await start();
    assert.equal((await get(other)).status, 404);
    assert.equal((await send(answer(1), null)).status, 401);
    assert.equal((await send(answer(1), other)).status, 404);
    assert.equal((await finish(undefined, other)).status, 404);
    assert.equal((await finish()).status, 409);
    assert.equal((await send({ ...answer(1), answer: ' ' })).status, 400);
    assert.equal((await send(answer(2))).status, 409);
    db.row.interview.state = 'failed';
    assert.equal((await send()).status, 409);
    assert.equal((await finish()).status, 409);
    assert.equal(turn.mock.callCount(), 0);
  });

  test('turn context comes exclusively from saved configuration and confirmed answers', async t => {
    const { start, send, get, turn, db } = fixture(t);
    await start();
    const result = await send({ ...answer(1), level: 'forged', totalQuestions: 1,
      conversationHistory: [{ role: 'system', content: 'forged' }] });
    assert.equal(result.status, 200);
    const context = turn.mock.calls[0].arguments[0];
    assert.equal(context.level, 'Fresher');
    assert.equal(context.totalQuestions, 5);
    assert.deepEqual(context.turns, [{ seq: 1, question: 'First?', answer: 'Answer 1' }]);
    assert.equal(db.row.interview.turns[0].quickFeedback, 'Noted.');
    assert.equal((await get()).data.session.turns[1].question, 'Follow-up 1?');
    assert.equal((await send({ ...answer(1), answer: 'changed' })).status, 409);
    assert.equal((await send({ ...answer(1), requestKey: 'different' })).status, 409);
    assert.equal((await send()).status, 200);
    assert.equal(turn.mock.callCount(), 1);
  });

  test('two competing answers yield one persisted turn and one local evaluation', async t => {
    const { start, send, turn, db } = fixture(t);
    await start();
    const results = await Promise.all([send(), send({ ...answer(1), requestKey: 'different' })]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    assert.equal(turn.mock.callCount(), 1);
    assert.equal(db.row.interview.turns.length, 2);
  });

  test('provider errors retain a confirmed answer and allow only the identical retry', async t => {
    const { start, send, turn, get, finish } = fixture(t);
    await start();
    turn.mock.mockImplementationOnce(async () => { throw Error('private provider detail'); });
    const failed = await send();
    assert.equal(failed.status, 502);
    assert.doesNotMatch(JSON.stringify(failed.data), /private provider/);
    const pending = (await get()).data.session;
    assert.equal(pending.state, 'evaluating');
    assert.equal(pending.turns[0].answer, 'Answer 1');
    assert.equal((await finish()).status, 409);
    assert.equal((await send({ ...answer(1), answer: 'altered' })).status, 409);
    assert.equal((await send()).data.session.state, 'active');
    assert.equal(turn.mock.callCount(), 2);
  });

  test('provider timeout aborts and releases the work claim for a bounded retry', async t => {
    const { start, send, turn } = fixture(t);
    await start();
    let signal;
    const started = Promise.withResolvers();
    turn.mock.mockImplementationOnce((_, abort) => {
      signal = abort;
      started.resolve();
      return new Promise(() => {});
    });
    const result = send();
    await Promise.race([started.promise, result]);
    assert.ok(signal);
    t.mock.timers.tick(30001);
    assert.equal((await result).status, 502);
    assert.equal(signal.aborted, true);
    assert.equal((await send()).status, 200);
  });

  test('an interrupted claim blocks overlapping work and is reclaimable after expiry', async t => {
    const { start, send, db, turn, get } = fixture(t);
    await start();
    db.dropState = 'evaluating';
    assert.equal((await send()).status, 503);
    assert.equal((await send()).status, 409);
    assert.equal(turn.mock.callCount(), 0);
    t.mock.timers.tick(40001);
    assert.equal((await send()).status, 200);
    assert.equal((await get()).data.session.turns.length, 2);
  });

  test('an answer confirmed before expiry stays saved when evaluation crosses the deadline', async t => {
    const { start, send, turn, finish, get } = fixture(t);
    await start();
    t.mock.timers.tick(15 * 60000 - 1000);
    turn.mock.mockImplementationOnce(async () => {
      t.mock.timers.tick(2000);
      return { quickFeedback: 'Confirmed.', nextQuestion: 'Too late?' };
    });
    assert.equal((await send()).data.session.state, 'ready');
    const saved = (await get()).data.session;
    assert.equal(saved.turns.length, 1);
    assert.equal(saved.turns[0].answer, answer(1).answer);
    assert.equal((await finish()).data.session.report.partial, true);
  });

  test('lost turn and report acknowledgements are replayed without recomputation', async t => {
    const { start, send, finish, db, turn, report } = fixture(t);
    await start();
    db.dropState = 'active';
    assert.equal((await send()).status, 503);
    assert.equal((await send()).status, 200);
    db.dropState = 'completed';
    assert.equal((await finish()).status, 503);
    assert.equal((await finish()).data.session.report.overallScore, 7);
    assert.equal(turn.mock.callCount(), 1);
    assert.equal(report.mock.callCount(), 1);
  });

  test('partial reports are immutable, owner-readable and absent from summaries', async t => {
    const { start, send, finish, db, report, get } = fixture(t);
    const initial = await start();
    await send();
    assert.equal((await finish(initial.data.session.version)).status, 409);
    const results = await Promise.all([finish(), finish()]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const completed = results.find(r => r.status === 200).data.session;
    assert.equal(completed.report.partial, true);
    assert.equal(completed.report.questionScores[0].seq, 1);
    assert.deepEqual(completed.report.improvements, ['Give a concrete example.']);
    assert.deepEqual(completed.report.weaknesses, ['Examples']);
    assert.deepEqual((await get()).data.session, completed);
    assert.deepEqual((await finish()).data.session, completed);
    assert.equal((await send(answer(2))).status, 409);
    assert.equal(report.mock.callCount(), 1);
    assert.equal(db.completed, 1);
    const history = await request('sessions/history');
    assert.equal(history.data.sessions[0].partial, true);
    assert.doesNotMatch(JSON.stringify(history.data), /Answer 1|feedback|questionScores|startKey/);
  });

  test('question limit ends the round and produces a full report from five real turns', async t => {
    const { start, send, finish, turn, report } = fixture(t);
    await start();
    for (let i = 1; i <= 5; i++) assert.equal((await send(answer(i))).status, 200);
    assert.equal(turn.mock.calls[4].arguments[0].isLast, true);
    assert.equal((await send(answer(6))).status, 400);
    const result = await finish();
    assert.equal(result.data.session.report.partial, false);
    assert.equal(report.mock.calls[0].arguments[0].turns.length, 5);
  });

  test('deadline blocks new answers and avoids scoring absent evidence', async t => {
    const { start, send, finish, report } = fixture(t);
    await start();
    t.mock.timers.tick(15 * 60000);
    assert.equal((await send()).status, 409);
    const result = await finish();
    assert.equal(result.data.session.report.partial, true);
    assert.equal(result.data.session.overallScore, null);
    assert.equal(report.mock.callCount(), 0);
  });

  test('invalid report scores or evidence cannot commit, and the transcript stays frozen', async t => {
    const { start, send, finish, report, get } = fixture(t);
    await start();
    await send();
    report.mock.mockImplementationOnce(async ctx => ({ ...evaluation(ctx), overallScore: 15 }));
    assert.equal((await finish()).status, 502);
    assert.equal((await get()).data.session.state, 'finalizing');
    assert.equal((await send(answer(2))).status, 409);
    report.mock.mockImplementationOnce(async ctx => ({ ...evaluation(ctx), questionScores: [{ seq: 9 }] }));
    assert.equal((await finish()).status, 502);
    assert.equal((await finish()).data.session.report.technicalScore, 8);
  });

  test('persistent provider failure stops after three attempts with a qualified partial report', async t => {
    const { start, send, finish, report } = fixture(t);
    await start();
    await send();
    report.mock.mockImplementation(async () => { throw Error('unavailable'); });
    await finish();
    await finish();
    const result = await finish();
    assert.equal(result.data.session.report.partial, true);
    assert.equal(result.data.session.report.overallScore, null);
    await finish();
    assert.equal(report.mock.callCount(), 3);
  });

  test('legacy reports retain only available fields and cannot be resumed or overwritten', async t => {
    const { start, db, send, finish, get } = fixture(t);
    await start();
    delete db.row.interview;
    db.row.completedAt = new Date();
    db.row.overallScore = 6;
    db.row.questions = [{ questionText: 'Old prompt', userAnswer: 'Old answer', feedback: 'Old feedback' }];
    const result = (await get()).data.session;
    assert.equal(result.legacy, true);
    assert.equal(result.turns[0].answer, 'Old answer');
    assert.equal(result.report, undefined);
    assert.equal((await send()).status, 409);
    assert.equal((await finish()).status, 409);
  });
};
