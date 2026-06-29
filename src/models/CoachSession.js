const mongoose = require('mongoose');

const coachMessageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'assistant', 'system'], required: true },
    content: { type: String, required: true },
    questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question' },
  },
  { timestamps: true }
);

const coachSessionSchema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    interview: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true, unique: true },
    messages: [coachMessageSchema],
  },
  { timestamps: true }
);

coachSessionSchema.index({ candidate: 1, interview: 1 });

module.exports = mongoose.model('CoachSession', coachSessionSchema);
