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
  skills: require('../services/interviewReport').rubric(context.mode).map(label =>
    ({ label, score: 7, reasoning: 'Answer gives a concrete example.', seq: context.turns[0].seq })),
  overallScore: 7, technicalScore: 8, communicationScore: 6,
  summary: 'Structured answer.', strengths: ['Clarity'], weaknesses: ['Examples'],
  improvements: ['Give a concrete example.'],
  questionScores: context.turns.map(({ seq, answer }) => ({
    evidence: answer,
    seq, score: 7, feedback: 'Explain tradeoffs.', suggestedAnswer: 'Compare alternatives.',
  })),
});

module.exports = app => {
  test('personalized questions require a resume phrase and follow-ups cite the last answer', async t => {
    const { OpenAI } = require('openai');
    const create = t.mock.method(OpenAI.Chat.Completions.prototype, 'create', async () => ({
      choices: [{ message: { content: JSON.stringify(reply) } }],
    }));
    const previous = process.env.OPENROUTER_API_KEY;
    process.env.OPENROUTER_API_KEY = 'fixture';
    t.after(() => {
      if (previous === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = previous;
    });
    const context = { mode: 'resume', resume: { projects: 'Portfolio tracker' },
      turns: [{ answer: 'I kept a cache' }, { answer: 'I added retries' }] };
    let reply = { question: 'What did you build in Portfolio tracker?', source: 'Portfolio tracker' };
    assert.equal(await ai.generateInterviewQuestion(context), reply.question);
    reply = { question: 'Tell me about robotics?', source: 'robotics' };
    await assert.rejects(ai.generateInterviewQuestion(context), /evidence/);
    reply = { nextQuestion: 'Why a cache?', source: 'cache' };
    await assert.rejects(ai.evaluateInterviewAnswer(context), /evidence/);
    reply = { nextQuestion: 'How did you test retries?', source: 'retries', quickFeedback: 'Explain the limit.' };
    assert.equal((await ai.evaluateInterviewAnswer(context)).nextQuestion, reply.nextQuestion);
    reply = { nextQuestion: 'Why did you add {detail}?', source: 'retries', quickFeedback: 'Explain the limit.' };
    assert.equal((await ai.evaluateInterviewAnswer(context)).nextQuestion, 'Why did you add retries?');
    reply.nextQuestion = 'How did you measure the impact?';
    assert.match((await ai.evaluateInterviewAnswer(context)).nextQuestion, /retries/);
    reply.nextQuestion = 'You added retries. How did you test {detail}?';
    assert.equal((await ai.evaluateInterviewAnswer(context)).nextQuestion, 'You added retries. How did you test retries?');
    const prompt = create.mock.calls.at(-1).arguments[0].messages.at(-1);
    assert.equal(JSON.parse(prompt.content).latestAnswer, 'I added retries');
    context.turns = [{ seq: 1, question: 'How?', answer: 'I added retries. I used a timer.' },
      { seq: 3, question: 'Why?', answer: 'To avoid excessive requests.' }];
    reply = { questionScores: [{ seq: 1, evidenceId: 'Q1.2' }] };
    const report = await ai.generateInterviewReport(context);
    assert.equal(report.questionScores[0].evidence, 'I used a timer.');
    reply.questionScores[0].evidenceId = 'Q3.1';
    await assert.rejects(ai.generateInterviewReport(context), /Unverified quote/);
    assert.equal(create.mock.callCount(), 9);
  });

  function request(path, body, user = owner, method) {
    const req = new IncomingMessage(new Socket());
    // Keep interview requests independent of the other suites' API rate limits.
    Object.defineProperty(req.socket, 'remoteAddress', { value: '192.0.2.6' });
    req.url = '/api/' + path;
    req.method = method || (body ? 'POST' : 'GET');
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
      if (q.$expr) {
        assert.equal(q.$expr.$gt[1], '$$NOW');
        const path = q.$expr.$gt[0];
        const cutoff = path === '$deadlineAt' ? row.deadlineAt : row.interview[path.split('.')[1]];
        if (Date.now() >= cutoff.getTime()) return null;
      }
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
    const control = (action, version = db.row.interview.version, user) =>
      request('interview/' + id() + '/' + action, { version }, user);
    return { db, first, turn, report, start, get, send, finish, control };
  }

  const studio = { ...config, mode: 'technical', durationMinutes: 10, difficulty: 'hard', tone: 'supportive', topic: 'APIs' };

  test('skips persist once, consume turns and never become answer evidence', async t => {
    const { start, send, finish, turn, get, report } = fixture(t);
    await start(studio);
    const skip = { seq: 1, requestKey: 'skip-001', skip: true };
    assert.equal((await send({ ...skip, answer: 'fake' })).status, 400);
    assert.equal((await send(skip)).data.session.turns[1].seq, 2);
    await send(skip);
    assert.equal(turn.mock.callCount(), 1);
    assert.equal((await get()).data.session.turns[0].skipped, true);
    turn.mock.mockImplementationOnce(async () => ({ quickFeedback: 'OK', nextQuestion: 'Third?' }));
    await send(answer(2));
    assert.equal((await finish()).data.session.report.partial, true);
    assert.deepEqual(report.mock.calls[0].arguments[0].turns.map(t => t.seq), [2]);
  });

  test('skipping the entire session finishes unscored and calls no report provider', async t => {
    const { start, send, finish, turn, report } = fixture(t);
    await start(studio);
    turn.mock.mockImplementation(async ctx => ({ nextQuestion: 'Next ' + ctx.previousQuestions.length + '?' }));
    for (let seq = 1; seq <= 5; seq++) {
      assert.equal((await send({ seq, skip: true, requestKey: 'skip-key-' + seq })).status, 200);
    }
    const result = (await finish()).data.session;
    assert.equal(result.report.partial, true);
    assert.equal(result.overallScore, null);
    assert.equal(report.mock.callCount(), 0);
    assert.equal(turn.mock.callCount(), 4);
  });

  test('all studio rubrics reject fabricated evidence, missing suggestions and invalid skill scores', () => {
    const { validateReport } = require('../services/interviewReport');
    for (const mode of ['technical', 'company', 'hr', 'jd', 'resume']) {
      const turns = [answer(1)];
      const raw = evaluation({ mode, turns });
      const validate = () => validateReport(raw, turns, 5, mode);
      assert.equal(validate().mode, mode);
      raw.skills[1].score = 11;
      assert.throws(validate);
      raw.skills[1].score = null;
      assert.throws(validate);
      raw.skills[1].seq = null;
      assert.equal(validate().skills[1].score, null);
      raw.questionScores[0].evidence = 'invented';
      assert.throws(validate);
      raw.questionScores[0].evidence = 'Answer';
      delete raw.questionScores[0].suggestedAnswer;
      assert.throws(validate);
    }
  });

  test('saved reports export only for their owner and replay separate retries without regrading', async t => {
    const { start, send, finish, db, get, report } = fixture(t);
    await start({ ...studio, mode: 'hr' });
    await send();
    const path = 'reports/' + db.row._id;
    assert.equal((await request(path + '/export')).status, 404);
    const saved = (await finish()).data.session;
    assert.equal(saved.report.skills[0].label, 'Behavioral reasoning');
    assert.equal(saved.report.questionScores[0].evidence, 'Answer 1');
    assert.equal((await request(path + '/export', undefined, other)).status, 404);
    assert.match((await request(path + '/export')).data.text, /Evidence: Answer 1/);
    t.mock.method(Session.collection, 'updateOne', async (query, update) => {
      assert.equal(query['interview.report.questionScores.seq'], 1);
      assert.equal(query['interview.state'], 'completed');
      assert.deepEqual(Object.keys(update), ['$push']);
      if (String(query.user) !== owner || db.row.retries?.length) return { modifiedCount: 0 };
      db.row.retries = [update.$push.retries];
      return { modifiedCount: 1 };
    });
    const retry = { seq: 1, answer: 'Different example', requestKey: 'retry-001' };
    assert.equal((await request(path + '/retry', retry, other)).status, 404);
    assert.equal((await request(path + '/retry', retry)).status, 200);
    assert.equal((await request(path + '/retry', retry)).status, 200);
    assert.equal((await request(path + '/retry', { ...retry, answer: 'Edited' })).status, 409);
    const restored = (await get()).data.session;
    assert.deepEqual(restored.report, saved.report);
    assert.equal(restored.retries.length, 1);
    assert.equal(restored.retries[0].answer, retry.answer);
    assert.equal(report.mock.callCount(), 1);
  });

  test('history filters and paginates on the server before serializing safe summaries', async t => {
    t.mock.method(User.collection, 'findOne', async q => ({ _id: q._id, name: 'Fixture' }));
    t.mock.method(Session.collection, 'find', (q, options) => {
      assert.equal(String(q.user), owner);
      assert.equal(q.difficulty, 'hard');
      assert.equal(q['interviewContext.mode'], 'hr');
      assert.equal(+q.$or[0].completedAt.$gte, Date.UTC(2026, 0, 1));
      assert.equal(options.skip, 20);
      assert.equal(options.limit, 21);
      return { toArray: async () => Array(21).fill({ kind: 'voice', interview: { turns: ['hidden'] } }) };
    });
    const page = await request('sessions/history?date=2026-01-01&mode=hr&difficulty=hard&page=2');
    assert.equal(page.data.sessions.length, 20);
    assert.equal(page.data.hasMore, true);
    assert.doesNotMatch(JSON.stringify(page.data), /hidden/);
    for (const invalid of ['date=2026-02-31', 'mode=coding', 'page=-1', 'difficulty=bad']) {
      assert.equal((await request('reports?' + invalid)).status, 400);
    }
  });

  test('analytics streams eligible sessions beyond page one and separates incompatible metrics', async t => {
    t.mock.method(User.collection, 'findOne', async q => ({ _id: q._id, name: 'Fixture' }));
    const base = { role: 'Dev', difficulty: 'easy', kind: 'mcq', completedAt: new Date(), overallScore: 6 };
    const voice = { ...base, kind: 'voice', interviewContext: { mode: 'hr' }, interview: {
      state: 'completed', report: { mode: 'hr', partial: false, overallScore: 6, rubricVersion: 'studio-1',
        skills: [{ label: 'Clarity', score: 4, seq: 1 }, { label: 'Answer structure', score: null }] },
    } };
    t.mock.method(Session, 'find', q => {
      assert.equal(q.user, owner);
      return { select() { return this; }, sort() { return this; }, lean() { return this; },
        cursor: () => [...Array(23).fill(base), { ...base, overallScore: 0 }, voice,
          { ...voice, difficulty: 'hard' }, { ...voice, interviewContext: { mode: 'technical' },
            interview: { state: 'completed', report: { ...voice.interview.report, mode: 'technical' } } },
          { ...voice, interview: { ...voice.interview, report: { ...voice.interview.report, partial: true } } },
          { ...voice, interview: { state: 'cancelled' } }, { ...base, overallScore: null }] };
    });
    const { data } = await request('analytics/summary');
    assert.equal(data.total, 27);
    assert.equal(data.series.length, 4);
    assert.equal(data.series[0].average, 5.75);
    assert.equal(data.series[0].trend.length, 12);
    assert.deepEqual(data.series[1].skills, [{ label: 'Clarity', average: 4, count: 1 }]);
  });

  test('topic analytics separates generated, curated, timed and retry scores', async t => {
    t.mock.method(User.collection, 'findOne', async q => ({ _id: q._id }));
    const base = { kind: 'mcq', type: 'practice', role: 'Technical', difficulty: 'easy',
      source: 'curated', topic: 'DSA', count: 2, untimed: true, overallScore: 5, completedAt: new Date() };
    t.mock.method(Session, 'find', () => ({
      select() { return this; }, sort() { return this; }, lean() { return this; },
      cursor: () => [base, { ...base, overallScore: 10 }, { ...base, source: 'ai' },
        { ...base, source: 'retry' }, { ...base, untimed: false, durationMinutes: 10 }, { ...base, topic: 'CN' }],
    }));
    const { data } = await request('analytics/summary');
    assert.equal(data.total, 6);
    assert.equal(data.series.length, 5);
    assert.deepEqual(data.series[0].skills, [{ label: 'DSA', count: 2, average: 7.5 }]);
  });

  test('studio validates mode-specific inputs before creating sessions or calling AI', async t => {
    const { start, db, first } = fixture(t);
    for (const invalid of [{ mode: 'coding' }, { mode: 'full' }, { mode: 'resume' }, { mode: 'company' },
      { mode: 'jd', jobDescription: '  ' }, { difficulty: 'unknown' }, { durationMinutes: 5 },
      { channel: 'video' }, { tone: 'unknown' }, { topic: {} }, { role: '' }]) {
      assert.equal((await start({ ...studio, ...invalid })).status, 400);
    }
    assert.equal(first.mock.callCount(), 0);
    assert.equal(db.row, null);
  });

  test('studio pause freezes allowance and resume preserves deadline, owner and confirmed progress', async t => {
    const { start, control, send, get, first, db } = fixture(t);
    const initial = await start(studio);
    assert.equal(initial.status, 200);
    assert.equal(initial.data.session.difficulty, 'hard');
    assert.equal(first.mock.calls[0].arguments[0].tone, 'supportive');
    assert.equal((await start({ ...studio, topic: 'different' })).status, 409);
    assert.equal((await control('pause', undefined, other)).status, 404);
    t.mock.timers.tick(590000);
    const paused = await control('pause');
    assert.equal(paused.data.session.remainingMs, 10000);
    assert.equal((await send()).status, 409);
    assert.equal((await control('resume', initial.data.session.version)).status, 409);
    t.mock.timers.tick(20000);
    assert.equal((await get()).data.session.state, 'paused');
    const restored = await control('resume');
    assert.equal(restored.data.session.pauseBudgetMs, 280000);
    assert.equal((await send()).status, 200);
    assert.equal((await get()).data.session.turns[0].answer, 'Answer 1');
    t.mock.timers.tick(10001);
    assert.equal((await send(answer(2))).status, 409);
    assert.equal(db.row.interview.turns.length, 2);
  });

  for (const action of ['cancel', 'expire']) test('studio HR ' + action + ' releases the reservation once', async t => {
    const { start, control, get, send, finish } = fixture(t);
    const { db, quoteVersion } = await require('./credits.cases').funded(t, 'hr');
    assert.equal((await start({ ...studio, mode: 'hr', quoteVersion })).status, 200);
    assert.equal(db.Wallet[0].reserved, 20);
    await control('pause');
    if (action === 'expire') t.mock.timers.tick(300001);
    else await control('cancel');
    for (let i = 0; i < 2; i++) assert.equal((await get()).data.session.state, action === 'cancel' ? 'cancelled' : 'expired');
    assert.equal((await send()).status, 409);
    assert.equal((await finish()).status, 409);
    assert.equal(db.Wallet[0].available, 100);
    assert.equal(db.Wallet[0].reserved, 0);
    assert.equal(db.LedgerEntry.length, 3);
  });

  test('studio JD uses redacted stored evidence, ignores forged transcript and has no price', async t => {
    const { start, first, turn, send, finish, get } = fixture(t);
    const { db } = await require('./credits.cases').funded(t, 'technical');
    const body = { ...studio, mode: 'jd', jobDescription: 'Build APIs. Contact demo@example.invalid', durationMinutes: 30 };
    const initial = await start(body);
    assert.equal(initial.status, 200);
    assert.equal(first.mock.calls[0].arguments[0].jobDescription, 'Build APIs. Contact [email]');
    assert.doesNotMatch(JSON.stringify((await get()).data), /Build APIs|jobDescription|@example/);
    await send({ ...answer(1), jobDescription: 'forged', role: 'Other' });
    assert.equal(turn.mock.calls[0].arguments[0].jobDescription, 'Build APIs. Contact [email]');
    assert.equal((await finish()).data.session.state, 'completed');
    assert.equal(db.Wallet[0].available, 100);
    assert.equal(db.CreditReservation.length, 0);
  });

  test('catalogue overlays ten required and four legacy companies without seeding and keeps checklist writes private', async t => {
    const Company = require('../models/Company');
    t.mock.method(User.collection, 'findOne', async q => ({ _id: q._id }));
    t.mock.method(Company.collection, 'find', () => ({ toArray: async () => [] }));
    const list = (await request('companies')).data.companies;
    assert.equal(list.filter(c => c.roles[0].status === 'published').length, 14);
    assert.match(list.find(c => c.slug === 'meta').roles[0].guide.guidance, /outdated/);
    const entry = (await request('companies/paypal')).data.company;
    assert.match(entry.roles[0].guide.source, /^https:/);
    assert.equal(entry.roles[0].guideAudit, undefined);
    const goal = { slug: entry.slug, title: entry.roles[0].title, completed: ['DSA'], revision: 0 };
    t.mock.method(User.collection, 'updateOne', async (q, update) => {
      assert.equal(String(q._id), owner);
      assert.equal(update.$inc.goalRevision, 1);
      assert.equal(update.$set.companyGoals[0].title, goal.title);
      return { modifiedCount: 1 };
    });
    assert.equal((await request('goals', { ...goal, user: other })).data.revision, 1);
    assert.equal((await request('goals', { ...goal, completed: ['fake'] })).status, 400);
    assert.equal((await request('admin/companies/paypal', {}, owner, 'PATCH')).status, 403);
  });

  test('guide publication requires admin, source, revision and audit reason and hides withdrawn templates', async t => {
    const Company = require('../models/Company');
    let row;
    t.mock.method(User.collection, 'findOne', async q => ({ _id: q._id, role: String(q._id) === owner ? 'admin' : 'student' }));
    t.mock.method(Company.collection, 'find', () => ({ toArray: async () => row ? [row] : [] }));
    t.mock.method(Company.collection, 'insertOne', async doc => {
      row = new Company(doc).toObject();
      return { acknowledged: true, insertedId: doc._id };
    });
    const role = (await request('companies/paypal')).data.company.roles[0];
    const update = { ...role.guide, title: role.title, published: false, reviewed: '2025-01-01', revision: 0, reason: 'Review source' };
    const patch = body => request('admin/companies/paypal', body, owner, 'PATCH');
    assert.equal((await patch({ ...update, reason: '' })).status, 400);
    assert.equal((await patch({ ...update, source: 'javascript:bad' })).status, 400);
    assert.equal((await patch(update)).status, 200);
    assert.equal(String(row.guideAudit[0].actor), owner);
    assert.equal((await patch(update)).status, 409);
    const hidden = (await request('companies/paypal', undefined, other)).data.company.roles[0];
    assert.equal(hidden.status, 'unpublished');
    assert.equal(hidden.guide, undefined);
    t.mock.method(Company.collection, 'findOne', async () => row);
    await assert.rejects(require('../services/interviewConfig').snapshot({}, { company: 'PayPal', role: role.title,
      mode: 'company', topic: '', jd: '' }), /active role/);
  });

  test('company retrieval pins a reviewed exercise, difficulty and round without claiming hiring stages', async t => {
    const catalogue = require('../services/companyCatalogue');
    const knowledge = require('../services/companyKnowledge');
    const Company = require('../models/Company');
    t.mock.method(Company.collection, 'find', () => ({ toArray: async () => [] }));
    const companies = (await catalogue.all()).map(c => catalogue.present(c));
    const cases = { Google: /search index/, Amazon: /queue/, PayPal: /request ID/, JPMorgan: /transaction feeds/, TCS: /average score/ };
    for (const [name, scenario] of Object.entries(cases)) {
      const selection = companies.find(c => c.name === name).roles[0];
      const technical = knowledge.retrieve(selection, { difficulty: 'hard', topic: 'DSA' });
      assert.match(technical.exercise, scenario);
      assert.equal(technical.topic, 'DSA');
      assert.match(technical.challenge, /trade-off/);
      assert.match(technical.source, /^https:/);
      assert.equal(technical.status, name === 'TCS' ? 'historical' : 'reviewed');
      const behavioral = knowledge.retrieve(selection, { round: 'behavioral', difficulty: 'easy' });
      assert.notEqual(behavioral.exercise, technical.exercise);
      assert.equal(behavioral.topic, 'HR');
      assert.equal(knowledge.retrieve({ guide: { ...selection.guide, published: false } }, {}), undefined);
    }
    await assert.rejects(catalogue.installReferences({ databaseName: 'other' }), /Development database/);
  });

  test('company simulation receives only the selected published exercise from the catalogue', async t => {
    const { start, first } = fixture(t);
    t.mock.method(require('../models/Company').collection, 'findOne', async () => null);
    const result = await start({ ...studio, mode: 'company', company: 'PayPal', role: 'Software Engineer' });
    assert.equal(result.status, 200);
    assert.match(first.mock.calls[0].arguments[0].practiceTemplate.exercise, /checkout/);
  });

  test('studio company validates the catalogue role and settles once', async t => {
    const { start, first, send, finish } = fixture(t);
    const { db, quoteVersion } = await require('./credits.cases').funded(t, 'company');
    t.mock.method(require('../models/Company').collection, 'findOne', async q => q.name === 'Fixture' && q.isActive ?
      { roles: [{ title: config.role }], updatedAt: new Date() } : null);
    const body = { ...studio, mode: 'company', company: 'Fixture', quoteVersion, durationMinutes: 20 };
    assert.equal((await start({ ...body, role: 'Unknown' })).status, 400);
    assert.equal((await start(body)).status, 200);
    assert.equal(first.mock.calls[0].arguments[0].company, 'Fixture');
    await send();
    await finish();
    await finish();
    assert.equal(db.Wallet[0].available, 70);
    assert.equal(db.Wallet[0].reserved, 0);
  });

  test('studio resume pins one selected revision and fails closed after deletion without charging', async t => {
    const { start, first, turn, send, control } = fixture(t);
    const { db } = await require('./credits.cases').funded(t, 'resume');
    const Resume = require('../models/ResumeAsset');
    const resumeId = '0123456789abcdef01234569';
    User.collection.findOne.mock.mockImplementation(async q => ({ _id: q._id, selectedResume: resumeId, skills: ['React'] }));
    const fields = { text: 'Synthetic student with projects', skills: 'React', education: '', projects: 'First', experience: '' };
    let asset = { _id: resumeId, revision: 1, fields };
    t.mock.method(Resume.collection, 'findOne', async (q, options) => {
      if (asset?.interviewSnapshots) assert.equal(options.projection['interviewSnapshots.r1'], 1);
      assert.equal(String(q.user), owner);
      assert.equal(String(q._id), resumeId);
      return asset;
    });
    t.mock.method(Resume.collection, 'updateOne', async (q, op) => {
      asset.interviewSnapshots = { r1: op.$set['interviewSnapshots.r1'] };
      return { modifiedCount: 1 };
    });
    const body = { ...studio, mode: 'resume', resumeId, resumeRevision: 1 };
    assert.equal((await start({ ...body, resumeRevision: 2 })).status, 409);
    assert.equal((await start(body)).status, 200);
    assert.equal(first.mock.calls[0].arguments[0].resume.projects, 'First');
    fields.projects = 'Edited';
    asset.revision++;
    await send();
    assert.equal(turn.mock.calls[0].arguments[0].resume.projects, 'First');
    asset = null;
    assert.equal((await send(answer(2))).status, 502);
    t.mock.timers.tick(1001);
    await control('resume');
    t.mock.timers.tick(2001);
    assert.equal((await control('resume')).data.session.state, 'failed');
    assert.equal(turn.mock.callCount(), 1);
    assert.equal(db.CreditReservation.length, 0);
  });

  test('studio reclaims an interrupted job after its lease without another hold', async t => {
    const { start, db, control, get, first } = fixture(t);
    const funded = await require('./credits.cases').funded(t, 'technical');
    db.dropState = 'generating';
    const body = { ...studio, quoteVersion: funded.quoteVersion };
    assert.equal((await start(body)).status, 503);
    const pending = (await start(body)).data.session;
    assert.equal(pending.jobState, 'running');
    assert.equal((await control('resume')).status, 409);
    t.mock.timers.tick(40001);
    assert.equal((await control('resume')).data.session.state, 'active');
    assert.equal((await get()).data.session.jobId, pending.jobId);
    assert.equal(first.mock.callCount(), 1);
    assert.equal(funded.db.CreditReservation.length, 1);
  });

  test('studio slow opening returns a durable job, fences cancellation and never republishes', async t => {
    const { start, first, control, get } = fixture(t);
    const started = Promise.withResolvers();
    const work = Promise.withResolvers();
    first.mock.mockImplementationOnce(() => { started.resolve(); return work.promise; });
    const result = start(studio);
    await started.promise;
    t.mock.timers.tick(1501);
    const pending = await result;
    assert.equal(pending.status, 202);
    assert.equal((await get()).data.session.jobId, pending.data.jobId);
    assert.equal((await control('resume')).status, 409);
    await control('cancel');
    work.resolve('Too late?');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal((await get()).data.session.state, 'cancelled');
  });

  test('studio bounded retries release technical credits on permanent invalid questions', async t => {
    const { start, first, control } = fixture(t);
    const { db, quoteVersion } = await require('./credits.cases').funded(t, 'technical');
    first.mock.mockImplementation(async () => 'Invalid statement');
    assert.equal((await start({ ...studio, quoteVersion })).status, 502);
    assert.equal((await control('resume')).status, 409);
    t.mock.timers.tick(1001);
    assert.equal((await control('resume')).status, 502);
    t.mock.timers.tick(2001);
    assert.equal((await control('resume')).data.session.state, 'failed');
    assert.equal(db.Wallet[0].available, 100);
    assert.equal(db.Wallet[0].reserved, 0);
  });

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
    assert.equal(result.turns[0].score, undefined);
    assert.equal(result.turns[0].answer, 'Old answer');
    assert.equal(result.report, undefined);
    assert.equal((await send()).status, 409);
    assert.equal((await finish()).status, 409);
  });
};
