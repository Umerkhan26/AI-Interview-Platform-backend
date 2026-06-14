const Company = require('../models/Company');
const Job = require('../models/Job');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');

const getMyCompany = asyncHandler(async (req, res) => {
  const company = await Company.findOne({ recruiter: req.user._id });
  sendResponse(res, 200, true, 'Company fetched', { company });
});

const upsertCompany = asyncHandler(async (req, res) => {
  const { name, tagline, about, website, location, size, industry, isPublic } = req.body;
  if (!name) return sendError(res, 400, 'Company name is required');

  const company = await Company.findOneAndUpdate(
    { recruiter: req.user._id },
    { name, tagline, about, website, location, size, industry, isPublic },
    { upsert: true, new: true, runValidators: true }
  );

  sendResponse(res, 200, true, 'Company saved', { company });
});

const getPublicCompany = asyncHandler(async (req, res) => {
  const company = await Company.findOne({ recruiter: req.params.recruiterId, isPublic: true });
  if (!company) return sendError(res, 404, 'Company not found');

  const jobs = await Job.find({ recruiter: company.recruiter, status: 'active' })
    .select('title role location skills experienceLevel createdAt')
    .sort({ createdAt: -1 })
    .limit(20);

  sendResponse(res, 200, true, 'Company profile fetched', { company, jobs });
});

module.exports = { getMyCompany, upsertCompany, getPublicCompany };
