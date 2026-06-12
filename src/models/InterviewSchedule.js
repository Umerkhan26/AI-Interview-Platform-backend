const mongoose = require('mongoose');

const interviewScheduleSchema = new mongoose.Schema(
  {
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    interview: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview' },
    scheduledAt: { type: Date, required: true },
    durationMinutes: { type: Number, default: 60 },
    timezone: { type: String, default: 'UTC' },
    notes: { type: String, default: '' },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled', 'missed'],
      default: 'scheduled',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('InterviewSchedule', interviewScheduleSchema);
