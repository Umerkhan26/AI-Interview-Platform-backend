const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema(
  {
    interview: { type: mongoose.Schema.Types.ObjectId, ref: 'Interview', required: true },
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, min: 1, max: 5 },
    comment: { type: String, default: '' },
    type: { type: String, enum: ['recruiter', 'candidate', 'system'], default: 'system' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Feedback', feedbackSchema);
