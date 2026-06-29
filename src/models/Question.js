const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema(
  {
    interview: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true },
    text: { type: String, required: true },
    type: {
      type: String,
      enum: ['technical', 'behavioral', 'scenario', 'problem_solving'],
      required: true,
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    order: { type: Number, required: true },
    timeLimit: { type: Number, default: 120 },
    category: { type: String, default: '' },
    hints: [String],
    source: { type: String, enum: ['gemini', 'custom'], default: 'gemini' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Question', questionSchema);
