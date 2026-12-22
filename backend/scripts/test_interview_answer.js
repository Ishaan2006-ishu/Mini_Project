if (!process.argv.includes('--allow-provider-call')) {
  console.error('Skipped external interview check. Use npm test for offline regression.');
  process.exit(0);
}
require('dotenv').config({ quiet: true });
const { evaluateInterviewAnswer } = require('../services/interviewAI.service');

(async () => {
  try {
    await evaluateInterviewAnswer({
      role: 'Frontend Developer',
      level: 'Junior',
      turns: [{ seq: 1, question: 'What is your experience with React?',
        answer: 'I have built React apps using hooks and context.' }],
      totalQuestions: 8,
      isLast: false,
    });
    console.log('Interview request succeeded.');
  } catch {
    console.error('Interview request failed.');
    process.exit(1);
  }
})();
