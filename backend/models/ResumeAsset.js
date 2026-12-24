const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, immutable: true, required: true },
  name: { type: String, required: true },
  format: { type: String, enum: ['pdf', 'docx'], required: true },
  hash: { type: String, immutable: true, select: false },
  blob: { type: Buffer, select: false },
  retained: Boolean,
  revision: { type: Number, default: 1 },
  fields: { text: String, skills: String, projects: String, education: String, experience: String },
  interviewSnapshots: { type: Object, select: false },
  analysis: Object,
  operation: { type: Object, select: false },
  processed: { type: [String], select: false },
}, { autoIndex: false, autoCreate: false, timestamps: true, strict: 'throw' });

module.exports = mongoose.model('ResumeAsset', schema);
