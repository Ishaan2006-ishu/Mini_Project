const mongoose = require('mongoose');

const CompanyRoleSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Role title is required'],
      trim: true,
    },
    level: {
      type: String,
      enum: ['Entry', 'Mid', 'Senior'],
      required: [true, 'Role level is required'],
    },
    questions: {
      type: Number,
      required: [true, 'Question count is required'],
      min: 1,
      max: 50,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const CompanySchema = new mongoose.Schema(
  {
    guideRevision: Number,
    guides: [{ _id: false, title: String, published: Boolean, source: String, reviewed: String,
      knowledge: { type: new mongoose.Schema({
        source: String, reviewed: String, status: { type: String, enum: ['reviewed', 'historical'] },
        profile: String, stages: String, technical: String, behavioral: String,
      }, { _id: false }), default: undefined },
      guidance: String, preparation: String, template: String, topics: [String] }],
    guideAudit: [{ _id: false, actor: mongoose.Schema.Types.ObjectId, reason: String,
      title: String, published: Boolean, revision: Number, at: Date }],
    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      unique: true,
    },
    slug: {
      type: String,
      required: [true, 'Company slug is required'],
      trim: true,
      unique: true,
      lowercase: true,
      match: [/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers and hyphens'],
    },
    logo: {
      type: String,
      required: [true, 'Company logo is required'],
      trim: true,
    },
    color: {
      type: String,
      required: [true, 'Company card color is required'],
      trim: true,
    },
    border: {
      type: String,
      required: [true, 'Company border class is required'],
      trim: true,
    },
    roles: {
      type: [CompanyRoleSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Company', CompanySchema);
