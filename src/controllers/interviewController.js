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
const { generateQuestions, evaluateAnswer, transcribeMedia } = require('../services/geminiService');
const { buildInterviewQuestions } = require('../utils/interviewQuestions');
const { scheduleRemainingQuestions } = require('../utils/backgroundQuestions');
const { processConversationTurn: runConversationTurn } = require('../services/conversationService');
const { getMimeFromFilename } = require('../utils/mediaMime');
const { uploadBuffer } = require('../services/cloudinaryService');
const Application = require('../models/Application');
const InterviewSchedule = require('../models/InterviewSchedule');
const { computeIntegrityScore } = require('../utils/proctoring');
const { generateInterviewReport, markReportPending } = require('../utils/interviewReport');
const { logAudit } = require('../utils/auditLog');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const INITIAL_GEMINI_QUESTIONS = Math.min(
  5,
  Math.max(2, Number(process.env.INTERVIEW_INITIAL_QUESTIONS) || 3)
);
const DEFAULT_QUESTION_COUNT = Math.min(
  10,
  Math.max(5, Number(process.env.INTERVIEW_DEFAULT_COUNT) || 8)
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForAnswerEvaluations = async (interviewId, maxMs = 12000) => {
  const started = Date.now();
  while (Date.now() - started < maxMs) {
    const pending = await Answer.countDocuments({
      interview: interviewId,
      isEvaluated: { $ne: true },
    });
    if (!pending) return;
    await sleep(800);
  }
};

const evaluateAnswerInBackground = async (answerId, question, finalTextAnswer, io, interviewId) => {
  try {
    const evaluation = await evaluateAnswer({
      question: question.text,
      answer: finalTextAnswer || 'No answer provided',
      questionType: question.type,
    });
    await Answer.findByIdAndUpdate(answerId, {
      evaluation: { ...evaluation, evaluatedAt: new Date() },
      isEvaluated: true,
    });
    io?.to(`interview-${interviewId}`).emit('answer-evaluated', {
      interviewId: interviewId.toString(),
      questionId: question._id.toString(),
    });
  } catch {
    // evaluation can be retried later
  }
};

const startInterview = asyncHandler(async (req, res) => {
  const { role, questionCount = DEFAULT_QUESTION_COUNT, jobId } = req.body;
  const totalQuestions = Math.min(Math.max(questionCount, 1), 20);

  const [user, job, resume, profile] = await Promise.all([
    User.findById(req.user._id),
    jobId ? Job.findById(jobId) : Promise.resolve(null),
    Resume.findOne({ user: req.user._id, isActive: true }),
    Profile.findOne({ user: req.user._id }),
  ]);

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

  if (jobId) {
    if (!job) return sendError(res, 404, 'Job not found');
    if (!job.applicants.some((id) => id.toString() === req.user._id.toString())) {
      return sendError(res, 403, 'Apply to this job before starting its interview');
    }
    interviewRole = job.role;
  }

  if (!interviewRole) return sendError(res, 400, 'Role or job is required');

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
    questionGeneration: {
      status: 'generating',
      expectedCount: totalQuestions,
      pendingCount: totalQuestions,
    },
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
    const { questions, pendingCount } = await buildInterviewQuestions({
      job,
      questionCount: totalQuestions,
      geminiLimit: INITIAL_GEMINI_QUESTIONS,
      generateGeminiQuestions: (count, excludeTexts) =>
        generateQuestions({
          role: interviewRole,
          skills: mergedSkills,
          experience: resume?.analysis?.experience || profile?.experience || [],
          resumeSummary: resume?.analysis?.summary || '',
          jobDescription: job?.description || '',
          count,
          excludeTexts,
        }),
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
        source: q.source || 'gemini',
      }))
    );

    interview.totalQuestions = questionDocs.length;
    interview.questionGeneration = {
      status: pendingCount > 0 ? 'generating' : 'ready',
      expectedCount: totalQuestions,
      pendingCount,
      error: '',
    };
    await interview.save();

    if (pendingCount > 0) {
      scheduleRemainingQuestions(interview._id, req.app.get('io'));
    }

    sendResponse(res, 201, true, 'Interview started', {
      interview,
      questions: questionDocs,
      questionsGenerating: pendingCount > 0,
    });
  } catch (error) {
    await Interview.findByIdAndDelete(interview._id);
    user.interviewsUsedThisMonth = Math.max(0, (user.interviewsUsedThisMonth || 1) - 1);
    await user.save();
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

  const answerForEval = finalTextAnswer || 'No answer provided';
  setImmediate(() => {
    evaluateAnswerInBackground(
      answer._id,
      question,
      answerForEval,
      req.app.get('io'),
      interview._id
    );
  });

  sendResponse(res, 200, true, 'Answer submitted', {
    answer: { ...answer.toObject(), isEvaluated: false },
    evaluating: true,
  });
});

