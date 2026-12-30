const { test } = require('node:test');
const assert = require('node:assert/strict');
const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');

const owner = '0123456789abcdef01234567';
const other = '0123456789abcdef01234568';
const id = '0123456789abcdef01234569';
const start = Date.UTC(2026, 11, 22);
const questions = ['A', 'B', 'C'].map((correctAnswer, index) => ({
  questionText: 'Choose a number ' + index, options: ['A. One', 'B. Two', 'C. Three', 'D. Four'],
  correctAnswer, explanation: 'private explanation ' + index, feedback: 'private feedback',
}));
const answer = (questionId, userAnswer) => ({ questionId, userAnswer });
const choices = [answer('q1', 'A. One'), answer('q2', 'B')];

function safe(response) {
  assert.doesNotMatch(JSON.stringify(response), /correctAnswer|explanation|isCorrect|feedback|overallScore|private|"score"/i);
}

module.exports = (app, generate) => {
  function request(path, body, user = owner, method = body ? 'POST' : 'GET') {
    const req = new IncomingMessage(new Socket());
    // Give this fixture its own rate-limit bucket, separate from other API suites.
    Object.defineProperty(req.socket, 'remoteAddress', { value: '192.0.2.5' });
    req.url = '/api/' + path;
    req.method = method;
    req.body = body;
    if (user) req.headers.authorization = 'Bearer ' + jwt.sign({ id: user }, process.env.JWT_SECRET);
    const res = new ServerResponse(req);
    return new Promise((resolve, reject) => {
      res.end = data => resolve({ status: res.statusCode, data: JSON.parse(data) });
      app.handle(req, res, () => reject(new Error('Unexpected route')));
    });
  }
  const begin = (overrides = {}) => request('sessions/start', {
    role: 'Developer', difficulty: 'easy', type: 'practice', count: 3, durationMinutes: 1, ...overrides,
  });
  const get = user => request('sessions/' + id, undefined, user);
  const submit = (answers, revision = 0, user) =>
    request('sessions/' + id + '/submit', { answers, revision }, user);
  const save = (answers, revision = 0, user) =>
    request('sessions/' + id + '/answers', { answers, revision }, user, 'PUT');

  function fixture(t) {
    t.mock.timers.enable({ apis: ['Date'], now: start });
    const state = { row: null, writes: 0, advanceOnWrite: 0 };
    generate.mock.mockImplementation(async () => structuredClone(questions));
    t.mock.method(User.collection, 'findOne', async q => ({ _id: q._id, name: 'Fixture' }));
    t.mock.method(Session, 'create', async input => {
      if (Array.isArray(input)) {
        state.row = new Session({ ...input[0], createdAt: new Date() }).toObject();
        return [state.row];
      }
      state.row = new Session({ ...input, _id: id, createdAt: new Date() }).toObject();
      return state.row;
    });
    // Snapshot reads and conditional writes model a single document. Mongoose
    // still casts queries, dates, update paths and schema validators.
    const owns = q => state.row && String(q.user) === String(state.row.user) && String(q._id) === String(state.row._id);
    t.mock.method(Session.collection, 'findOne', async q => {
      if (!owns(q) || (q.type && q.type !== state.row.type)) return null;
      if (q.$or && !q.$or.some(branch => branch.kind === state.row.kind)) return null;
      return { ...state.row, questions: state.row.questions.map(item => ({ ...item })) };
    });
    t.mock.method(Session.collection, 'find', q => ({
      toArray: async () => String(q.user) === owner ? [state.row] : [],
    }));
    t.mock.method(Session.collection, 'findOneAndUpdate', async (q, update, options) => {
      if (state.advanceOnWrite) {
        t.mock.timers.tick(state.advanceOnWrite);
        state.advanceOnWrite = 0;
      }
      const row = state.row;
      if (!owns(q) || q.kind !== row.kind || q.type !== row.type || q.completedAt !== null ||
          row.completedAt || q.answerRevision !== row.answerRevision ||
          q.deadlineAt?.getTime() !== row.deadlineAt?.getTime()) return null;
      if (row.untimed) {
        assert.equal(q.untimed, true);
        assert.equal(q.$expr, undefined);
      } else {
        const op = Date.now() >= row.deadlineAt.getTime() ? '$lte' : '$gt';
        if (!q.$expr[op]) return null;
        assert.deepEqual(q.$expr[op], ['$deadlineAt', '$$NOW']);
      }
      assert.equal(options.returnDocument, 'after');
      for (const [path, value] of Object.entries(update.$set)) {
        if (path.startsWith('questions.')) row.questions[path.split('.')[1]].userAnswer = value;
        else row[path] = value;
      }
      if (update.$inc) row.answerRevision += update.$inc.answerRevision;
      if (row.completedAt) state.writes++;
      if (state.loseResponse) throw Error('lost response');
      return { ...row };
    });
    return state;
  }

  const topicTest = { source: 'curated', topic: 'DSA', count: 2, untimed: true, requestKey: 'practice-key' };

  test('practice library covers 540 unique prompts and only returns owner progress without keys', async t => {
    fixture(t);
    const { bank, levels, sample } = require('../services/practiceBank');
    const { questionsFromProvider } = require('../services/mcq.service');
    t.mock.method(Session, 'exists', async q => { assert.equal(q.user, owner); return null; });
    t.mock.method(Session, 'aggregate', async pipeline => {
      const filter = pipeline[0].$match;
      assert.equal(String(filter.user), owner);
      assert.equal(filter.source, 'curated');
      assert.equal(filter.mockId, null);
      assert.equal(filter.completedAt.$type, 'date');
      assert.equal(pipeline[1].$sort.completedAt, -1);
      return [true, false].map((correct, i) => ({
        _id: { topic: 'DSA', level: 'easy', prompt: bank.DSA.easy[i].questionText }, correct,
      }));
    });
    const list = await request('topics');
    safe(list);
    assert.equal(list.data.topics.length, 18);
    assert.deepEqual(list.data.topics[0].progress.easy.slice(0, 3).map(q => q.status), ['solved', 'review', 'new']);
    const prompts = new Set();
    const ids = new Set();
    for (const topic of Object.keys(bank)) {
      for (const level of levels) {
        assert.equal(bank[topic][level].length, 10);
        const set = questionsFromProvider(sample(topic, level, 10), 10);
        set.forEach((q, i) => {
          const item = bank[topic][level].find(entry => entry.questionText === q.questionText);
          prompts.add(item.questionText.toLowerCase());
          ids.add(item.id);
          assert.ok(item.chapter && item.explanation);
          assert.equal(q.options['ABCD'.indexOf(q.correctAnswer)].slice(3), item.choices[item.index]);
          assert.equal(q.questionId, 'q' + (i + 1));
        });
      }
    }
    assert.equal(prompts.size, 540);
    assert.equal(ids.size, 540);
  });

  test('library starts only requested questions and rejects forged and cross-level selections', async t => {
    fixture(t);
    const { bank } = require('../services/practiceBank');
    const first = bank.DSA.easy[4], second = bank.DSA.easy[8];
    for (const selection of [[first.id], [first.id, first.id], [first.id, 'invalid'],
      [first.id, bank.DSA.hard[0].id], [first.id, bank.OS.easy[0].id]]) {
      assert.equal((await begin({ ...topicTest, selection })).status, 400);
    }
    const picked = await begin({ ...topicTest, selection: [first.id, second.id] });
    safe(picked);
    assert.deepEqual(picked.data.session.questions.map(q => q.questionText).sort(),
      [first.questionText, second.questionText].sort());
  });

  test('curated untimed practice survives refresh and finalizes once without credits or provider', async t => {
    const state = fixture(t);
    const { db } = await require('./credits.cases').funded(t, 'mcq');
    const calls = generate.mock.callCount();
    const created = await begin(topicTest);
    safe(created);
    assert.equal(created.data.session.deadlineAt, null);
    assert.equal(db.CreditReservation.length, 0);
    assert.equal(generate.mock.callCount(), calls);
    t.mock.timers.tick(86400000);
    assert.equal((await save([answer('q1', 'A')])).status, 200);
    const restored = await get();
    safe(restored);
    assert.equal(restored.data.session.answers.length, 1);
    const report = (await submit([answer('q1', 'A')], 1)).data.result;
    assert.equal(report.questions[1].userAnswer, '');
    assert.equal(report.finalizedBy, 'submit');
    assert.deepEqual((await submit([], 1)).data.result, report);
    assert.equal(state.writes, 1);
  });

  test('generated topic practice passes only allowed topics and enforces server time', async t => {
    fixture(t);
    for (const patch of [{ topic: 'unknown' }, { source: 'custom' }, { untimed: 'yes' }, { count: 11 }]) {
      assert.equal((await begin({ ...topicTest, ...patch })).status, 400);
    }
    const created = await begin({ ...topicTest, source: 'ai', count: 3, untimed: false });
    safe(created);
    assert.equal(generate.mock.calls.at(-1).arguments[4], 'DSA');
    t.mock.timers.tick(60001);
    assert.equal((await submit(choices)).data.result.finalizedBy, 'deadline');
  });

  test('revision and bookmarks are owner scoped and retries omit previous grading and choices', async t => {
    const state = fixture(t);
    await begin(topicTest);
    const path = 'questions/' + id + ':q1/bookmark';
    t.mock.method(Session.collection, 'updateOne', async (filter, update) => {
      assert.equal(filter.completedAt.$type, 'date');
      assert.equal(filter.kind, 'mcq');
      if (String(filter.user) !== owner || !state.row.completedAt) return { matchedCount: 0 };
      state.row.questions[0].bookmarked = update.$set['questions.$.bookmarked'];
      return { matchedCount: 1 };
    });
    assert.equal((await request(path, {})).status, 404);
    const retry = { source: 'retry', retryOf: id, questionId: 'q1', requestKey: 'new-attempt' };
    assert.equal((await begin(retry)).status, 409);
    const wrong = state.row.questions[0].correctAnswer === 'A' ? 'B' : 'A';
    await submit([answer('q1', wrong)]);
    assert.equal((await request(path, {}, other)).status, 404);
    assert.equal((await request(path, {})).data.bookmarked, true);
    assert.equal((await request('questions/bookmarks')).data.questions.length, 1);
    assert.equal((await request('practice/revision')).data.questions.length, 1);
    assert.equal((await request(path, undefined, owner, 'DELETE')).data.bookmarked, false);
    assert.equal((await request('sessions/start', retry, other)).status, 404);
    const original = state.row;
    const result = await begin(retry);
    safe(result);
    assert.equal(result.data.session.questions.length, 1);
    assert.equal(result.data.session.answers.length, 0);
    assert.equal(original.questions[0].userAnswer, wrong);
    assert.ok(original.completedAt);
  });

  test('targeted practice only accepts the published role and topics for a company', async t => {
    fixture(t);
    t.mock.method(require('../models/Company').collection, 'findOne', async () => null);
    const targeted = { ...topicTest, company: 'PayPal', role: 'Software Engineer' };
    assert.equal((await begin({ ...targeted, topic: 'English' })).status, 400);
    assert.equal((await begin({ ...targeted, role: 'Unknown' })).status, 400);
    assert.equal((await begin(targeted)).data.session.company, 'PayPal');
  });

  test('metered untimed AI practice holds only once and settles on explicit completion', async t => {
    const state = fixture(t);
    const { db, quoteVersion } = await require('./credits.cases').funded(t, 'mcq');
    const params = { ...topicTest, source: 'ai', count: 3, quoteVersion };
    const first = (await begin(params)).data.session;
    assert.equal((await begin(params)).data.session.id, first.id);
    assert.equal(first.deadlineAt, null);
    assert.equal(db.CreditReservation[0].expiresAt, null);
    assert.equal(db.Wallet[0].reserved, 5);
    t.mock.timers.tick(86400000);
    const path = 'sessions/' + first.id + '/submit';
    const final = await request(path, { answers: choices });
    assert.equal(final.data.result.finalizedBy, 'submit');
    assert.deepEqual((await request(path, { answers: [] })).data.result, final.data.result);
    assert.equal(state.writes, 1);
    assert.equal(db.CreditReservation[0].state, 'settled');
    assert.equal(db.Wallet[0].reserved, 0);
  });

  test('metered MCQ replays the start and grades the held attempt once', async t => {
    fixture(t);
    const { db, quoteVersion } = await require('./credits.cases').funded(t, 'mcq');
    const params = { quoteVersion, requestKey: 'test-123' };
    const first = await begin(params);
    assert.equal(first.status, 201);
    assert.equal((await begin(params)).data.session.id, first.data.session.id);
    assert.equal(db.Wallet[0].reserved, 5);
    t.mock.timers.tick(61000);
    await require('../services/repair').repair(db.CreditReservation[0]);
    assert.equal((await request('sessions/' + first.data.session.id)).status, 200);
    assert.equal(db.Wallet[0].available, 95);
    assert.equal(db.Wallet[0].reserved, 0);
    assert.equal(db.CreditReservation[0].state, 'settled');
  });

  test('active start, restore, draft and history have independent public allowlists', async t => {
    const state = fixture(t);
    const created = await begin();
    assert.equal(created.status, 201);
    safe(created);
    assert.deepEqual(Object.keys(created.data.session.questions[0]).sort(), ['options', 'questionId', 'questionText']);
    assert.equal(created.data.session.id, id);
    assert.equal(Date.parse(created.data.session.deadlineAt), start + 60000);
    state.row.questions[0].feedback = 'private feedback';
    const saved = await save(choices);
    assert.equal(saved.status, 200);
    safe(saved);
    t.mock.timers.tick(23500);
    const restored = await get();
    safe(restored);
    const active = restored.data.session;
    assert.equal(Date.parse(active.deadlineAt) - Date.parse(active.serverNow), 36500);
    assert.equal(active.answerRevision, 1);
    assert.deepEqual(active.answers, [answer('q1', 'A'), answer('q2', 'B')]);
    const history = await request('sessions/history');
    safe(history);
    assert.equal(history.data.sessions.length, 1);
    assert.equal(history.data.sessions[0].questions, undefined);
    assert.equal(history.data.sessions[0].user, undefined);
    assert.equal(history.data.sessions[0].answers, undefined);
  });

  test('unauthorized reads, writes and cross-workflow updates are rejected', async t => {
    const state = fixture(t);
    await begin({ type: 'interview' });
    assert.equal((await get(null)).status, 401);
    assert.equal((await get(other)).status, 404);
    assert.equal((await save(choices, 0, other)).status, 404);
    assert.equal((await submit(choices, 0, other)).status, 404);
    assert.deepEqual((await request('sessions/history', undefined, other)).data.sessions, []);
    for (const action of ['respond', 'finish']) {
      const result = await request('interview/' + id + '/' + action, {});
      assert.equal(result.status, 404);
      safe(result);
    }
    state.row.kind = 'voice';
    assert.equal((await submit(choices)).status, 409);
    assert.equal((await save(choices)).status, 409);
    assert.equal(state.writes, 0);
  });

  test('invalid start configuration does not invoke AI', async t => {
    fixture(t);
    const calls = generate.mock.callCount();
    for (const config of [{ type: 'voice' }, { count: 31 }, { count: 1.5 }, { durationMinutes: -1 },
      { durationMinutes: 9999 }, { role: {} }, { difficulty: 'unknown' }]) {
      assert.equal((await begin(config)).status, 400);
    }
    assert.equal(generate.mock.callCount(), calls);
  });

  test('bad AI keys, duplicates, missing explanations and malformed options never become sessions', async t => {
    const state = fixture(t);
    for (const patch of [
      { correctAnswer: undefined }, { correctAnswer: 'Z' }, { explanation: '' },
      { questionText: 'The correct answer is A.' },
      { options: ['A. One (correct)', 'B. Two', 'C. Three', 'D. Four'] },
      { questionText: 'CHOOSE a number 1?' }, { questionText: 'Answer: A' },
      { questionText: questions[1].questionText }, { options: ['A. One'] },
      { options: ['A. One', 'B. One', 'C. Three', 'D. Four'] },
      { options: ['B. One', 'A. Two', 'C. Three', 'D. Four'] },
    ]) {
      generate.mock.mockImplementationOnce(async () => [{ ...questions[0], ...patch }, ...questions.slice(1)]);
      const result = await begin();
      assert.equal(result.status, 502);
      safe(result);
    }
    generate.mock.mockImplementationOnce(async () => { throw Error('private provider text'); });
    safe(await begin());
    assert.equal(state.row, null);
  });

  test('invalid answer shapes, IDs, duplicates and spoofed options cannot alter the attempt', async t => {
    const state = fixture(t);
    await begin();
    for (const invalid of [null, {}, undefined, [null], [answer('q0', 'A')], [answer('q1', 1)],
      [answer('q1', 'A. fake')], [answer('q1', 'Z')], [choices[0], choices[0]],
      [{ ...choices[0], isCorrect: true }], [answer(['q1'], 'A')]]) {
      const result = await submit(invalid);
      assert.equal(result.status, 400);
      safe(result);
      assert.equal((await save(invalid)).status, 400);
    }
    assert.equal(state.row.answerRevision, 0);
    assert.equal(state.writes, 0);
  });

  test('manual submission grades partial answers and returns only the stored report on retries', async t => {
    const state = fixture(t);
    await begin({ type: 'interview' });
    const first = await submit([answer('q1', 'A'), answer('q2', 'C'), answer('q3', '')]);
    assert.equal(first.status, 200);
    const report = first.data.result;
    assert.equal(report.overallScore, 3.3);
    assert.equal(report.finalizedBy, 'submit');
    assert.deepEqual(report.questions.map(q => q.score), [10, 0, 0]);
    assert.equal(report.questions[2].userAnswer, '');
    assert.equal(report.questions[0].correctAnswer, 'A');
    assert.equal(report.questions[0].explanation, questions[0].explanation);
    assert.equal(report.user, undefined);
    assert.deepEqual((await submit(choices)).data.result, report);
    assert.deepEqual((await get()).data.session, report);
    assert.equal((await get(other)).status, 404);
    assert.equal((await save(choices)).status, 409);
    const history = await request('sessions/history');
    assert.equal(history.data.sessions[0].overallScore, 3.3);
    const exported = await request('reports/' + id + '/export');
    assert.match(exported.data.text, /Accuracy: 1\/3/);
    assert.match(exported.data.text, /private explanation 0/);
    assert.equal((await request('reports/' + id + '/export', undefined, other)).status, 404);
    assert.equal(history.data.sessions[0].questions, undefined);
    assert.equal(state.writes, 1);
  });

  test('stale revisions cannot replace a saved draft or finalize it', async t => {
    fixture(t);
    await begin();
    const concurrent = await Promise.all([save(choices), save(choices)]);
    assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 409]);
    assert.equal((await save([])).status, 409);
    assert.equal((await submit([])).status, 409);
    safe(await get());
    assert.equal((await submit(choices, 1)).data.result.overallScore, 6.7);
  });

  test('deadline rejects late choices and only grades the last acknowledged snapshot', async t => {
    const state = fixture(t);
    await begin();
    await save(choices);
    t.mock.timers.tick(60000);
    assert.equal((await save([], 1)).status, 409);
    const [manual, automatic, retry] = await Promise.all([submit([], 1), get(), submit(choices, 1)]);
    const report = automatic.data.session;
    assert.equal(report.finalizedBy, 'deadline');
    assert.equal(report.overallScore, 6.7);
    assert.deepEqual(manual.data.result, report);
    assert.deepEqual(retry.data.result, report);
    assert.equal(state.writes, 1);
  });

  test('a manual write crossing the deadline cannot count late answers', async t => {
    const state = fixture(t);
    await begin();
    state.advanceOnWrite = 60000;
    const result = await submit(choices);
    assert.equal(result.data.result.finalizedBy, 'deadline');
    assert.equal(result.data.result.overallScore, 0);
    assert.equal(state.writes, 1);
  });

  test('simultaneous conflicting submissions cannot change the winning result', async t => {
    const state = fixture(t);
    await begin();
    const results = await Promise.all([submit(choices), submit([]), submit([choices[0]])]);
    for (const result of results) {
      assert.equal(result.status, 200);
      assert.deepEqual(result.data.result, results[0].data.result);
    }
    assert.equal(state.writes, 1);
  });

  test('late draft write cannot replace a previously acknowledged answer', async t => {
    const state = fixture(t);
    await begin();
    assert.equal((await save([choices[0]])).status, 200);
    state.advanceOnWrite = 60000;
    assert.equal((await save(choices, 1)).status, 409);
    assert.equal((await get()).data.session.overallScore, 3.3);
    assert.equal(state.writes, 1);
  });

  test('unexpected body fields or invalid revisions cannot override server grading', async t => {
    const state = fixture(t);
    await begin();
    for (const fields of [{ overallScore: 10 }, { completedAt: new Date() }, { revision: null },
      { revision: -1 }, { revision: '0' }, { revision: 1.5 }]) {
      const result = await request('sessions/' + id + '/submit', { answers: [], ...fields });
      assert.equal(result.status, 400);
      safe(result);
    }
    assert.equal(state.writes, 0);
  });

  test('retry after lost commit response loads the immutable winning report', async t => {
    const state = fixture(t);
    await begin();
    state.loseResponse = true;
    const failed = await submit(choices);
    assert.equal(failed.status, 503);
    assert.equal(state.writes, 1);
    state.loseResponse = false;
    safe(failed);
    const retry = await submit([]);
    assert.equal(retry.data.result.overallScore, 6.7);
    assert.equal(state.writes, 1);
  });

  test('legacy completed reports stay readable and undated attempts stay closed', async t => {
    const state = fixture(t);
    await begin();
    delete state.row.kind;
    delete state.row.deadlineAt;
    delete state.row.answerRevision;
    const active = await get();
    assert.equal(active.status, 409);
    safe(active);
    assert.equal((await submit(choices)).status, 409);
    state.row.completedAt = new Date();
    state.row.overallScore = 8;
    const historical = (await get()).data.session;
    assert.equal(historical.overallScore, 8);
    assert.equal(historical.deadlineAt, undefined);
    assert.equal((await submit([])).status, 409);
    assert.equal(state.writes, 0);
  });
};
