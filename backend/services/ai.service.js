// backend/services/ai.service.js
// Uses the standard `openai` npm package pointed at OpenRouter's API URL.
// This avoids ALL constructor errors from @openrouter/sdk.

const OpenAI = require('openai');   // ← standard openai package, NOT @openrouter/sdk

const COMPANY_TOPICS = {
  google:    'data structures, algorithms, system design, OOPs, scalability',
  amazon:    'leadership principles, system design, DSA, distributed systems',
  microsoft: 'data structures, algorithms, OOPs, Azure cloud, system design',
  meta:      'algorithms, graph problems, system design, product sense',
  apple:     'OOPs, Swift/iOS, algorithms, hardware-software integration',
  netflix:   'distributed systems, streaming architecture, system design, DSA',
  flipkart:  'DSA, system design, Java/Python, e-commerce architecture',
  infosys:   'programming basics, DBMS, networking, OOPs, aptitude',
  tcs:       'programming basics, aptitude, DBMS, OOPs, logical reasoning',
};

const buildPrompt = (role, difficulty, count, company = null) => {
  const companyLine = company
    ? `This is specifically for a ${company} interview. Focus on topics: ${
        COMPANY_TOPICS[company.toLowerCase()] ||
        'algorithms, data structures, system design, OOPs'
      }.`
    : 'This is a general technical interview practice set.';

  return `
You are an expert technical interviewer.
${companyLine}

Generate ${count} unique multiple-choice questions for role: "${role}" at difficulty: "${difficulty}".

Return ONLY valid JSON in this exact shape — no markdown, no code fences:
{
  "questions": [
    {
      "questionText": "...",
      "options": ["A. ...", "B. ...", "C. ...", "D. ..."],
      "correctAnswer": "A",
      "explanation": "Short explanation."
    }
  ]
}

Rules:
- Exactly ${count} questions.
- 4 options per question labelled A, B, C, D.
- correctAnswer must be exactly one of: A, B, C, D.
- Do not mark answers or include explanations in questionText or options.
- No markdown. ONLY raw JSON.
`.trim();
};

const parseJsonResponse = (text) => {
  let trimmed = String(text).trim();
  if (!trimmed) throw new Error('AI response is empty.');

  // Remove common wrappers from LLM responses.
  trimmed = trimmed
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try { return JSON.parse(trimmed); } catch {}

  const oS = trimmed.indexOf('{'), oE = trimmed.lastIndexOf('}');
  const aS = trimmed.indexOf('['), aE = trimmed.lastIndexOf(']');
  const candidates = [];
  if (oS !== -1 && oE > oS) candidates.push(trimmed.slice(oS, oE + 1));
  if (aS !== -1 && aE > aS) candidates.push(trimmed.slice(aS, aE + 1));
  for (const s of candidates) { try { return JSON.parse(s); } catch {} }

  throw new Error('AI response has no parseable JSON.');
};

const toQuestionObjects = (parsed) => {
  if (Array.isArray(parsed?.questions)) return parsed.questions;
  if (Array.isArray(parsed))            return parsed;
  return [];
};

const requestQuestionsBatch = async ({ client, role, difficulty, count, company }) => {
  const modelName = process.env.OPENROUTER_MODEL || 'gpt-4o-mini';

  const completion = await client.chat.completions.create({
    model: modelName,
    messages: [{ role: 'user', content: buildPrompt(role, difficulty, count, company) }],
    max_tokens: Number(process.env.OPENROUTER_MAX_COMPLETION_TOKENS) || 1800,
    temperature: 0.5,
  });

  const rawText = completion?.choices?.[0]?.message?.content || '';
  const parsed = parseJsonResponse(rawText);
  const rawQs = toQuestionObjects(parsed);
  if (rawQs.length !== count) throw new Error('Unexpected question count.');
  return rawQs;
};

const generateMcqQuestions = async (role, difficulty, count = 5, company = null) => {
  const safeCount = Math.max(1, Math.min(Number(count) || 5, 30));
  const batchSize = Math.max(1, Math.min(Number(process.env.OPENROUTER_BATCH_SIZE) || 5, 10));

  const client = new OpenAI({
    apiKey: process.env.OPENROUTER_API_KEY,
    baseURL: process.env.OPENROUTER_API_URL,
    defaultHeaders: {
      'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
      'X-Title': process.env.OPENROUTER_SITE_NAME || 'MockMate Pro',
    },
  });

  const allQuestions = [];
  while (allQuestions.length < safeCount) {
    const remaining = safeCount - allQuestions.length;
    const currentBatchSize = Math.min(batchSize, remaining);

    let batchQuestions = [];
    let lastErr = null;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        batchQuestions = await requestQuestionsBatch({
          client,
          role,
          difficulty,
          count: currentBatchSize,
          company,
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!batchQuestions.length) {
      const error = new Error(`AI provider error while generating MCQs: ${lastErr?.message || 'Unknown error'}`);
      error.statusCode = 502;
      throw error;
    }

    allQuestions.push(...batchQuestions.slice(0, currentBatchSize));
  }

  return allQuestions;
};

module.exports = { generateMcqQuestions };
