const Interview = require('../models/Interview');
const Question = require('../models/Question');
const Resume = require('../models/Resume');
const Profile = require('../models/Profile');
const Job = require('../models/Job');
const { generateQuestions } = require('../services/geminiService');
const { buildInterviewQuestions } = require('./interviewQuestions');

const loadInterviewContext = async (interview) => {
  const [resume, profile, job] = await Promise.all([
    interview.resume
      ? Resume.findById(interview.resume)
      : Resume.findOne({ user: interview.candidate, isActive: true }),
    Profile.findOne({ user: interview.candidate }),
    interview.job ? Job.findById(interview.job) : null,
  ]);

  const resumeSkills = resume?.analysis?.skills || [];
  const profileSkills = profile?.skills || [];
  const jobSkills = job?.skills || [];

  return {
    job,
    role: interview.role,
    skills: [...new Set([...resumeSkills, ...profileSkills, ...jobSkills])],
    experience: resume?.analysis?.experience || profile?.experience || [],
    resumeSummary: resume?.analysis?.summary || '',
    jobDescription: job?.description || '',
  };
};

const markGenerationReady = async (interview, io) => {
  interview.questionGeneration = {
    ...interview.questionGeneration,
    status: 'ready',
    pendingCount: 0,
  };
  interview.totalQuestions = await Question.countDocuments({ interview: interview._id });
  await interview.save();
  io?.to(`interview-${interview._id}`).emit('questions-ready', {
    interviewId: interview._id.toString(),
    totalQuestions: interview.totalQuestions,
  });
};

const generateRemainingQuestions = async (interviewId, io) => {
  const interview = await Interview.findById(interviewId);
  if (!interview || interview.questionGeneration?.status !== 'generating') return;

  try {
    const existing = await Question.find({ interview: interview._id }).sort({ order: 1 });
    const expected = interview.questionGeneration?.expectedCount || interview.totalQuestions || 0;
    const need = expected - existing.length;
    if (need <= 0) {
      await markGenerationReady(interview, io);
      return;
    }

    const ctx = await loadInterviewContext(interview);
    const excludeTexts = existing.map((q) => q.text);

    const { questions } = await buildInterviewQuestions({
      job: ctx.job,
      questionCount: need,
      fillMode: 'gemini_only',
      excludeTexts,
      generateGeminiQuestions: (count, moreExclude) =>
        generateQuestions({
          role: ctx.role,
          skills: ctx.skills,
          experience: ctx.experience,
          resumeSummary: ctx.resumeSummary,
          jobDescription: ctx.jobDescription,
          count,
          excludeTexts: [...excludeTexts, ...moreExclude],
        }),
    });

    if (!questions.length) {
      interview.questionGeneration = {
        ...interview.questionGeneration,
        status: 'failed',
        error: 'Could not generate remaining questions',
      };
      await interview.save();
      return;
    }

    const startOrder = existing.length;
    await Question.insertMany(
      questions.map((q, index) => ({
        interview: interview._id,
        text: q.text,
        type: q.type,
        difficulty: q.difficulty,
        order: startOrder + index + 1,
        timeLimit: q.timeLimit || 120,
        category: q.category || '',
        hints: q.hints || [],
        source: q.source || 'gemini',
      }))
    );

    await markGenerationReady(interview, io);
  } catch (err) {
    const failed = await Interview.findById(interviewId);
    if (!failed) return;
    failed.questionGeneration = {
      ...failed.questionGeneration,
      status: 'failed',
      error: err.message || 'Background question generation failed',
    };
    await failed.save();
  }
};

const scheduleRemainingQuestions = (interviewId, io) => {
  setImmediate(() => {
    generateRemainingQuestions(interviewId, io).catch(() => {});
  });
};

module.exports = { generateRemainingQuestions, scheduleRemainingQuestions };
