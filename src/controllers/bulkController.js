const Application = require('../models/Application');
const Job = require('../models/Job');
const Interview = require('../models/Interview');
const User = require('../models/User');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { logAudit } = require('../utils/auditLog');

const bulkUpdateApplicants = asyncHandler(async (req, res) => {
  const { jobId, candidateIds, status, stage, sendEmail } = req.body;

  const job = await Job.findOne({ _id: jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');
  if (!Array.isArray(candidateIds) || !candidateIds.length) {
    return sendError(res, 400, 'candidateIds array is required');
  }

  const update = {};
  if (status) update.status = status;
  if (stage) update.stage = stage;

  const result = await Application.updateMany(
    { job: jobId, candidate: { $in: candidateIds } },
    update
  );

  sendResponse(res, 200, true, 'Bulk update complete', {
    modified: result.modifiedCount,
    sendEmail: !!sendEmail,
  });
});

const updateScorecard = asyncHandler(async (req, res) => {
  const { jobId, candidateId, manualScore, scorecardNotes } = req.body;

  const job = await Job.findOne({ _id: jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const app = await Application.findOneAndUpdate(
    { job: jobId, candidate: candidateId },
    { manualScore, scorecardNotes },
    { new: true }
  );

  if (!app) return sendError(res, 404, 'Application not found');
  sendResponse(res, 200, true, 'Scorecard updated', { application: app });
});

module.exports = { bulkUpdateApplicants, updateScorecard };
