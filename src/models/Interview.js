const mongoose = require('mongoose');
const { INTERVIEW_ROLES } = require('../config/roles');

const interviewSchema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    role: {
      type: String,
      enum: INTERVIEW_ROLES,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'cancelled'],
      default: 'pending',
    },
    currentQuestionIndex: { type: Number, default: 0 },
    totalQuestions: { type: Number, default: 0 },
    questionGeneration: {
      status: {
        type: String,
        enum: ['ready', 'generating', 'failed'],
        default: 'ready',
      },
      expectedCount: { type: Number, default: 0 },
      pendingCount: { type: Number, default: 0 },
      error: { type: String, default: '' },
    },
    startedAt: Date,
    completedAt: Date,
    duration: { type: Number, default: 0 },
    overallScore: { type: Number, default: 0 },
    resume: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume' },
    proctoring: {
      enabled: { type: Boolean, default: true },
      flags: [{
        type: { type: String },
        timestamp: { type: Date, default: Date.now },
        detail: String,
      }],
      integrityScore: { type: Number, default: 100 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Interview', interviewSchema);
