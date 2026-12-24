const { check } = require('./files');
const limits = { text: 30000, skills: 2000, projects: 5000, education: 5000, experience: 5000 };
const headings = {
  skills: /^(technical |core |key )?skills|^technologies/i,
  projects: /^(academic |personal |selected |key |technical )?projects?/i,
  education: /^(education|academic background|qualifications)/i,
  experience: /^(professional |work |relevant |industry |professional work |internship )?experience|^employment history|^internships?/i,
};

function extract(text) {
  const result = { text, skills: '', projects: '', education: '', experience: '' };
  let section;
  for (const line of text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
    if (/^(summary|profile|interests|certifications|languages|awards|references|objective|achievements)\s*:?$/i.test(line)) {
      section = null;
      continue;
    }
    const [heading] = line.split(/:|\s+[–—-]\s+/);
    const key = Object.keys(headings).find(field => {
      const match = heading.trim().match(headings[field]);
      return match && match[0].length === heading.trim().length;
    });
    if (key) section = key;
    const value = key ? line.slice(heading.length).replace(/^\s*[:–—-]\s*/, '') : line;
    if (section && value && result[section].length < limits[section]) {
      result[section] = (result[section] + '\n' + value).trim().slice(0, limits[section]);
    }
  }
  if (!result.skills) {
    const known = text.match(/\b(?:JavaScript|TypeScript|Java|Python|React|Node\.?js|SQL|MongoDB|Docker|Kubernetes|AWS|Git|HTML|CSS|Go|Rust|Express|Angular|Vue|PostgreSQL)\b/gi);
    result.skills = [...new Set(known)].join(', ').slice(0, limits.skills);
  }
  return result;
}

function validate(fields) {
  check(fields && Object.keys(fields).length === Object.keys(limits).length, 400, 'Provide all resume fields.');
  return Object.fromEntries(Object.entries(limits).map(([key, max]) => {
    const value = fields[key];
    check(typeof value === 'string' && value.length <= max && !value.includes('\0'), 400, 'Invalid ' + key + ' field.');
    return [key, value.trim()];
  }));
}

const readable = fields => (fields.text.match(/[\p{L}\p{N}]/gu) || []).length >= 20;
function review(fields) {
  return { readable: readable(fields),
    missing: Object.keys(headings).filter(key => !fields[key]) };
}
const redact = value => value.replace(/\S+@\S+/g, '[email]').replace(/\+?\d[\d ().-]{7,}\d/g, '[phone]');
function evidence(fields) {
  return Object.fromEntries(Object.entries(validate(fields)).map(([key, value]) =>
    [key, redact(value).slice(0, key === 'text' ? 12000 : 2000)]));
}
function report(result, compare) {
  const valid = ok => check(ok, 502, 'Analysis incomplete. Please try again.');
  function line(value) {
    valid(typeof value === 'string' && value.trim() && value.length <= 900);
    return value.trim();
  }
  function list(value, min = 1) {
    valid(Array.isArray(value) && value.length >= min && value.length <= 5);
    return value.map(line);
  }
  valid(result && typeof result === 'object');
  const data = { strengths: list(result.strengths), weaknesses: list(result.weaknesses),
    improvements: list(result.improvements) };
  if (compare) {
    valid(Number.isInteger(result.compatibility) && result.compatibility >= 0 && result.compatibility <= 100);
    Object.assign(data, { compatibility: result.compatibility, gaps: list(result.gaps, 0), rationale: line(result.rationale) });
  }
  return data;
}
module.exports = { extract, validate, review, evidence, report, redact, readable };
