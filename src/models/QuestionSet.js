const mongoose = require('mongoose');

const questionSetSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    questions: [{
      text: { type: String, required: true },
      type: { type: String, enum: ['technical', 'behavioral', 'situational', 'coding'], default: 'technical' },
      difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
      timeLimit: { type: Number, default: 120 },
      category: { type: String, default: '' },
    }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('QuestionSet', questionSetSchema);
