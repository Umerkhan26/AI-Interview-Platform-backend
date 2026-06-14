const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    recruiter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true },
    tagline: { type: String, default: '' },
    about: { type: String, default: '' },
    website: { type: String, default: '' },
    logo: { type: String, default: '' },
    location: { type: String, default: '' },
    size: { type: String, enum: ['1-10', '11-50', '51-200', '201-500', '500+'], default: '11-50' },
    industry: { type: String, default: '' },
    isPublic: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Company', companySchema);
