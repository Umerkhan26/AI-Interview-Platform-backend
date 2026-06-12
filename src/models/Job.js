const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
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
    skills: [{ type: String }],
    experienceLevel: {
      type: String,
      enum: ['entry', 'mid', 'senior', 'lead'],
      default: 'mid',
    },
    location: { type: String, default: 'Remote' },
    salary: { type: String, default: '' },
    status: { type: String, enum: ['active', 'closed', 'draft'], default: 'active' },
    applicants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Job', jobSchema);
