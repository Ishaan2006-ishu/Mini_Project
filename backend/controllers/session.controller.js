const { CreditError } = require('../services/credits');
const Role = require('../models/Role');
const InterviewConfig = require('../models/InterviewConfig');

const DEFAULT_ROLES = [
  { name: 'Frontend Developer', slug: 'frontend-developer', sortOrder: 1 },
  { name: 'Backend Developer', slug: 'backend-developer', sortOrder: 2 },
  { name: 'Full Stack Developer', slug: 'full-stack-developer', sortOrder: 3 },
  { name: 'DevOps Engineer', slug: 'devops-engineer', sortOrder: 4 },
  { name: 'Data Analyst', slug: 'data-analyst', sortOrder: 5 },
  { name: 'Data Scientist', slug: 'data-scientist', sortOrder: 6 },
  { name: 'Machine Learning Engineer', slug: 'machine-learning-engineer', sortOrder: 7 },
  { name: 'QA Engineer', slug: 'qa-engineer', sortOrder: 8 },
  { name: 'Product Manager', slug: 'product-manager', sortOrder: 9 },
  { name: 'UI/UX Designer', slug: 'ui-ux-designer', sortOrder: 10 },
];


const bootstrapRolesIfEmpty = async () => {
	const count = await Role.estimatedDocumentCount();
	if (count > 0) return;
	await Role.insertMany(DEFAULT_ROLES);
};

const DEFAULT_INTERVIEW_CONFIG = {
  key: 'default',
  difficulties: [
    { value: 'easy', label: 'Easy', description: 'Beginner level', sortOrder: 1 },
    { value: 'medium', label: 'Medium', description: 'Intermediate level', sortOrder: 2 },
    { value: 'hard', label: 'Hard', description: 'Advanced level', sortOrder: 3 },
  ],
  questionCounts: [20, 25, 30],
  defaultDifficulty: 'medium',
  defaultQuestionCount: 25,
};

const bootstrapInterviewConfigIfMissing = async () => {
  const existing = await InterviewConfig.findOne({ key: 'default' });
  if (existing) return;
  await InterviewConfig.create(DEFAULT_INTERVIEW_CONFIG);
};

// GET /api/sessions/roles
exports.getRoles = async (req, res, next) => {
	try {
		await bootstrapRolesIfEmpty();

		const roles = await Role.find({ isActive: true })
			.sort({ sortOrder: 1, name: 1 })
			.select('name -_id');

		res.status(200).json({
			success: true,
			roles: roles.map((role) => role.name),
		});
	} catch (err) {
		next(err);
	}
};

// GET /api/sessions/config
exports.getSessionConfig = async (req, res, next) => {
  try {
    await bootstrapInterviewConfigIfMissing();

    const config = await InterviewConfig.findOne({ key: 'default' })
      .select('difficulties questionCounts defaultDifficulty defaultQuestionCount -_id');

    const difficulties = (config?.difficulties || [])
      .filter((item) => item.isActive !== false)
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      .map((item) => ({
        value: item.value,
        label: item.label,
        description: item.description,
      }));

    const questionCounts = [...(config?.questionCounts || [])]
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value > 0)
      .sort((a, b) => a - b);

    res.status(200).json({
      success: true,
      config: {
        difficulties,
        questionCounts,
        defaultDifficulty: config?.defaultDifficulty || 'medium',
        defaultQuestionCount: Number(config?.defaultQuestionCount) || 25,
      },
    });
  } catch (err) {
    next(err);
  }
};

const mcq = require('../services/mcq.service');

// Never serialize a raw session, database validation detail or AI response.
const endpoint = (handler, status = 200) => async (req, res) => {
  try {
    const data = await handler(req);
    res.set('Cache-Control', 'private, no-store');
    res.status(status).json({ success: true, ...data });
  } catch (error) {
    if (error instanceof CreditError || error instanceof mcq.AttemptError) {
      return res.status(error.status).json({ success: false, message: error.message,
        ...(error instanceof mcq.AttemptError && error.status === 502 && { generationFailed: true }) });
    }
    res.status(503).json({ success: false, message: 'Session unavailable. Please retry.' });
  }
};

exports.startSession = endpoint(async req => ({
  session: await mcq.start(req.user.id, req.body),
}), 201);

exports.getHistory = endpoint(req => mcq.history(req.user.id, req.query));

exports.getSession = endpoint(async req => ({
  session: await mcq.readOrSubmit(req.user.id, req.params.id),
}));

exports.saveAnswers = endpoint(req => mcq.save(req.user.id, req.params.id, req.body));

exports.submitSession = endpoint(async req => ({
  result: await mcq.readOrSubmit(req.user.id, req.params.id, req.body, true),
}));
