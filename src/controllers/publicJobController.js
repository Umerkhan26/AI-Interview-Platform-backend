const Job = require('../models/Job');
const Company = require('../models/Company');
const User = require('../models/User');
const { sendResponse } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const getPublicJobs = asyncHandler(async (req, res) => {
  const { search, location, role } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12 });

  const query = { status: 'active' };
  if (location) query.location = { $regex: location, $options: 'i' };
  if (role) query.role = { $regex: role, $options: 'i' };
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  const [jobs, total] = await Promise.all([
    Job.find(query)
      .select('title description role skills experienceLevel location salary createdAt recruiter')
      .populate('recruiter', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Job.countDocuments(query),
  ]);

  const recruiterIds = jobs.map((j) => j.recruiter?._id || j.recruiter);
  const companies = await Company.find({ recruiter: { $in: recruiterIds }, isPublic: true });
  const companyMap = Object.fromEntries(companies.map((c) => [c.recruiter.toString(), c]));

  const list = jobs.map((j) => {
    const obj = j.toObject();
    const rid = j.recruiter?._id?.toString() || j.recruiter?.toString();
    obj.company = companyMap[rid] ? { name: companyMap[rid].name, logo: companyMap[rid].logo } : null;
    return obj;
  });

  sendResponse(res, 200, true, 'Public jobs fetched', {
    jobs: list,
    pagination: paginationMeta(page, limit, total),
  });
});

const getPublicJob = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, status: 'active' })
    .populate('recruiter', 'name email');

  if (!job) return sendResponse(res, 404, false, 'Job not found');

  const company = await Company.findOne({ recruiter: job.recruiter._id, isPublic: true });

  sendResponse(res, 200, true, 'Job fetched', {
    job,
    company,
    applicantCount: job.applicants?.length || 0,
  });
});

module.exports = { getPublicJobs, getPublicJob };
