const mongoose = require('mongoose');

const offerSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    salary: { type: String, default: '' },
    startDate: { type: Date },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'withdrawn'],
      default: 'pending',
    },
    respondedAt: { type: Date },
  },
  { timestamps: true }
);

offerSchema.index({ job: 1, candidate: 1 }, { unique: true });

module.exports = mongoose.model('Offer', offerSchema);
