const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[\w.-]+@[\w.-]+\.\w{2,}$/, 'Please enter a valid email'],
    },
    password: {
      type: String,
      required() { return !this.googleSub; },
      select: false,
    },
    tokenVersion: { type: Number, default: 0 },
    role: { type: String, enum: ['student', 'admin'], default: 'student' },
    googleSub: String,
    // Only registration sets this marker. Legacy accounts have no implicit grant.
    welcomeEligible: { type: Boolean, immutable: true },
    selectedResume: mongoose.Schema.Types.ObjectId,
    refreshHash: { type: String, select: false },
    refreshFamily: { type: String, select: false },
    refreshExpires: { type: Date, select: false },
    college: String, education: String, graduationYear: Number,
    skills: { type: [String], default: [] },
    companyGoals: [{ _id: false, slug: String, title: String, completed: [String] }],
    goalRevision: Number,
    targetRole: String, targetCompany: String, targetDate: String, preparationGoals: String,
    onboarded: { type: Boolean, default: false },
    deletionRequestedAt: Date,
    isPremium: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

// ❌ REMOVED pre-save hook — password is hashed manually in controller
// ✅ No double hashing

module.exports = mongoose.model('User', UserSchema);
