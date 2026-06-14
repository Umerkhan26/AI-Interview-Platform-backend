const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['applied', 'interviewed', 'shortlisted', 'rejected'],
      default: 'applied',
    },
    matchScore: { type: Number, default: 0 },
    recruiterNotes: { type: String, default: '' },
    interviewInviteSent: { type: Boolean, default: false },
    manualScore: { type: Number, min: 0, max: 100 },
    scorecardNotes: { type: String, default: '' },
    stage: {
      type: String,
      enum: ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'],
      default: 'applied',
    },
  },
  { timestamps: true }
);

applicationSchema.index({ job: 1, candidate: 1 }, { unique: true });
applicationSchema.index({ recruiter: 1, status: 1 });

module.exports = mongoose.model('Application', applicationSchema);
