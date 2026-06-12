const User = require('../models/User');
const Interview = require('../models/Interview');
const Job = require('../models/Job');
const Report = require('../models/Report');
const Resume = require('../models/Resume');
const Application = require('../models/Application');
const InterviewSchedule = require('../models/InterviewSchedule');
const { sendResponse } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');

const getCandidateDashboard = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [interviews, recentInterviews, reports, activeResume] = await Promise.all([
    Interview.find({ candidate: userId }),
    Interview.find({ candidate: userId }).sort({ createdAt: -1 }).limit(5),
    Report.find({ candidate: userId }).sort({ createdAt: -1 }).limit(5),
    Resume.findOne({ user: userId, isActive: true }),
  ]);

  const completed = interviews.filter((i) => i.status === 'completed');
  const avgScore = completed.length
    ? completed.reduce((sum, i) => sum + i.overallScore, 0) / completed.length
    : 0;

  const inProgress = interviews.filter((i) => i.status === 'in_progress').length;

  const [applications, upcomingSchedules] = await Promise.all([
    Application.find({ candidate: userId })
      .sort({ updatedAt: -1 })
      .limit(5)
      .populate({ path: 'job', select: 'title role location status' }),
    InterviewSchedule.find({
      candidate: userId,
      status: 'scheduled',
      scheduledAt: { $gte: new Date() },
    })
      .sort({ scheduledAt: 1 })
      .limit(3)
      .populate('job', 'title role'),
  ]);

  sendResponse(res, 200, true, 'Dashboard data fetched', {
    totalInterviews: interviews.length,
    completedInterviews: completed.length,
    inProgressInterviews: inProgress,
    averageScore: Math.round(avgScore),
    recentInterviews,
    recentReports: reports,
    recentApplications: applications.map((a) => ({
      _id: a._id,
      status: a.status,
      matchScore: a.matchScore,
      appliedAt: a.createdAt,
      job: a.job,
    })),
    upcomingSchedules,
    resume: {
      hasActiveResume: !!activeResume,
      isAnalyzed: !!activeResume?.analysis?.analyzedAt,
      skillsCount: activeResume?.analysis?.skills?.length || 0,
    },
    performanceOverview: completed.slice(0, 10).map((i) => ({
      date: i.completedAt,
      score: i.overallScore,
      role: i.role,
    })),
  });
});

const getRecruiterDashboard = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiter: req.user._id }).sort({ createdAt: -1 });
  const jobIds = jobs.map((j) => j._id);
  const applicantIds = [...new Set(jobs.flatMap((j) => j.applicants.map(String)))];

  const [activeInterviews, pipelineStats, recentApplications, upcomingSchedules, completedCount] = await Promise.all([
    applicantIds.length
      ? Interview.countDocuments({ candidate: { $in: applicantIds }, status: 'in_progress' })
      : 0,
    jobIds.length
      ? Application.aggregate([
          { $match: { job: { $in: jobIds } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ])
      : [],
    jobIds.length
      ? Application.find({ job: { $in: jobIds } })
          .sort({ updatedAt: -1 })
          .limit(5)
          .populate('candidate', 'name email avatar')
          .populate('job', 'title role')
      : [],
    InterviewSchedule.find({
      recruiter: req.user._id,
      status: 'scheduled',
      scheduledAt: { $gte: new Date() },
    })
      .sort({ scheduledAt: 1 })
      .limit(3)
      .populate('candidate', 'name')
      .populate('job', 'title'),
    applicantIds.length
      ? Interview.countDocuments({ candidate: { $in: applicantIds }, status: 'completed' })
      : 0,
  ]);

  const totalApplicants = jobs.reduce((sum, j) => sum + j.applicants.length, 0);
  const pipeline = Object.fromEntries(
    ['applied', 'interviewed', 'shortlisted', 'rejected'].map((s) => [s, 0])
  );
  pipelineStats.forEach((p) => {
    pipeline[p._id] = p.count;
  });

  sendResponse(res, 200, true, 'Recruiter dashboard fetched', {
    totalJobs: jobs.length,
    totalCandidates: applicantIds.length,
    totalApplicants,
    activeInterviews,
    completedInterviews: completedCount,
    pipeline,
    recentJobs: jobs.slice(0, 5),
    recentApplications: recentApplications.map((a) => ({
      _id: a._id,
      status: a.status,
      matchScore: a.matchScore,
      stage: a.stage,
      candidate: a.candidate,
      job: a.job,
      updatedAt: a.updatedAt,
    })),
    upcomingSchedules,
  });
});

const getAdminDashboard = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    totalCandidates,
    totalRecruiters,
    totalAdmins,
    totalInterviews,
    activeUsers,
    completedInterviews,
    totalJobs,
    recentUsers,
    recentInterviews,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'candidate' }),
    User.countDocuments({ role: 'recruiter' }),
    User.countDocuments({ role: 'admin' }),
    Interview.countDocuments(),
    User.countDocuments({ isActive: true }),
    Interview.countDocuments({ status: 'completed' }),
    Job.countDocuments(),
    User.find().select('name email role createdAt plan').sort({ createdAt: -1 }).limit(8),
    Interview.find()
      .populate('candidate', 'name email')
      .populate('job', 'title')
      .sort({ createdAt: -1 })
      .limit(6),
  ]);

  sendResponse(res, 200, true, 'Admin dashboard fetched', {
    totalUsers,
    totalCandidates,
    totalRecruiters,
    totalInterviews,
    activeUsers,
    completedInterviews,
    totalJobs,
    recentUsers,
    recentInterviews,
    roleBreakdown: {
      candidate: totalCandidates,
      recruiter: totalRecruiters,
      admin: totalAdmins,
    },
  });
});

const getRecruiterAnalytics = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiter: req.user._id });
  const applicantIds = [...new Set(jobs.flatMap((j) => j.applicants.map(String)))];

  const interviews = await Interview.find({
    candidate: { $in: applicantIds },
    status: 'completed',
  }).populate('candidate', 'name email');

  const completionRate = applicantIds.length
    ? (interviews.length / applicantIds.length) * 100
    : 0;

  const scoreDistribution = {
    excellent: interviews.filter((i) => i.overallScore >= 80).length,
    good: interviews.filter((i) => i.overallScore >= 60 && i.overallScore < 80).length,
    average: interviews.filter((i) => i.overallScore >= 40 && i.overallScore < 60).length,
    poor: interviews.filter((i) => i.overallScore < 40).length,
  };

  const reports = await Report.find({ candidate: { $in: applicantIds } });
  const skillMap = {};
  reports.forEach((r) => {
    r.skillBreakdown?.forEach((s) => {
      skillMap[s.skill] = (skillMap[s.skill] || 0) + 1;
    });
  });

  sendResponse(res, 200, true, 'Analytics fetched', {
    candidateScores: interviews.map((i) => ({
      interviewId: i._id,
      candidateId: i.candidate?._id || i.candidate,
      candidateName: i.candidate?.name || 'Candidate',
      candidateEmail: i.candidate?.email || '',
      score: i.overallScore,
      role: i.role,
      date: i.completedAt,
    })),
    completionRate: Math.round(completionRate),
    scoreDistribution,
    skillDistribution: Object.entries(skillMap).map(([skill, count]) => ({ skill, count })),
    hiringFunnel: {
      applicants: applicantIds.length,
      interviewed: interviews.length,
      highPerformers: interviews.filter((i) => i.overallScore >= 70).length,
    },
  });
});

module.exports = {
  getCandidateDashboard,
  getRecruiterDashboard,
  getAdminDashboard,
  getRecruiterAnalytics,
};
