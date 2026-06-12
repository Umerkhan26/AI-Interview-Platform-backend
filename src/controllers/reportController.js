const Report = require('../models/Report');
const Interview = require('../models/Interview');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { canAccessReport } = require('../utils/accessControl');
const { getRecommendedSkills } = require('../services/geminiService');
const Profile = require('../models/Profile');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const getReport = asyncHandler(async (req, res) => {
  const report = await Report.findOne({ interview: req.params.interviewId })
    .populate({
      path: 'interview',
      populate: { path: 'candidate', select: 'name email avatar' },
    });

  if (!report) return sendError(res, 404, 'Report not found');

  const allowed = await canAccessReport(req.user, report);
  if (!allowed) return sendError(res, 403, 'Not authorized to view this report');

  sendResponse(res, 200, true, 'Report fetched', { report });
});

const getMyReports = asyncHandler(async (req, res) => {
  const { search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10 });

  const query = { candidate: req.user._id };
  if (search) {
    const interviews = await Interview.find({
      candidate: req.user._id,
      role: { $regex: search, $options: 'i' },
    }).select('_id');
    query.interview = { $in: interviews.map((i) => i._id) };
  }

  const [reports, total] = await Promise.all([
    Report.find(query)
      .populate('interview')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Report.countDocuments(query),
  ]);

  sendResponse(res, 200, true, 'Reports fetched', {
    reports,
    pagination: paginationMeta(page, limit, total),
  });
});

const getLearningRoadmap = asyncHandler(async (req, res) => {
  const report = await Report.findOne({
    interview: req.params.interviewId,
    candidate: req.user._id,
  });

  if (!report) return sendError(res, 404, 'Report not found');

  sendResponse(res, 200, true, 'Learning roadmap fetched', {
    roadmap: report.learningRoadmap,
    recommendations: report.recommendations,
    skillGapAnalysis: report.skillGapAnalysis,
  });
});

const getRecommendedSkillsHandler = asyncHandler(async (req, res) => {
  const profile = await Profile.findOne({ user: req.user._id });
  const interviews = await Interview.find({ candidate: req.user._id, status: 'completed' });

  try {
    const result = await getRecommendedSkills({
      role: req.query.role || 'Full Stack Developer',
      currentSkills: profile?.skills || [],
      performanceData: interviews.map((i) => ({ role: i.role, score: i.overallScore })),
    });

    sendResponse(res, 200, true, 'Recommended skills fetched', result);
  } catch {
    sendResponse(res, 200, true, 'Default recommendations', {
      recommendedSkills: ['TypeScript', 'System Design', 'Docker', 'Testing'],
      reason: 'Based on industry trends for your role',
    });
  }
});

module.exports = {
  getReport,
  getMyReports,
  getLearningRoadmap,
  getRecommendedSkillsHandler,
};
