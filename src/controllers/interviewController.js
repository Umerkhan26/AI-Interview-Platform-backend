const Interview = require('../models/Interview');
const Question = require('../models/Question');
const Answer = require('../models/Answer');
const Report = require('../models/Report');
const Resume = require('../models/Resume');
const Profile = require('../models/Profile');
const Job = require('../models/Job');
const User = require('../models/User');
const { resetBillingPeriodIfNeeded, canStartInterview } = require('../utils/billing');
const { canAccessInterview } = require('../utils/accessControl');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { generateQuestions, evaluateAnswer, generateReport, transcribeMedia } = require('../services/geminiService');
const { getMimeFromFilename } = require('../utils/mediaMime');
const { uploadBuffer } = require('../services/cloudinaryService');
const {
  notifyInterviewComplete,
  notifyRecruitersInterviewComplete,
} = require('../services/notificationService');
const Application = require('../models/Application');
const InterviewSchedule = require('../models/InterviewSchedule');
const { computeIntegrityScore } = require('../utils/proctoring');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const startInterview = asyncHandler(async (req, res) => {
  const { role, questionCount = 10, jobId } = req.body;

  const user = await User.findById(req.user._id);
  await resetBillingPeriodIfNeeded(user);
  const usage = canStartInterview(user);
  if (!usage.allowed) {
    return sendError(
      res,
      403,
      `Monthly interview limit reached (${usage.used}/${usage.limit}). Upgrade to Professional for unlimited interviews.`
    );
  }

  let interviewRole = role;
  let job = null;

  if (jobId) {
    job = await Job.findById(jobId);
    if (!job) return sendError(res, 404, 'Job not found');
    if (!job.applicants.some((id) => id.toString() === req.user._id.toString())) {
      return sendError(res, 403, 'Apply to this job before starting its interview');
    }
    interviewRole = job.role;
  }

  if (!interviewRole) return sendError(res, 400, 'Role or job is required');

  const resume = await Resume.findOne({ user: req.user._id, isActive: true });
  const profile = await Profile.findOne({ user: req.user._id });

  const resumeSkills = resume?.analysis?.skills || [];
  const profileSkills = profile?.skills || [];
  const jobSkills = job?.skills || [];
  const mergedSkills = [...new Set([...resumeSkills, ...profileSkills, ...jobSkills])];

  const interview = await Interview.create({
    candidate: req.user._id,
    job: job?._id,
    role: interviewRole,
    status: 'in_progress',
    startedAt: new Date(),
    resume: resume?._id,
    proctoring: { enabled: true, flags: [], integrityScore: 100 },
  });

  if (job?._id) {
    await InterviewSchedule.updateMany(
      {
        candidate: req.user._id,
        job: job._id,
        status: 'scheduled',
        scheduledAt: { $lte: new Date(Date.now() + 24 * 60 * 60 * 1000) },
      },
      { interview: interview._id, status: 'completed' }
    );
  }

  user.interviewsUsedThisMonth = (user.interviewsUsedThisMonth || 0) + 1;
  await user.save();

  try {
    const questions = await generateQuestions({
      role: interviewRole,
      skills: mergedSkills,
      experience: resume?.analysis?.experience || profile?.experience || [],
      resumeSummary: resume?.analysis?.summary || '',
      jobDescription: job?.description || '',
      count: questionCount,
    });

    const questionDocs = await Question.insertMany(
      questions.map((q, index) => ({
        interview: interview._id,
        text: q.text,
        type: q.type,
        difficulty: q.difficulty,
        order: index + 1,
        timeLimit: q.timeLimit || 120,
        category: q.category || '',
        hints: q.hints || [],
      }))
    );

    interview.totalQuestions = questionDocs.length;
    await interview.save();

    sendResponse(res, 201, true, 'Interview started', {
      interview,
      questions: questionDocs,
    });
  } catch (error) {
    await Interview.findByIdAndDelete(interview._id);
    return sendError(res, 500, 'Failed to generate questions. Please try again.');
  }
});

