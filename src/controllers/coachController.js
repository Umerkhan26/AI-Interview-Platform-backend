const CoachSession = require('../models/CoachSession');
const Interview = require('../models/Interview');
const Question = require('../models/Question');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { buildInterviewContext, getWelcomeMessage, sendCoachMessage } = require('../services/coachService');

const ensureCompletedInterview = async (interviewId, candidateId) => {
  const interview = await Interview.findOne({
    _id: interviewId,
    candidate: candidateId,
    status: 'completed',
  });
  return interview;
};

const getOrCreateSession = asyncHandler(async (req, res) => {
  const { interviewId } = req.params;

  const interview = await ensureCompletedInterview(interviewId, req.user._id);
  if (!interview) {
    return sendError(res, 404, 'Completed interview not found');
  }

  let session = await CoachSession.findOne({
    interview: interviewId,
    candidate: req.user._id,
  });

  if (!session) {
    const ctx = await buildInterviewContext(interviewId, req.user._id);
    const welcome = getWelcomeMessage(interview.role, ctx?.report?.overallScore ?? interview.overallScore);

    session = await CoachSession.create({
      candidate: req.user._id,
      interview: interviewId,
      messages: [{ role: 'assistant', content: welcome }],
    });
  }

  const questions = await Question.find({ interview: interviewId })
    .sort({ order: 1 })
    .select('_id text order type difficulty source');

  sendResponse(res, 200, true, 'Coach session ready', {
    session,
    questions,
    interview: { _id: interview._id, role: interview.role, overallScore: interview.overallScore },
  });
});

const sendMessage = asyncHandler(async (req, res) => {
  const { interviewId } = req.params;
  const { message, questionId } = req.body;

  if (!message?.trim()) {
    return sendError(res, 400, 'Message is required');
  }

  const interview = await ensureCompletedInterview(interviewId, req.user._id);
  if (!interview) {
    return sendError(res, 404, 'Completed interview not found');
  }

  let session = await CoachSession.findOne({
    interview: interviewId,
    candidate: req.user._id,
  });

  if (!session) {
    const ctx = await buildInterviewContext(interviewId, req.user._id);
    const welcome = getWelcomeMessage(interview.role, ctx?.report?.overallScore ?? interview.overallScore);
    session = await CoachSession.create({
      candidate: req.user._id,
      interview: interviewId,
      messages: [{ role: 'assistant', content: welcome }],
    });
  }

  session.messages.push({
    role: 'user',
    content: message.trim(),
    questionId: questionId || undefined,
  });

  try {
    const reply = await sendCoachMessage({
      session,
      userMessage: message.trim(),
      questionId,
      candidateId: req.user._id,
    });

    session.messages.push({
      role: 'assistant',
      content: reply,
      questionId: questionId || undefined,
    });
    await session.save();

    sendResponse(res, 200, true, 'Coach replied', {
      message: reply,
      session,
    });
  } catch (err) {
    session.messages.pop();
    throw err;
  }
});

module.exports = {
  getOrCreateSession,
  sendMessage,
};