const completeInterview = asyncHandler(async (req, res) => {
  const interview = await Interview.findOne({
    _id: req.params.id,
    candidate: req.user._id,
  });
  if (!interview) return sendError(res, 404, 'Interview not found');

  await waitForAnswerEvaluations(interview._id);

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

  await markReportPending(interview, req.user._id, '');
  await logAudit(req.user._id, 'interview.complete', {
    targetType: 'Interview',
    targetId: interview._id,
    details: { score: interview.overallScore, reportStatus: 'generating' },
  });

  const io = req.app.get('io');
  sendResponse(res, 200, true, 'Interview completed', {
    interview,
    reportStatus: 'generating',
  });

  setImmediate(() => {
    generateInterviewReport(interview, req.user, io).catch((err) => {
      markReportPending(interview, req.user._id, err.message);
    });
  });
});

const retryReport = asyncHandler(async (req, res) => {
  const interview = await Interview.findOne({
    _id: req.params.id,
    candidate: req.user._id,
    status: 'completed',
  });
  if (!interview) return sendError(res, 404, 'Completed interview not found');

  const existing = await Report.findOne({ interview: interview._id });
  if (existing?.generationStatus === 'ready' && (existing.overallScore > 0 || existing.strengths?.length)) {
    return sendResponse(res, 200, true, 'Report already available', { report: existing });
  }

  try {
    const report = await generateInterviewReport(interview, req.user, req.app.get('io'));
    sendResponse(res, 200, true, 'Report generated', { report });
  } catch (err) {
    await markReportPending(interview, req.user._id, err.message);
    return sendError(res, 500, 'Report generation failed. Please try again later.');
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

const processConversationTurn = asyncHandler(async (req, res) => {
  const { questionId, userText } = req.body;

  const interview = await Interview.findOne({
    _id: req.params.id,
    candidate: req.user._id,
    status: 'in_progress',
  });
  if (!interview) return sendError(res, 404, 'Interview not found or not in progress');

  const question = await Question.findById(questionId);
  if (!question || question.interview.toString() !== interview._id.toString()) {
    return sendError(res, 404, 'Question not found');
  }

  let answer = await Answer.findOne({ interview: interview._id, question: questionId });
  const turns = answer?.conversation?.turns?.length
    ? answer.conversation.turns.map((t) => ({ role: t.role, content: t.content, type: t.type || '' }))
    : [{ role: 'assistant', content: question.text, type: 'question' }];

  if (userText?.trim()) {
    turns.push({ role: 'user', content: userText.trim(), type: 'answer' });
  }

  const { reply, action } = await runConversationTurn({
    question: question.text,
    questionType: question.type,
    role: interview.role,
    turns,
  });

  turns.push({ role: 'assistant', content: reply, type: action });

  const transcript = turns
    .filter((t) => t.role === 'user')
    .map((t) => t.content)
    .join(' ')
    .trim();

  answer = await Answer.findOneAndUpdate(
    { interview: interview._id, question: questionId },
    {
      interview: interview._id,
      question: questionId,
      candidate: req.user._id,
      answerType: 'conversation',
      textAnswer: transcript,
      conversation: { turns, status: action },
      isEvaluated: false,
    },
    { upsert: true, new: true }
  );

  if (action === 'wrap_up' && transcript) {
    setImmediate(() => {
      evaluateAnswerInBackground(
        answer._id,
        question,
        transcript,
        req.app.get('io'),
        interview._id
      );
    });
  }

  sendResponse(res, 200, true, 'Conversation turn processed', {
    assistantText: reply,
    action,
    transcript,
    turnCount: turns.length,
  });
});

module.exports = {
  startInterview,
  getInterviews,
  getInterview,
  getInterviewReplay,
  updateProgress,
  submitAnswer,
  processConversationTurn,
  completeInterview,
  retryReport,
  logProctoringEvent,
};
