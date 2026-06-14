const Job = require('../models/Job');
const Application = require('../models/Application');
const User = require('../models/User');
const Interview = require('../models/Interview');
const Profile = require('../models/Profile');
const { sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');

const escapeCsv = (val) => {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

const exportApplicantsCsv = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const applications = await Application.find({ job: job._id });
  const users = await User.find({ _id: { $in: applications.map((a) => a.candidate) } }).select('name email');
  const userMap = Object.fromEntries(users.map((u) => [u._id.toString(), u]));

  const headers = ['Name', 'Email', 'Status', 'Stage', 'Match Score', 'Manual Score', 'Applied At'];
  const rows = applications.map((a) => {
    const u = userMap[a.candidate.toString()];
    return [
      escapeCsv(u?.name),
      escapeCsv(u?.email),
      escapeCsv(a.status),
      escapeCsv(a.stage),
      escapeCsv(a.matchScore),
      escapeCsv(a.manualScore),
      escapeCsv(a.createdAt?.toISOString()),
    ].join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="applicants-${job._id}.csv"`);
  res.send(csv);
});

const exportInterviewsCsv = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiter: req.user._id }).select('applicants');
  const applicantIds = [...new Set(jobs.flatMap((j) => j.applicants.map(String)))];

  const interviews = await Interview.find({
    candidate: { $in: applicantIds },
    status: 'completed',
  }).populate('candidate', 'name email').populate('job', 'title');

  const headers = ['Candidate', 'Email', 'Role', 'Job', 'Score', 'Integrity', 'Completed At'];
  const rows = interviews.map((i) => [
    escapeCsv(i.candidate?.name),
    escapeCsv(i.candidate?.email),
    escapeCsv(i.role),
    escapeCsv(i.job?.title),
    escapeCsv(i.overallScore),
    escapeCsv(i.proctoring?.integrityScore),
    escapeCsv(i.completedAt?.toISOString()),
  ].join(','));

  const csv = [headers.join(','), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="interview-results.csv"');
  res.send(csv);
});

module.exports = { exportApplicantsCsv, exportInterviewsCsv };