const getInterviews = asyncHandler(async (req, res) => {
  const { status, role, search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10 });

  let query = {};

  if (req.user.role === 'candidate') {
    query = { candidate: req.user._id };
  } else if (req.user.role === 'recruiter') {
    const jobs = await Job.find({ recruiter: req.user._id }).select('applicants');
    const applicantIds = [...new Set(jobs.flatMap((j) => j.applicants.map(String)))];
    query = applicantIds.length ? { candidate: { $in: applicantIds } } : { _id: null };
  } else if (req.user.role === 'admin') {
    query = {};
  }

  if (status) query.status = status;
  if (role) query.role = { $regex: role, $options: 'i' };

  if (search) {
    const matchingUsers = await User.find({
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ],
      role: 'candidate',
    }).select('_id');
    const userIds = matchingUsers.map((u) => u._id);
    if (userIds.length) {
      query.candidate = query.candidate
        ? { $in: query.candidate.$in.filter((id) => userIds.some((uid) => uid.toString() === id.toString())) }
        : { $in: userIds };
    } else {
      query._id = null;
    }
  }

  const [interviews, total] = await Promise.all([
    Interview.find(query)
      .populate('candidate', 'name email avatar')
      .populate('job', 'title role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Interview.countDocuments(query),
  ]);

  sendResponse(res, 200, true, 'Interviews fetched', {
    interviews,
    pagination: paginationMeta(page, limit, total),
  });
});

const getInterview = asyncHandler(async (req, res) => {
  let interview;

  if (req.user.role === 'candidate') {
    interview = await Interview.findOne({
      _id: req.params.id,
      candidate: req.user._id,
    });
    if (!interview) {
      const exists = await Interview.exists({ _id: req.params.id });
      if (exists) return sendError(res, 403, 'Not authorized to view this interview');
      return sendError(res, 404, 'Interview not found');
    }
  } else {
    interview = await Interview.findById(req.params.id);
    if (!interview) return sendError(res, 404, 'Interview not found');

    const allowed = await canAccessInterview(req.user, interview);
    if (!allowed) return sendError(res, 403, 'Not authorized to view this interview');
  }

  await interview.populate([
    { path: 'candidate', select: 'name email avatar' },
    { path: 'resume' },
  ]);

  const questions = await Question.find({ interview: interview._id }).sort({ order: 1 });
  const answers = await Answer.find({ interview: interview._id });

  sendResponse(res, 200, true, 'Interview fetched', { interview, questions, answers });
});

const updateProgress = asyncHandler(async (req, res) => {
  const interview = await Interview.findOne({
    _id: req.params.id,
    candidate: req.user._id,
  });

  if (!interview) return sendError(res, 404, 'Interview not found');

  interview.currentQuestionIndex = req.body.currentQuestionIndex ?? interview.currentQuestionIndex;
  await interview.save();

  sendResponse(res, 200, true, 'Progress saved', { interview });
});

