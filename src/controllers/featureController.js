const Interview = require('../models/Interview');
const Report = require('../models/Report');
const Profile = require('../models/Profile');
const User = require('../models/User');
const Job = require('../models/Job');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');

const PREP_DATA = {
  'React Developer': {
    tips: ['Review hooks lifecycle', 'Practice component composition', 'Know state management patterns'],
    checklist: ['Set up quiet environment', 'Test camera/mic', 'Review job description', 'Prepare STAR stories'],
    sampleQuestions: ['Explain useEffect cleanup', 'How do you optimize re-renders?', 'Describe your last React project'],
  },
  'Node.js Developer': {
    tips: ['Understand event loop', 'Know Express middleware', 'Practice async error handling'],
    checklist: ['Review REST API design', 'Prepare system design basics', 'Check internet stability'],
    sampleQuestions: ['Explain middleware chain', 'How do you handle DB connection pooling?', 'Describe authentication approach'],
  },
  'Full Stack Developer': {
    tips: ['Balance frontend + backend depth', 'Know deployment basics', 'Practice end-to-end thinking'],
    checklist: ['Review full project architecture', 'Prepare debugging examples', 'Test screen sharing if needed'],
    sampleQuestions: ['Design a URL shortener', 'How do you structure a monorepo?', 'Explain CI/CD pipeline'],
  },
  'Frontend Developer': {
    tips: ['CSS layout mastery', 'Accessibility awareness', 'Performance metrics'],
    checklist: ['Review responsive design', 'Prepare portfolio walkthrough'],
    sampleQuestions: ['Explain CSS specificity', 'What is CLS and how to fix it?', 'Compare flex vs grid'],
  },
  'Backend Developer': {
    tips: ['Database indexing', 'Caching strategies', 'API security'],
    checklist: ['Review SQL vs NoSQL tradeoffs', 'Prepare scaling examples'],
    sampleQuestions: ['Explain database transactions', 'How would you design rate limiting?', 'Describe microservices pros/cons'],
  },
};

const getPrepHub = asyncHandler(async (req, res) => {
  const role = req.query.role || 'Full Stack Developer';
  const data = PREP_DATA[role] || PREP_DATA['Full Stack Developer'];
  sendResponse(res, 200, true, 'Prep hub fetched', { role, ...data });
});

const getPracticeAnalytics = asyncHandler(async (req, res) => {
  const interviews = await Interview.find({ candidate: req.user._id, status: 'completed' });
  const reports = await Report.find({ candidate: req.user._id });

  const byRole = {};
  interviews.forEach((i) => {
    if (!byRole[i.role]) byRole[i.role] = { scores: [], count: 0 };
    byRole[i.role].scores.push(i.overallScore);
    byRole[i.role].count += 1;
  });

  const roleStats = Object.entries(byRole).map(([role, d]) => ({
    role,
    count: d.count,
    avgScore: Math.round(d.scores.reduce((s, n) => s + n, 0) / d.scores.length),
    bestScore: Math.round(Math.max(...d.scores)),
    trend: d.scores.slice(-5),
  }));

  const weakSkills = [];
  reports.forEach((r) => {
    r.skillBreakdown?.forEach((s) => {
      if (s.score < 60) weakSkills.push(s.skill);
    });
  });

  const skillFreq = {};
  weakSkills.forEach((s) => { skillFreq[s] = (skillFreq[s] || 0) + 1; });

  sendResponse(res, 200, true, 'Practice analytics fetched', {
    totalCompleted: interviews.length,
    overallAvg: interviews.length
      ? Math.round(interviews.reduce((s, i) => s + i.overallScore, 0) / interviews.length)
      : 0,
    roleStats,
    weakAreas: Object.entries(skillFreq).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([skill, count]) => ({ skill, count })),
    scoreTimeline: interviews.slice(-10).map((i) => ({
      date: i.completedAt,
      score: i.overallScore,
      role: i.role,
    })),
  });
});

