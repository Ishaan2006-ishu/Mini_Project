const defaults = [
  {
    name: 'Google',
    slug: 'google',
    logo: '🔵',
    color: 'from-blue-50 to-indigo-50',
    border: 'border-blue-100',
    sortOrder: 1,
    roles: [
      { title: 'Software Engineer (SDE-1)', level: 'Entry', questions: 8, sortOrder: 1 },
      { title: 'Software Engineer (SDE-2)', level: 'Mid', questions: 10, sortOrder: 2 },
      { title: 'Senior Software Engineer', level: 'Senior', questions: 10, sortOrder: 3 },
      { title: 'Product Manager', level: 'Mid', questions: 8, sortOrder: 4 },
    ],
  },
  {
    name: 'Amazon',
    slug: 'amazon',
    logo: '🟠',
    color: 'from-orange-50 to-amber-50',
    border: 'border-orange-100',
    sortOrder: 2,
    roles: [
      { title: 'SDE-1', level: 'Entry', questions: 8, sortOrder: 1 },
      { title: 'SDE-2', level: 'Mid', questions: 10, sortOrder: 2 },
      { title: 'SDE-3', level: 'Senior', questions: 10, sortOrder: 3 },
      { title: 'Data Engineer', level: 'Mid', questions: 8, sortOrder: 4 },
    ],
  },
  {
    name: 'Microsoft',
    slug: 'microsoft',
    logo: '🟦',
    color: 'from-sky-50 to-blue-50',
    border: 'border-sky-100',
    sortOrder: 3,
    roles: [
      { title: 'Software Engineer', level: 'Entry', questions: 8, sortOrder: 1 },
      { title: 'Senior SDE', level: 'Senior', questions: 10, sortOrder: 2 },
      { title: 'Cloud Architect', level: 'Senior', questions: 10, sortOrder: 3 },
    ],
  },
  {
    name: 'Meta',
    slug: 'meta',
    logo: '🔷',
    color: 'from-indigo-50 to-purple-50',
    border: 'border-indigo-100',
    sortOrder: 4,
    roles: [
      { title: 'Software Engineer E3', level: 'Entry', questions: 8, sortOrder: 1 },
      { title: 'Software Engineer E4', level: 'Mid', questions: 10, sortOrder: 2 },
      { title: 'Staff Engineer', level: 'Senior', questions: 10, sortOrder: 3 },
    ],
  },
  {
    name: 'Apple',
    slug: 'apple',
    logo: '⬛',
    color: 'from-gray-50 to-slate-50',
    border: 'border-gray-200',
    sortOrder: 5,
    roles: [
      { title: 'iOS Developer', level: 'Mid', questions: 8, sortOrder: 1 },
      { title: 'macOS Engineer', level: 'Senior', questions: 10, sortOrder: 2 },
      { title: 'ML Engineer', level: 'Mid', questions: 8, sortOrder: 3 },
    ],
  },
  {
    name: 'Netflix',
    slug: 'netflix',
    logo: '🔴',
    color: 'from-red-50 to-rose-50',
    border: 'border-red-100',
    sortOrder: 6,
    roles: [
      { title: 'Senior Software Engineer', level: 'Senior', questions: 10, sortOrder: 1 },
      { title: 'Backend Engineer', level: 'Mid', questions: 8, sortOrder: 2 },
      { title: 'Data Scientist', level: 'Mid', questions: 8, sortOrder: 3 },
    ],
  },
  {
    name: 'Flipkart',
    slug: 'flipkart',
    logo: '🟡',
    color: 'from-yellow-50 to-amber-50',
    border: 'border-yellow-100',
    sortOrder: 7,
    roles: [
      { title: 'SDE-1', level: 'Entry', questions: 8, sortOrder: 1 },
      { title: 'SDE-2', level: 'Mid', questions: 10, sortOrder: 2 },
      { title: 'Product Manager', level: 'Mid', questions: 8, sortOrder: 3 },
    ],
  },
  {
    name: 'Infosys',
    slug: 'infosys',
    logo: '🟢',
    color: 'from-emerald-50 to-teal-50',
    border: 'border-emerald-100',
    sortOrder: 8,
    roles: [
      { title: 'Systems Engineer', level: 'Entry', questions: 6, sortOrder: 1 },
      { title: 'Senior Systems Engineer', level: 'Mid', questions: 8, sortOrder: 2 },
      { title: 'Technology Analyst', level: 'Mid', questions: 8, sortOrder: 3 },
    ],
  },
  {
    name: 'TCS',
    slug: 'tcs',
    logo: '🔵',
    color: 'from-blue-50 to-cyan-50',
    border: 'border-blue-100',
    sortOrder: 9,
    roles: [
      { title: 'Assistant System Engineer', level: 'Entry', questions: 6, sortOrder: 1 },
      { title: 'IT Analyst', level: 'Mid', questions: 8, sortOrder: 2 },
      { title: 'Technical Lead', level: 'Senior', questions: 10, sortOrder: 3 },
    ],
  },
];


