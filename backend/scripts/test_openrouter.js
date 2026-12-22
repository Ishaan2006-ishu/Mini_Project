// Small script to test OpenRouter/OpenAI API key and endpoint
if (!process.argv.includes('--allow-provider-call')) {
  console.error('Skipped external AI check. Use npm test for offline regression.');
  process.exit(0);
}
require('dotenv').config({ quiet: true });
const { OpenAI } = require('openai');

async function test() {
  const apiKey = process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
  const baseURL = process.env.OPENROUTER_API_URL;
  const model = process.env.OPENROUTER_MODEL || 'gpt-4o-mini';

  if (!apiKey) {
    console.error('No API key found in OPENROUTER_API_KEY or OPENAI_API_KEY');
    process.exit(2);
  }

  try {
    const client = new OpenAI({ apiKey, baseURL, maxRetries: 0, timeout: 25000 });
    await client.chat.completions.create({
      model,
      messages: [{ role: 'user', content: 'Hello' }],
      max_tokens: 5,
    });

    console.log('Request succeeded.');
    process.exit(0);
  } catch {
    console.error('Request failed.');
    process.exit(1);
  }
}

test();
