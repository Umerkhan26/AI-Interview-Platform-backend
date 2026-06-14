const QuestionSet = require('../models/QuestionSet');
const Job = require('../models/Job');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');

const getQuestionSets = asyncHandler(async (req, res) => {
  const { jobId } = req.query;
  const query = { recruiter: req.user._id };
  if (jobId) query.job = jobId;

  const sets = await QuestionSet.find(query).populate('job', 'title').sort({ updatedAt: -1 });
  sendResponse(res, 200, true, 'Question sets fetched', { questionSets: sets });
});

const upsertQuestionSet = asyncHandler(async (req, res) => {
  const { id, jobId, name, questions, isActive } = req.body;

  const job = await Job.findOne({ _id: jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  let set;
  if (id) {
    set = await QuestionSet.findOneAndUpdate(
      { _id: id, recruiter: req.user._id },
      { name, questions, isActive },
      { new: true }
    );
  } else {
    set = await QuestionSet.create({
      job: jobId,
      recruiter: req.user._id,
      name,
      questions: questions || [],
      isActive: isActive !== false,
    });
  }

  sendResponse(res, 200, true, 'Question set saved', { questionSet: set });
});

module.exports = { getQuestionSets, upsertQuestionSet };