const Company = require('../models/Company');

// Editorial preparation exercises are separate from source-backed recruitment notes.
const profiles = {
  meta: ['https://engineering.fb.com/2012/07/20/uncategorized/get-that-job-at-facebook/',
    'Historical engineering article from 2012. Treat the process as outdated. Current rounds are unverified. Request current instructions from the recruiter.',
    'Discuss how to rank a feed while handling duplicate posts.'],
  apple: ['https://www.apple.com/careers/us/interview_tips.html',
    'Apple recommends preparing relevant examples and checking the setup for virtual interviews. Confirm any role-specific exercises in advance.',
    'Describe how to make a photo library usable when offline.'],
  netflix: ['https://jobs.netflix.com/',
    'Netflix directs candidates who need interview adjustments to their recruiting partner. Round details are unverified.',
    'Investigate why a video stops playing during a network change.'],
  flipkart: ['https://www.flipkartcareers.com/',
    'Use the jobs and teams listings to check your target opening. Role-specific assessment stages are unverified.',
    'Explain a way to avoid overselling the last item during a sale.'],
  google: ['https://www.google.com/about/careers/applications/how-we-hire/',
    'Google links hiring and interview preparation resources. Confirm the format with your recruiter. A role-specific sequence is unverified.',
    'Sketch a search feature and explain how you would test relevance.'],
  microsoft: ['https://careers.microsoft.com/v2/global/en/hiring-tips/technical-interviewing',
    'Microsoft describes technical problem solving and role skills. Explain your approach and how you adapt to a changed requirement.',
    'Design document sharing and explain how to handle simultaneous edits.'],
  amazon: ['https://amazon.jobs/content/en/how-we-hire/sde-ii-interview-prep',
    'The SDE II guide describes an online assessment and interview loop. Other roles and levels may differ. Confirm your invitation.',
    'Walk through order tracking when an update arrives twice.'],
  jpmorgan: ['https://careers.jpmorgan.com/global/en/how-we-hire',
    'The hiring guide encourages matching interests and experience to the opportunity. Confirm role-specific assessment details separately.',
    'Explain how to reconcile two transaction feeds with missing entries.'],
  paypal: ['https://careers.pypl.com/blog/blog-details/2026/Tips--Tricks-What-Our-Recruiters-Wish-Every-Candidate-Knew/default.aspx',
    'Recruiters recommend concrete examples of impact and thoughtful team questions. Round sequence is unverified.',
    'Plan a checkout retry after an ambiguous payment response.'],
  accenture: ['https://www.accenture.com/us-en/careers/explore-careers/area-of-interest/journey-to-accenture',
    'The US recruiting FAQ describes possible online activities for some roles. Check the local job posting for applicable assessments.',
    'Translate a client request into measurable acceptance criteria.'],
  tcs: ['https://www.tcs.com/careers/india/tcs-all-india-nqt-hiring',
    'The India NQT notice for 2024 through 2026 batches links interview shortlisting to test performance. Check your drive for current eligibility and stages.',
    'Explain a batch-processing defect and verify the fix on a small input.'],
  infosys: ['https://www.infosys.com/careers/graduates.html',
    'This source covers graduate opportunities. Specific recruitment rounds are unverified. Check your campus notice and invitation.',
    'Explain how you would migrate a small application without losing data.'],
  wipro: ['https://careers.wipro.com/content/Early-Careers/',
    'Early careers includes different programmes. Verify the programme and assessment instructions before preparing. Round order is unverified.',
    'Diagnose a slow support portal and describe the first measurements you need.'],
  cognizant: ['https://careers.cognizant.com/global-en/',
    'The careers site includes student and graduate opportunities. The exact round structure is unverified. Check your local vacancy.',
    'Explain how to test an appointment booking workflow under load.'],
};

