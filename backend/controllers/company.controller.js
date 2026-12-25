const Company = require('../models/Company');
const User = require('../models/User');
const catalogue = require('../services/companyCatalogue');
const { topics } = require('../services/practiceBank');

class Invalid extends Error {}
function requireInput(ok) {
  if (!ok) throw new Invalid('Check the role, source, review date and required fields.');
}
const valid = (s, max) => typeof s === 'string' && s.trim() && s.length <= max;
const versionFilter = (key, n) => n ? { [key]: n } : { [key]: { $in: [0, null] } };

const endpoint = action => async (req, res) => {
  try {
    const result = await action(req);
    if (!result) return res.status(409).json({ message: 'Catalogue or goals changed. Reload and retry.' });
    res.json({ success: true, ...result });
  } catch (e) {
    if (e instanceof Invalid) return res.status(400).json({ message: e.message });
    if (e.code === 11000) return res.status(409).json({ message: 'Company changed. Reload and retry.' });
    res.status(503).json({ message: 'Catalogue unavailable. Please retry.' });
  }
};

exports.getCompanies = endpoint(async req => {
  const admin = req.user.role === 'admin';
  const companies = (await catalogue.all()).map(c => catalogue.present(c, admin));
  if (req.params.slug) {
    const company = companies.find(c => c.slug === req.params.slug);
    if (!company) throw new Invalid('Company unavailable.');
    return { company };
  }
  return { companies, goals: req.user.companyGoals || [], revision: req.user.goalRevision || 0,
    ...(admin && { topics: Object.keys(topics) }) };
});

exports.goal = endpoint(async req => {
  const { slug, title, completed, revision, remove } = req.body || {};
  const company = (await catalogue.all()).find(c => c.slug === slug);
  const role = company && catalogue.present(company).roles.find(r => r.title === title);
  const tasks = ['review', 'mock', ...(role?.guide?.topics || [])];
  requireInput(role && revision === (req.user.goalRevision || 0) && Array.isArray(completed) &&
    new Set(completed).size === completed.length && completed.every(t => tasks.includes(t)));
  const goals = (req.user.companyGoals || []).filter(g => g.slug !== slug || g.title !== title);
  if (!remove) goals.push({ slug, title, completed });
  const saved = await User.updateOne({ _id: req.user.id, ...versionFilter('goalRevision', revision) },
    { $set: { companyGoals: goals }, $inc: { goalRevision: 1 } }, { runValidators: true });
  return saved.modifiedCount && { goals, revision: revision + 1 };
});

exports.publish = endpoint(async req => {
  const company = (await catalogue.all()).find(c => c.slug === req.params.slug);
  const { title, source, guidance, reviewed, preparation, template, topics: selected,
    published, revision, reason } = req.body || {};
  requireInput(company && company.roles.some(r => r.title === title && r.isActive !== false) &&
    valid(reason, 300) && typeof published === 'boolean' && valid(source, 500) &&
    URL.canParse(source) && new URL(source).protocol === 'https:' && !new URL(source).username &&
    !new URL(source).password && valid(reviewed, 10) && /^\d{4}-\d{2}-\d{2}$/.test(reviewed) &&
    Date.parse(reviewed) <= Date.now() && new Date(reviewed).toISOString().startsWith(reviewed) &&
    [guidance, preparation, template].every(s => valid(s, 1000)) && Array.isArray(selected) &&
    selected.length && selected.every(topic => typeof topic === 'string' && Object.hasOwn(topics, topic)) &&
    new Set(selected).size === selected.length);
  if (revision !== (company.guideRevision || 0)) return null;
  const guides = (company.guides || []).filter(g => g.title !== title);
  const knowledge = req.body.knowledge ?? company.guides?.find(g => g.title === title)?.knowledge;
  if (knowledge) {
    requireInput(['reviewed', 'historical'].includes(knowledge.status) &&
      valid(knowledge.source, 500) && URL.canParse(knowledge.source) &&
      new URL(knowledge.source).protocol === 'https:' && !new URL(knowledge.source).username &&
      !new URL(knowledge.source).password && valid(knowledge.reviewed, 10) &&
      /^\d{4}-\d{2}-\d{2}$/.test(knowledge.reviewed) && Date.parse(knowledge.reviewed) <= Date.now() &&
      new Date(knowledge.reviewed).toISOString().startsWith(knowledge.reviewed) &&
      ['profile', 'stages', 'technical', 'behavioral'].every(key => valid(knowledge[key], 500)));
  }
  guides.push({ title, published, knowledge, source, reviewed, guidance, preparation, template, topics: selected });
  const audit = { actor: req.user.id, title, reason, published, revision: revision + 1, at: new Date() };
  if (!company._id) {
    await Company.create({ ...company, guides, guideAudit: [audit], guideRevision: 1 });
  } else {
    const result = await Company.updateOne({ _id: company._id, isActive: true,
      ...versionFilter('guideRevision', revision) },
    { $set: { guides }, $inc: { guideRevision: 1 }, $push: { guideAudit: audit } }, { runValidators: true });
    if (!result.modifiedCount) return null;
  }
  return { revision: revision + 1 };
});
