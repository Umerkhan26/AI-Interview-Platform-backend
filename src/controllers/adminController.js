const User = require('../models/User');
const Job = require('../models/Job');
const Application = require('../models/Application');
const Interview = require('../models/Interview');
const Company = require('../models/Company');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');
const mongoose = require('mongoose');

const escapeCsv = (val) => {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(0, 0, 0, 0);
  return d;
};

const fillDailySeries = (aggregated, days = 14) => {
  const map = Object.fromEntries(aggregated.map((r) => [r._id, r.count]));
  const result = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    result.push({ date: key, label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), count: map[key] || 0 });
  }
  return result;
};

const getAdminJobs = asyncHandler(async (req, res) => {
  const { status, search, recruiterId } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12 });

  const query = {};
  if (status) query.status = status;
  if (recruiterId) query.recruiter = recruiterId;
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { role: { $regex: search, $options: 'i' } },
      { location: { $regex: search, $options: 'i' } },
    ];
  }

  const [jobs, total] = await Promise.all([
    Job.find(query)
      .populate('recruiter', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Job.countDocuments(query),
  ]);

  const jobIds = jobs.map((j) => j._id);
  const applicationCounts = jobIds.length
    ? await Application.aggregate([
        { $match: { job: { $in: jobIds } } },
        { $group: { _id: '$job', count: { $sum: 1 } } },
      ])
    : [];
  const appCountMap = Object.fromEntries(applicationCounts.map((a) => [a._id.toString(), a.count]));

  const list = jobs.map((j) => ({
    _id: j._id,
    title: j.title,
    role: j.role,
    location: j.location,
    status: j.status,
    type: j.type,
    createdAt: j.createdAt,
    recruiter: j.recruiter,
    applicantCount: appCountMap[j._id.toString()] ?? j.applicants?.length ?? 0,
  }));

  const [totalJobs, activeJobs, closedJobs, draftJobs, suspendedJobs, allApps] = await Promise.all([
    Job.countDocuments(),
    Job.countDocuments({ status: 'active' }),
    Job.countDocuments({ status: 'closed' }),
    Job.countDocuments({ status: 'draft' }),
    Job.countDocuments({ status: 'suspended' }),
    Application.countDocuments(),
  ]);

  sendResponse(res, 200, true, 'Jobs fetched', {
    jobs: list,
    summary: { total: totalJobs, active: activeJobs, closed: closedJobs, draft: draftJobs, suspended: suspendedJobs, totalApplications: allApps },
    pagination: paginationMeta(page, limit, total),
  });
});

const getAdminPeople = asyncHandler(async (req, res) => {
  const { role, search, status } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12 });

  const query = {};
  if (role && role !== 'all') query.role = role;
  else query.role = { $in: ['candidate', 'recruiter'] };
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }
  if (status === 'active') query.isActive = true;
  if (status === 'suspended') query.isActive = false;

  const [users, total] = await Promise.all([
    User.find(query).select('-password').sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(query),
  ]);

  const recruiterIds = users.filter((u) => u.role === 'recruiter').map((u) => u._id);
  const candidateIds = users.filter((u) => u.role === 'candidate').map((u) => u._id);

  const [companies, jobCounts, applicationCounts, interviewCounts] = await Promise.all([
    recruiterIds.length
      ? Company.find({ recruiter: { $in: recruiterIds } }).select('name recruiter')
      : [],
    recruiterIds.length
      ? Job.aggregate([
          { $match: { recruiter: { $in: recruiterIds } } },
          { $group: { _id: '$recruiter', count: { $sum: 1 } } },
        ])
      : [],
    candidateIds.length
      ? Application.aggregate([
          { $match: { candidate: { $in: candidateIds } } },
          { $group: { _id: '$candidate', count: { $sum: 1 } } },
        ])
      : [],
    candidateIds.length
      ? Interview.aggregate([
          { $match: { candidate: { $in: candidateIds } } },
          { $group: { _id: '$candidate', count: { $sum: 1 } } },
        ])
      : [],
  ]);

  const companyMap = Object.fromEntries(companies.map((c) => [c.recruiter.toString(), c.name]));
  const jobCountMap = Object.fromEntries(jobCounts.map((j) => [j._id.toString(), j.count]));
  const appCountMap = Object.fromEntries(applicationCounts.map((a) => [a._id.toString(), a.count]));
  const interviewCountMap = Object.fromEntries(interviewCounts.map((i) => [i._id.toString(), i.count]));

  const people = users.map((u) => {
    const base = {
      _id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      plan: u.plan,
      isActive: u.isActive,
      isEmailVerified: u.isEmailVerified,
      createdAt: u.createdAt,
      avatar: u.avatar,
    };
    if (u.role === 'recruiter') {
      return { ...base, companyName: companyMap[u._id.toString()] || '', jobCount: jobCountMap[u._id.toString()] || 0 };
    }
    return {
      ...base,
      applicationCount: appCountMap[u._id.toString()] || 0,
      interviewCount: interviewCountMap[u._id.toString()] || 0,
    };
  });

  sendResponse(res, 200, true, 'People fetched', {
    people,
    summary: {
      candidates: await User.countDocuments({ role: 'candidate' }),
      recruiters: await User.countDocuments({ role: 'recruiter' }),
      active: await User.countDocuments({ role: { $in: ['candidate', 'recruiter'] }, isActive: true }),
      suspended: await User.countDocuments({ role: { $in: ['candidate', 'recruiter'] }, isActive: false }),
    },
    pagination: paginationMeta(page, limit, total),
  });
});

