const mongoose = require('mongoose');

const QuestionSchema = new mongoose.Schema({
  bookmarked: Boolean,
  questionId: { type: String },
  question: { type: String },
  questionText: { type: String, required: true },
  options: [{ type: String }],
  correctAnswer: { type: String },
  userAnswer: { type: String },
  isCorrect: { type: Boolean },
  explanation: { type: String },
  feedback: { type: String },
  score: Number
});

// Embedded interview data keeps each turn transition in one document.
const TurnSchema = new mongoose.Schema({
  seq: { type: Number, required: true, min: 1, max: 10 },
  question: { type: String, required: true, maxlength: 2000 },
  answer: { type: String, maxlength: 4000 },
  skipped: Boolean,
  answerMode: { type: String, enum: ['voice', 'text'] },
  requestKey: String,
  answeredAt: Date,
  quickFeedback: String,
}, { _id: false });

const score = { type: Number, min: 0, max: 10 };
const ReportSchema = new mongoose.Schema({
  rubricVersion: String, mode: String,
  skills: { type: [{ _id: false, label: String, score, reasoning: String, seq: Number }], default: undefined },
  partial: Boolean, reason: String, overallScore: score, technicalScore: score,
  communicationScore: score, confidenceScore: score, summary: String,
  strengths: [String], weaknesses: [String], improvements: [String],
  questionScores: [{ _id: false, seq: Number, score, evidence: String, feedback: String, suggestedAnswer: String }],
}, { _id: false });

const InterviewSchema = new mongoose.Schema({
  state: { type: String, enum: ['created', 'generating', 'active', 'evaluating', 'ready', 'finalizing', 'completed', 'failed', 'paused', 'expired', 'cancelled'] },
  level: String, startKey: String, version: Number, attempts: Number,
  pausedAt: Date, pauseUntil: Date, pauseBudgetMs: Number, remainingMs: Number, endsAt: Date,
  nextRunAt: Date, jobId: String, jobState: String,
  leaseUntil: Date, turns: [TurnSchema], report: ReportSchema,
}, { _id: false });

const SessionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  role: {
    type: String,
    required: true
  },
  company:{
    type: String, default: null 
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard'],
    default: 'medium'
  },
  count: {
    type: Number,
    default: 5
  },
  durationMinutes: {
    type: Number
  },
  type: {
    type: String,
    enum: ['interview', 'practice'],
    default: 'interview'
  },
  // No defaults for legacy attempts: neither timing nor mode can be inferred.
  kind: { type: String, enum: ['mcq', 'voice'], immutable: true },
  deadlineAt: { type: Date, immutable: true },
  mockId: { type: String, immutable: true },
  creditReservationId: { type: String, immutable: true },
  interviewContext: { type: Object, immutable: true },
  startFingerprint: { type: String, immutable: true },
  interview: InterviewSchema,
  topic: { type: String, immutable: true },
  source: { type: String, immutable: true, enum: ['curated', 'ai', 'retry'] },
  untimed: { type: Boolean, immutable: true },
  retryOf: { type: String, immutable: true },
  answerRevision: { type: Number, min: 0 },
  finalizedBy: { type: String, enum: ['submit', 'deadline'] },
  overallScore: Number,
  retries: { type: [{
    _id: false, seq: Number, requestKey: String, answer: { type: String, maxlength: 4000 }, createdAt: Date,
  }], default: undefined },
  questions: [QuestionSchema],
  completedAt: {
    type: Date
  }
}, { timestamps: true });

module.exports = mongoose.model('Session', SessionSchema);
