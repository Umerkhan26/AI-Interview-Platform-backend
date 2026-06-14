const mongoose = require('mongoose');

const jobTemplateSchema = new mongoose.Schema(
  {
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    role: { type: String, required: true },
    skills: [{ type: String }],
    experienceLevel: { type: String, enum: ['entry', 'mid', 'senior', 'lead'], default: 'mid' },
    location: { type: String, default: 'Remote' },
    salary: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('JobTemplate', jobTemplateSchema);
