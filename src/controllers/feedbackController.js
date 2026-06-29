const Feedback = require('../models/Feedback');
const Interview = require('../models/Interview');
const Job = require('../models/Job');
const Application = require('../models/Application');
const { canAccessInterview } = require('../utils/accessControl');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');

const submitFeedback = asyncHandler(async (req, res) => {
  const { interviewId, rating, comment } = req.body;

  if (!rating || rating < 1 || rating > 5) {
    return sendError(res, 400, 'Rating must be between 1 and 5');
  }

  const interview = await Interview.findById(interviewId).populate('candidate', 'name');
  if (!interview) return sendError(res, 404, 'Interview not found');

  const allowed = await canAccessInterview(req.user, interview);
  if (!allowed) return sendError(res, 403, 'Not authorized');

  let toUser = null;
  let type = 'system';

  if (req.user.role === 'candidate') {
    type = 'candidate';
    if (interview.job) {
      const job = await Job.findById(interview.job).select('recruiter');
      toUser = job?.recruiter;
    }
    if (!toUser) {
      const app = await Application.findOne({ candidate: req.user._id }).sort({ updatedAt: -1 }).select('recruiter');
      toUser = app?.recruiter;
    }
    if (!toUser) return sendError(res, 400, 'Could not determine recruiter for this feedback');
  } else if (req.user.role === 'recruiter') {
    type = 'recruiter';
    toUser = interview.candidate?._id || interview.candidate;
  } else {
    toUser = interview.candidate?._id || interview.candidate;
  }

  const existing = await Feedback.findOne({ interview: interviewId, from: req.user._id });
  if (existing) {
    existing.rating = rating;
    existing.comment = comment || '';
    await existing.save();
    return sendResponse(res, 200, true, 'Feedback updated', { feedback: existing });
  }

  const feedback = await Feedback.create({
    interview: interviewId,
    from: req.user._id,
    to: toUser,
    rating,
    comment: comment || '',
    type,
  });

  sendResponse(res, 201, true, 'Feedback submitted', { feedback });
});

const getInterviewFeedback = asyncHandler(async (req, res) => {
  const interview = await Interview.findById(req.params.interviewId);
  if (!interview) return sendError(res, 404, 'Interview not found');

  const allowed = await canAccessInterview(req.user, interview);
  if (!allowed) return sendError(res, 403, 'Not authorized');

  const feedback = await Feedback.find({ interview: req.params.interviewId })
    .populate('from', 'name role')
    .sort({ createdAt: -1 });

  const mine = feedback.find((f) => f.from._id.toString() === req.user._id.toString());

  sendResponse(res, 200, true, 'Feedback fetched', { feedback, mine });
});

const getMyFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.find({
    $or: [{ from: req.user._id }, { to: req.user._id }],
  })
    .populate('from', 'name role')
    .populate('to', 'name role')
    .populate('interview', 'role')
    .sort({ createdAt: -1 })
    .limit(50);

  sendResponse(res, 200, true, 'Feedback fetched', { feedback });
});

module.exports = { submitFeedback, getInterviewFeedback, getMyFeedback };
