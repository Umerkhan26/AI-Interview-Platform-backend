const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    interview: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true, unique: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    technicalScore: { type: Number, default: 0 },
    communicationScore: { type: Number, default: 0 },
    problemSolvingScore: { type: Number, default: 0 },
    overallScore: { type: Number, default: 0 },
    skillGapAnalysis: [
      {
        skill: String,
        currentLevel: { type: Number, default: 0 },
        requiredLevel: { type: Number, default: 0 },
        gap: { type: Number, default: 0 },
      },
    ],
    recommendations: [String],
    strengths: [String],
    weaknesses: [String],
    learningRoadmap: {
      plan: [String],
      technologies: [String],
      timeline: String,
      resources: [
        {
          title: String,
          url: String,
          type: { type: String, enum: ['course', 'article', 'video', 'book'] },
        },
      ],
    },
    performanceTrend: [
      {
        date: Date,
        score: Number,
      },
    ],
    generationStatus: {
      type: String,
      enum: ['ready', 'pending', 'failed'],
      default: 'ready',
    },
    generationError: { type: String, default: '' },
    skillBreakdown: [
      {
        skill: String,
        score: Number,
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Report', reportSchema);