const getSkillProgress = asyncHandler(async (req, res) => {
  const reports = await Report.find({ candidate: req.user._id }).sort({ createdAt: 1 });
  const skillHistory = {};

  reports.forEach((r) => {
    r.skillBreakdown?.forEach((s) => {
      if (!skillHistory[s.skill]) skillHistory[s.skill] = [];
      skillHistory[s.skill].push({ date: r.createdAt, score: s.score });
    });
  });

  const progress = Object.entries(skillHistory).map(([skill, history]) => ({
    skill,
    history,
    latest: history[history.length - 1]?.score || 0,
    improvement: history.length > 1 ? (history[history.length - 1].score - history[0].score) : 0,
  }));

  sendResponse(res, 200, true, 'Skill progress fetched', { progress });
});

const getPortfolio = asyncHandler(async (req, res) => {
  const user = await User.findOne({ publicSlug: req.params.slug, role: 'candidate', isActive: true })
    .select('name avatar createdAt');
  if (!user) return sendError(res, 404, 'Profile not found');

  const [profile, interviews] = await Promise.all([
    Profile.findOne({ user: user._id }),
    Interview.find({ candidate: user._id, status: 'completed' })
      .select('role overallScore completedAt')
      .sort({ completedAt: -1 })
      .limit(10),
  ]);

  sendResponse(res, 200, true, 'Portfolio fetched', {
    user,
    profile,
    interviews,
    avgScore: interviews.length
      ? Math.round(interviews.reduce((s, i) => s + i.overallScore, 0) / interviews.length)
      : 0,
  });
});

const updatePublicSlug = asyncHandler(async (req, res) => {
  const { slug } = req.body;
  const clean = String(slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  if (!clean || clean.length < 3) return sendError(res, 400, 'Slug must be 3-40 alphanumeric characters');

  const exists = await User.findOne({ publicSlug: clean, _id: { $ne: req.user._id } });
  if (exists) return sendError(res, 400, 'Slug already taken');

  await User.findByIdAndUpdate(req.user._id, { publicSlug: clean });
  sendResponse(res, 200, true, 'Public profile updated', { publicSlug: clean });
});

const getProctoringDashboard = asyncHandler(async (req, res) => {
  const jobs = await Job.find({ recruiter: req.user._id }).select('applicants title');
  const applicantIds = [...new Set(jobs.flatMap((j) => j.applicants.map(String)))];

  const interviews = await Interview.find({
    candidate: { $in: applicantIds },
    status: 'completed',
    'proctoring.enabled': true,
  })
    .populate('candidate', 'name email')
    .populate('job', 'title')
    .sort({ completedAt: -1 })
    .limit(50);

  const list = interviews.map((i) => ({
    interviewId: i._id,
    candidate: i.candidate,
    job: i.job,
    role: i.role,
    score: i.overallScore,
    integrityScore: i.proctoring?.integrityScore ?? 100,
    flagCount: i.proctoring?.flags?.length || 0,
    flags: i.proctoring?.flags || [],
    completedAt: i.completedAt,
  }));

  const avgIntegrity = list.length
    ? Math.round(list.reduce((s, x) => s + x.integrityScore, 0) / list.length)
    : 100;

  sendResponse(res, 200, true, 'Proctoring dashboard fetched', {
    interviews: list,
    avgIntegrity,
    flaggedCount: list.filter((x) => x.flagCount > 0).length,
  });
});

const updateCalendarSync = asyncHandler(async (req, res) => {
  const { email } = req.body;
  await User.findByIdAndUpdate(req.user._id, { calendarSyncEmail: email || '' });
  sendResponse(res, 200, true, 'Calendar sync preference saved', { calendarSyncEmail: email });
});

module.exports = {
  getPrepHub,
  getPracticeAnalytics,
  getSkillProgress,
  getPortfolio,
  updatePublicSlug,
  getProctoringDashboard,
  updateCalendarSync,
};