for (const name of ['JPMorgan', 'PayPal', 'Accenture', 'Wipro', 'Cognizant']) {
  defaults.push({ name, slug: name.toLowerCase(), logo: name[0], sortOrder: defaults.length + 1,
    color: 'from-indigo-50 to-white', border: 'border-indigo-100',
    roles: [{ title: 'Software Engineer', level: 'Entry', questions: 5 },
      { title: 'Data Analyst', level: 'Entry', questions: 5 }] });
}

function starter(company, role) {
  const profile = Object.hasOwn(profiles, company.slug) && profiles[company.slug];
  if (!profile || !defaults.some(c => c.slug === company.slug && c.name === company.name)) return;
  const [source, guidance, exercise] = profile;
  const [topics, focus] = /Data|Analyst/.test(role.title)
    ? [['DBMS', 'Python', 'Quantitative aptitude'], 'Check a sample dataset for duplicates and explain your choice of metric.']
    : /Product/.test(role.title)
      ? [['Logical reasoning', 'HR', 'English'], 'Define one user problem, a success metric and a trade-off.']
      : role.level === 'Senior' || /Architect|Lead/.test(role.title)
        ? [['System design', 'CN', 'APIs'], 'Draw service boundaries, identify a failure mode and justify a scaling choice.']
        : role.level === 'Mid'
          ? [['System design', 'OOP', 'DBMS'], 'Model the core entities and defend a design trade-off using a concrete example.']
          : [['DSA', 'OOP', 'HR'], 'Trace a small example, discuss edge cases and explain your own contribution to a project.'];
  const suggestions = {
    paypal: 'APIs', jpmorgan: 'DBMS', accenture: 'English', tcs: 'Quantitative aptitude',
    cognizant: 'APIs', infosys: 'DBMS', wipro: 'CN', netflix: 'CN', amazon: 'System design',
    flipkart: 'DBMS', microsoft: 'Git', google: 'Logical reasoning', apple: 'System design', meta: 'DSA',
  };
  const practiceTopics = [...new Set([...topics, suggestions[company.slug]])];
  return { source, guidance, knowledge: require('./companyKnowledge').reference(company.slug), topics: practiceTopics, reviewed: '2026-12-24', published: true,
    preparation: focus, template: exercise + ' ' + focus };
}

function present(company, admin = false) {
  const { name, slug, logo, color, border, guideRevision = 0, updatedAt } = company;
  const roles = company.roles.filter(r => r.isActive !== false).sort((a, b) => a.sortOrder - b.sortOrder)
    .map(role => {
      const guide = company.guides?.find(g => g.title === role.title) || starter(company, role);
      const status = !guide ? 'unverified' : guide.published ? 'published' : 'unpublished';
      return { title: role.title, level: role.level, questions: role.questions, status,
        guide: admin || guide?.published ? guide : undefined };
    });
  return { id: slug, slug, name, logo, color, border, revision: guideRevision, roles, updatedAt };
}

async function all() {
  const rows = await Company.find({}).select('-guideAudit').lean();
  const missing = defaults.filter(c => !rows.some(r => r.slug === c.slug || r.name === c.name));
  return [...rows, ...missing].filter(c => c.isActive !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

async function byName(name) {
  const row = await Company.findOne({ name, isActive: { $ne: false } }).select('-guideAudit').lean();
  if (row) return present(row);
  const fallback = defaults.find(c => c.name === name);
  if (!fallback || await Company.exists({ $or: [{ name }, { slug: fallback.slug }] })) return null;
  return present(fallback);
}

// Only the guarded development bootstrap creates missing starter documents.
// Existing records (including withdrawals) remain under editorial control.
async function installReferences(db) {
  const local = require('../config/local');
  if (!local.manualFeatures() || db.databaseName !== local.database) throw Error('Development database required');
  const collection = db.collection('companies');
  const additions = defaults.filter(c => require('./companyKnowledge').reference(c.slug));
  await collection.bulkWrite(additions.map(company => ({
    updateOne: {
      filter: { $or: [{ name: company.name }, { slug: company.slug }] },
      update: { $setOnInsert: { ...company, isActive: true, guideRevision: 0,
        guides: company.roles.map(role => ({ title: role.title, ...starter(company, role) })) } },
      upsert: true,
    },
  })));
}
module.exports = { all, present, byName, installReferences };
