const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    role: {
      type: String,
      enum: [
        'React Developer',
        'Node.js Developer',
        'Full Stack Developer',
        'Frontend Developer',
        'Backend Developer',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'cancelled'],
      default: 'pending',
    },
    currentQuestionIndex: { type: Number, default: 0 },
    totalQuestions: { type: Number, default: 0 },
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
