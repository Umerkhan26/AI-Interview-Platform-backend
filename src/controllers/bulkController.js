const Application = require('../models/Application');
const Job = require('../models/Job');
const User = require('../models/User');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { logAudit } = require('../utils/auditLog');
const { sendStatusChangeEmail } = require('../services/recruiterEmailService');
const { notifyApplicationStatusUpdate } = require('../services/notificationService');

const bulkUpdateApplicants = asyncHandler(async (req, res) => {
  const { jobId, candidateIds, status, stage, sendEmail } = req.body;

  const job = await Job.findOne({ _id: jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');
  if (!Array.isArray(candidateIds) || !candidateIds.length) {
    return sendError(res, 400, 'candidateIds array is required');
  }

  const update = {};
  const newStatus = stage || status;
  if (status) update.status = status;
  if (stage) update.stage = stage;
  if (newStatus) update.status = newStatus;

  const result = await Application.updateMany(
    { job: jobId, candidate: { $in: candidateIds } },
    update
  );

  let emailsSent = 0;
  let emailsFailed = 0;
  const shouldSendEmail = sendEmail !== false && newStatus && ['shortlisted', 'rejected', 'interviewed'].includes(newStatus);
  if (shouldSendEmail) {
    const io = req.app.get('io');
    for (const candidateId of candidateIds) {
      try {
        await notifyApplicationStatusUpdate(candidateId, job.title, newStatus, job._id, io);
        const emailResult = await sendStatusChangeEmail({
          recruiterId: job.recruiter,
          candidateId,
          jobId: job._id,
          status: newStatus,
        });
        if (emailResult?.sent) emailsSent += 1;
        else emailsFailed += 1;
      } catch {
        emailsFailed += 1;
      }
    }
  }

  await logAudit(req.user._id, 'applicant.bulk_update', {
    targetType: 'Job',
    targetId: jobId,
    details: { count: candidateIds.length, status: newStatus, sendEmail: shouldSendEmail, emailsSent, emailsFailed },
  });

  sendResponse(res, 200, true, 'Bulk update complete', {
    modified: result.modifiedCount,
    sendEmail: shouldSendEmail,
    emailsSent,
    emailsFailed,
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