const submitAnswer = asyncHandler(async (req, res) => {
  const { questionId, textAnswer, answerType = 'text', duration = 0 } = req.body;

  const interview = await Interview.findOne({
    _id: req.params.id,
    candidate: req.user._id,
  });
  if (!interview) return sendError(res, 404, 'Interview not found');

  const question = await Question.findById(questionId);
  if (!question) return sendError(res, 404, 'Question not found');

  let mediaUrl = '';
  let mediaPublicId = '';

  let transcription = '';

  if (req.file) {
    const resourceType = answerType === 'video' ? 'video' : 'video';
    const result = await uploadBuffer(req.file.buffer, 'recordings', resourceType);
    mediaUrl = result.secure_url;
    mediaPublicId = result.public_id;

    if ((answerType === 'audio' || answerType === 'video') && !textAnswer?.trim()) {
      try {
        const mimeType = getMimeFromFilename(req.file.originalname, answerType);
        transcription = await transcribeMedia(req.file.buffer, mimeType);
      } catch (err) {
        return sendError(res, 400, err.message || 'Failed to transcribe recording');
      }
    }
  }

  if (!textAnswer?.trim() && !transcription && !req.file) {
    return sendError(res, 400, 'Please provide a text answer or recording');
  }

  let answer = await Answer.findOne({ interview: interview._id, question: questionId });

  const finalTextAnswer = textAnswer?.trim() || transcription || '';

  const answerData = {
    interview: interview._id,
    question: questionId,
    candidate: req.user._id,
    answerType,
    textAnswer: finalTextAnswer,
    transcription,
    mediaUrl,
    mediaPublicId,
    duration,
  };

  if (answer) {
    answer = await Answer.findByIdAndUpdate(answer._id, answerData, { new: true });
  } else {
    answer = await Answer.create(answerData);
  }

  try {
    const answerForEval = finalTextAnswer || 'No answer provided';
    const evaluation = await evaluateAnswer({
      question: question.text,
      answer: answerForEval,
      questionType: question.type,
    });

    answer.evaluation = { ...evaluation, evaluatedAt: new Date() };
    answer.isEvaluated = true;
    await answer.save();
  } catch {
    // Answer saved but evaluation failed - can retry later
  }

  sendResponse(res, 200, true, 'Answer submitted', { answer });
});

const completeInterview = asyncHandler(async (req, res) => {
  const interview = await Interview.findOne({
    _id: req.params.id,
    candidate: req.user._id,
  });
  if (!interview) return sendError(res, 404, 'Interview not found');

  const answers = await Answer.find({ interview: interview._id }).populate('question');

  const avgScore = (field) => {
    const scores = answers.filter((a) => a.evaluation?.[field]).map((a) => a.evaluation[field]);
    return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  };

  interview.status = 'completed';
  interview.completedAt = new Date();
  interview.duration = Math.floor((interview.completedAt - interview.startedAt) / 1000);
  interview.overallScore = avgScore('score') * 10;
  if (interview.proctoring) {
    interview.proctoring.integrityScore = computeIntegrityScore(interview.proctoring.flags);
  }
  await interview.save();

  if (interview.job) {
    await Application.findOneAndUpdate(
      { job: interview.job, candidate: req.user._id, status: { $nin: ['shortlisted', 'rejected'] } },
      { status: 'interviewed' }
    );
  }

  try {
    const reportData = await generateReport({
      role: interview.role,
      answers: answers.map((a) => ({
        question: a.question?.text,
        type: a.question?.type,
        evaluation: a.evaluation,
      })),
      overallScores: {
        technical: avgScore('technicalAccuracy'),
        communication: avgScore('communicationSkills'),
        problemSolving: avgScore('problemSolving'),
      },
    });

    const historicalInterviews = await Interview.find({
      candidate: req.user._id,
      status: 'completed',
    }).sort({ completedAt: 1 });

    const report = await Report.findOneAndUpdate(
      { interview: interview._id },
      {
        interview: interview._id,
        candidate: req.user._id,
        ...reportData,
        performanceTrend: historicalInterviews.map((i) => ({
          date: i.completedAt,
          score: i.overallScore,
        })),
      },
      { upsert: true, new: true }
    );

    const io = req.app.get('io');
    const score = interview.overallScore ?? 0;
    await notifyInterviewComplete(req.user._id, interview._id, score, io);
    await notifyRecruitersInterviewComplete(
      req.user._id,
      req.user.name,
      interview._id,
      score,
      io
    );

    sendResponse(res, 200, true, 'Interview completed', { interview, report });
  } catch {
    sendResponse(res, 200, true, 'Interview completed (report generation pending)', { interview });
  }
});

