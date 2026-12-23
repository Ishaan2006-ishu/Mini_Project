const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema(
  {
    // No default: legacy records must never acquire verification evidence on read.
    snapshotVersion: { type: Number, immutable: true, required: true, enum: [1, 2] },
    offerVersion: { type: String, immutable: true },
    benefits: { type: Object, immutable: true },
    reviewRequired: Boolean,
    reconciledBy: String,
    reconciledAt: Date,
    receipt: { type: String, immutable: true, required: true },
    user: {
      immutable: true,
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    planId: {
      immutable: true,
      type: String,
      required: true,
      trim: true,
    },
    planName: {
      immutable: true,
      type: String,
      required: true,
      trim: true,
    },
    planPrice: {
      immutable: true,
      type: String,
      required: true,
      trim: true,
    },
    planPeriod: {
      immutable: true,
      type: String,
      required: true,
      trim: true,
    },
    razorpayOrderId: {
      immutable: true,
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
    },
    razorpaySignature: {
      select: false,
      type: String,
      trim: true,
    },
    amount: {
      immutable: true,
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger,
    },
    currency: {
      immutable: true,
      type: String,
      required: true,
      enum: ['INR', 'USD', 'EUR'],
    },
    status: {
      type: String,
      enum: ['pending', 'success', 'failed', 'cancelled', 'expired', 'refunded'],
      default: 'pending',
      index: true,
    },
    errorMessage: {
      select: false,
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Transaction', TransactionSchema);