const exportAdminPeopleCsv = asyncHandler(async (req, res) => {
  const { role, search, status } = req.query;
  const query = {};
  if (role && role !== 'all') query.role = role;
  else query.role = { $in: ['candidate', 'recruiter'] };
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }
  if (status === 'active') query.isActive = true;
  if (status === 'suspended') query.isActive = false;

  const users = await User.find(query).select('-password').sort({ createdAt: -1 }).limit(5000);

  const headers = ['Name', 'Email', 'Role', 'Plan', 'Status', 'Verified', 'Joined'];
  const rows = users.map((u) => [
    escapeCsv(u.name),
    escapeCsv(u.email),
    escapeCsv(u.role),
    escapeCsv(u.plan || 'free'),
    escapeCsv(u.isActive ? 'active' : 'suspended'),
    escapeCsv(u.isEmailVerified ? 'yes' : 'no'),
    escapeCsv(u.createdAt?.toISOString()),
  ].join(','));

  const csv = [headers.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="platform-people.csv"');
  res.send(csv);
});

const getAdminAnalytics = asyncHandler(async (req, res) => {
  const since14 = daysAgo(14);
  const since56 = daysAgo(56);

  const [
    signupsDaily,
    interviewsDaily,
    applicationsDaily,
    signupsWeekly,
    statusCounts,
    jobStatusCounts,
  ] = await Promise.all([
    User.aggregate([
      { $match: { createdAt: { $gte: since14 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Interview.aggregate([
      { $match: { createdAt: { $gte: since14 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Application.aggregate([
      { $match: { createdAt: { $gte: since14 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    User.aggregate([
      { $match: { createdAt: { $gte: since56 } } },
      {
        $group: {
          _id: {
            year: { $isoWeekYear: '$createdAt' },
            week: { $isoWeek: '$createdAt' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.week': 1 } },
    ]),
    Application.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Job.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const signupsPerWeek = signupsWeekly.slice(-8).map((w) => ({
    week: `W${w._id.week}`,
    label: `${w._id.year} · Week ${w._id.week}`,
    count: w.count,
  }));

  sendResponse(res, 200, true, 'Admin analytics fetched', {
    signupsPerDay: fillDailySeries(signupsDaily, 14),
    interviewsPerDay: fillDailySeries(interviewsDaily, 14),
    applicationsPerDay: fillDailySeries(applicationsDaily, 14),
    signupsPerWeek,
    applicationStatus: statusCounts.map((s) => ({ status: s._id || 'unknown', count: s.count })),
    jobStatus: jobStatusCounts.map((s) => ({ status: s._id || 'unknown', count: s.count })),
  });
});

const getAdminSystemHealth = asyncHandler(async (req, res) => {
  const { verifySmtp } = require('../services/emailService');
  const mongoOk = mongoose.connection.readyState === 1;
  let smtpOk = false;
  try {
    smtpOk = await verifySmtp();
  } catch {
    smtpOk = false;
  }

  sendResponse(res, 200, true, 'System health fetched', {
    api: true,
    mongodb: mongoOk,
    smtp: smtpOk,
    gemini: !!process.env.GEMINI_API_KEY,
    checkedAt: new Date().toISOString(),
  });
});

const EmailLog = require('../models/EmailLog');
const { logAudit } = require('../utils/auditLog');
const { collectUserExportData, collectRecruiterExportData } = require('../utils/userDataExport');

const moderateAdminJob = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const allowed = ['active', 'suspended', 'closed', 'draft'];
  if (!allowed.includes(status)) {
    return sendError(res, 400, `Status must be one of: ${allowed.join(', ')}`);
  }

  const job = await Job.findByIdAndUpdate(req.params.id, { status }, { new: true })
    .populate('recruiter', 'name email');
  if (!job) return sendError(res, 404, 'Job not found');

  await logAudit(req.user._id, 'job.moderate', {
    targetType: 'Job',
    targetId: job._id,
    details: { status, title: job.title },
  });

  sendResponse(res, 200, true, 'Job updated', { job });
});

const deleteAdminJob = asyncHandler(async (req, res) => {
  const job = await Job.findByIdAndDelete(req.params.id);
  if (!job) return sendError(res, 404, 'Job not found');

  await Application.deleteMany({ job: job._id });
  await logAudit(req.user._id, 'job.delete', {
    targetType: 'Job',
    targetId: job._id,
    details: { title: job.title },
  });

  sendResponse(res, 200, true, 'Job deleted');
});

const getEmailLogs = asyncHandler(async (req, res) => {
  const { status, type, search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 30 });

  const query = {};
  if (status) query.status = status;
  if (type) query.type = { $regex: type, $options: 'i' };
  if (search) {
    query.$or = [
      { to: { $regex: search, $options: 'i' } },
      { subject: { $regex: search, $options: 'i' } },
    ];
  }

  const [logs, total] = await Promise.all([
    EmailLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    EmailLog.countDocuments(query),
  ]);

  sendResponse(res, 200, true, 'Email logs fetched', {
    logs,
    pagination: paginationMeta(page, limit, total),
  });
});

const exportUserData = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId).select('-password');
  if (!user) return sendError(res, 404, 'User not found');

  const data = user.role === 'recruiter'
    ? await collectRecruiterExportData(user._id)
    : await collectUserExportData(user._id);

  await logAudit(req.user._id, 'user.data_export', {
    targetType: 'User',
    targetId: user._id,
    details: { email: user.email },
  });

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="user-${user._id}-export.json"`);
  res.send(JSON.stringify(data, null, 2));
});

module.exports = {
  getAdminJobs,
  getAdminPeople,
  exportAdminPeopleCsv,
  getAdminAnalytics,
  getAdminSystemHealth,
  moderateAdminJob,
  deleteAdminJob,
  getEmailLogs,
  exportUserData,
};
