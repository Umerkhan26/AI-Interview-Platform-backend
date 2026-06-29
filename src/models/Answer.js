const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema(
  {
    interview: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true },
    question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    answerType: {
      type: String,
      enum: ['text', 'audio', 'video', 'voice', 'conversation'],
      default: 'text',
    },
    textAnswer: { type: String, default: '' },
    transcription: { type: String, default: '' },
    mediaUrl: { type: String, default: '' },
    mediaPublicId: { type: String, default: '' },
    duration: { type: Number, default: 0 },
    evaluation: {
      score: { type: Number, default: 0 },
      technicalAccuracy: { type: Number, default: 0 },
      communicationSkills: { type: Number, default: 0 },
      problemSolving: { type: Number, default: 0 },
      confidenceLevel: { type: Number, default: 0 },
      completeness: { type: Number, default: 0 },
      strengths: [String],
      weaknesses: [String],
      suggestions: [String],
      feedback: { type: String, default: '' },
      evaluatedAt: Date,
    },
    isEvaluated: { type: Boolean, default: false },
    conversation: {
      turns: [
        {
          role: { type: String, enum: ['assistant', 'user'] },
          content: String,
          type: { type: String, default: '' },
        },
      ],
      status: { type: String, enum: ['follow_up', 'wrap_up', ''], default: '' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Answer', answerSchema);