const logProctoringEvent = asyncHandler(async (req, res) => {
  const { type, detail } = req.body;
  const allowedTypes = ['tab_switch', 'window_blur', 'fullscreen_exit', 'copy_attempt', 'no_face', 'multiple_faces'];

  if (!type || !allowedTypes.includes(type)) {
    return sendError(res, 400, 'Invalid proctoring event type');
  }

  const interview = await Interview.findOne({
    _id: req.params.id,
    candidate: req.user._id,
    status: 'in_progress',
  });

  if (!interview) return sendError(res, 404, 'Interview not found or not in progress');

  if (!interview.proctoring) {
    interview.proctoring = { enabled: true, flags: [], integrityScore: 100 };
  }

  interview.proctoring.flags.push({ type, detail: detail || '', timestamp: new Date() });
  interview.proctoring.integrityScore = computeIntegrityScore(interview.proctoring.flags);
  await interview.save();

  sendResponse(res, 200, true, 'Proctoring event logged', {
    integrityScore: interview.proctoring.integrityScore,
    flagCount: interview.proctoring.flags.length,
  });
});

const getInterviewReplay = asyncHandler(async (req, res) => {
  let interview;

  if (req.user.role === 'candidate') {
    interview = await Interview.findOne({ _id: req.params.id, candidate: req.user._id });
    if (!interview) return sendError(res, 404, 'Interview not found');
  } else {
    interview = await Interview.findById(req.params.id);
    if (!interview) return sendError(res, 404, 'Interview not found');
    const allowed = await canAccessInterview(req.user, interview);
    if (!allowed) return sendError(res, 403, 'Not authorized');
  }

  await interview.populate([
    { path: 'candidate', select: 'name email avatar' },
    { path: 'job', select: 'title role' },
  ]);

  const questions = await Question.find({ interview: interview._id }).sort({ order: 1 });
  const answers = await Answer.find({ interview: interview._id }).populate('question');

  const replay = questions.map((q, index) => {
    const answer = answers.find(
      (a) => (a.question?._id || a.question)?.toString() === q._id.toString()
    );
    const ev = answer?.evaluation || {};
    return {
      order: index + 1,
      question: {
        _id: q._id,
        text: q.text,
        type: q.type,
        difficulty: q.difficulty,
        category: q.category,
        timeLimit: q.timeLimit,
      },
      answer: answer
        ? {
            _id: answer._id,
            answerType: answer.answerType,
            textAnswer: answer.textAnswer,
            transcription: answer.transcription,
            mediaUrl: answer.mediaUrl,
            duration: answer.duration,
          }
        : null,
      metrics: {
        score: ev.score ?? 0,
        confidenceLevel: ev.confidenceLevel ?? 0,
        completeness: ev.completeness ?? 0,
        technicalAccuracy: ev.technicalAccuracy ?? 0,
        communicationSkills: ev.communicationSkills ?? 0,
        problemSolving: ev.problemSolving ?? 0,
      },
      strengths: ev.strengths || [],
      weaknesses: ev.weaknesses || [],
      suggestions: ev.suggestions || [],
      feedback: ev.feedback || '',
      isEvaluated: answer?.isEvaluated ?? false,
    };
  });

  const answeredItems = replay.filter((r) => r.answer);
  const avg = (field) => {
    const vals = answeredItems.map((r) => r.metrics[field]).filter((v) => v > 0);
    return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
  };

  sendResponse(res, 200, true, 'Interview replay fetched', {
    interview,
    replay,
    summary: {
      totalQuestions: questions.length,
      answered: answeredItems.length,
      avgConfidence: avg('confidenceLevel'),
      avgCompleteness: avg('completeness'),
      avgScore: avg('score'),
      overallScore: interview.overallScore,
      proctoring: interview.proctoring,
    },
  });
});

module.exports = {
  startInterview,
  getInterviews,
  getInterview,
  getInterviewReplay,
  updateProgress,
  submitAnswer,
  completeInterview,
  logProctoringEvent,
};
