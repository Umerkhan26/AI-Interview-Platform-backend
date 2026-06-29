const InterviewSchedule = require('../models/InterviewSchedule');
const Job = require('../models/Job');
const User = require('../models/User');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { pushNotification } = require('../services/notificationService');
const { sendScheduleInviteEmail } = require('../services/recruiterEmailService');
const { logAudit } = require('../utils/auditLog');

const createSchedule = asyncHandler(async (req, res) => {
  const { candidateId, jobId, scheduledAt, durationMinutes, timezone, notes } = req.body;

  if (!candidateId || !scheduledAt) {
    return sendError(res, 400, 'Candidate and scheduled time are required');
  }

  const scheduledDate = new Date(scheduledAt);
  if (Number.isNaN(scheduledDate.getTime()) || scheduledDate <= new Date()) {
    return sendError(res, 400, 'Scheduled time must be in the future');
  }

  let job = null;
  if (jobId) {
    job = await Job.findById(jobId);
    if (!job) return sendError(res, 404, 'Job not found');
    if (job.recruiter.toString() !== req.user._id.toString()) {
      return sendError(res, 403, 'Not authorized for this job');
    }
    if (!job.applicants.some((id) => id.toString() === candidateId)) {
      return sendError(res, 400, 'Candidate has not applied to this job');
    }
  }

  const candidate = await User.findById(candidateId);
  if (!candidate || candidate.role !== 'candidate') {
    return sendError(res, 404, 'Candidate not found');
  }

  const schedule = await InterviewSchedule.create({
    candidate: candidateId,
    recruiter: req.user._id,
    job: job?._id,
    scheduledAt: scheduledDate,
    durationMinutes: durationMinutes || 60,
    timezone: timezone || 'UTC',
    notes: notes || '',
  });

  await schedule.populate([
    { path: 'candidate', select: 'name email' },
    { path: 'job', select: 'title role' },
    { path: 'recruiter', select: 'name' },
  ]);

  try {
    const io = req.app.get('io');
    await pushNotification(io, candidateId, {
      type: 'info',
      title: 'Interview Scheduled',
      message: `Your interview for ${job?.title || 'a position'} is scheduled for ${scheduledDate.toLocaleString()}`,
      link: '/candidate/schedule',
    });
  } catch {
    // schedule succeeds even if notification fails
  }

  try {
    await sendScheduleInviteEmail({
      schedule,
      recruiter: schedule.recruiter,
      candidate: schedule.candidate,
      job: schedule.job,
    });
  } catch {
    // email is best-effort
  }

  await logAudit(req.user._id, 'schedule.create', {
    targetType: 'InterviewSchedule',
    targetId: schedule._id,
    details: { candidateId, jobId: job?._id },
  });

  sendResponse(res, 201, true, 'Interview scheduled', { schedule });
});

const getSchedules = asyncHandler(async (req, res) => {
  let query = {};

  if (req.user.role === 'candidate') {
    query = { candidate: req.user._id };
  } else if (req.user.role === 'recruiter') {
    query = { recruiter: req.user._id };
  }

  const { status } = req.query;
  if (status) query.status = status;

  const schedules = await InterviewSchedule.find(query)
    .populate('candidate', 'name email avatar')
    .populate('recruiter', 'name email')
    .populate('job', 'title role location')
    .populate('interview', 'status overallScore')
    .sort({ scheduledAt: 1 });

  sendResponse(res, 200, true, 'Schedules fetched', { schedules });
});

const updateSchedule = asyncHandler(async (req, res) => {
  const schedule = await InterviewSchedule.findById(req.params.id);
  if (!schedule) return sendError(res, 404, 'Schedule not found');

  const isRecruiter = schedule.recruiter.toString() === req.user._id.toString();
  const isCandidate = schedule.candidate.toString() === req.user._id.toString();

  if (!isRecruiter && !isCandidate && req.user.role !== 'admin') {
    return sendError(res, 403, 'Not authorized');
  }

  if (req.body.status === 'cancelled' && (isRecruiter || isCandidate || req.user.role === 'admin')) {
    schedule.status = 'cancelled';
  } else if (isRecruiter) {
    if (req.body.scheduledAt) {
      const d = new Date(req.body.scheduledAt);
      if (Number.isNaN(d.getTime()) || d <= new Date()) {
        return sendError(res, 400, 'Scheduled time must be in the future');
      }
      schedule.scheduledAt = d;
    }
    if (req.body.durationMinutes) schedule.durationMinutes = req.body.durationMinutes;
    if (req.body.notes !== undefined) schedule.notes = req.body.notes;
    if (req.body.timezone) schedule.timezone = req.body.timezone;
  } else {
    return sendError(res, 403, 'Only recruiters can update schedule details');
  }

  await schedule.save();
  await schedule.populate([
    { path: 'candidate', select: 'name email' },
    { path: 'job', select: 'title role' },
  ]);

  sendResponse(res, 200, true, 'Schedule updated', { schedule });
});

module.exports = { createSchedule, getSchedules, updateSchedule };
