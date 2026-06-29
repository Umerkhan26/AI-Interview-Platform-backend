const Offer = require('../models/Offer');
const Job = require('../models/Job');
const User = require('../models/User');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { pushNotification } = require('../services/notificationService');
const { sendOfferEmail } = require('../services/recruiterEmailService');
const { logAudit } = require('../utils/auditLog');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const getOffers = asyncHandler(async (req, res) => {
  const { status, page, limit: lim } = req.query;
  const { page: p, limit, skip } = parsePagination(req.query, { defaultLimit: 10 });

  const query = req.user.role === 'candidate'
    ? { candidate: req.user._id }
    : { recruiter: req.user._id };

  if (status) query.status = status;

  const [offers, total] = await Promise.all([
    Offer.find(query)
      .populate('job', 'title role location')
      .populate('candidate', 'name email avatar')
      .populate('recruiter', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Offer.countDocuments(query),
  ]);

  sendResponse(res, 200, true, 'Offers fetched', {
    offers,
    pagination: paginationMeta(p, limit, total),
  });
});

const createOffer = asyncHandler(async (req, res) => {
  const { jobId, candidateId, title, message, salary, startDate } = req.body;

  const job = await Job.findOne({ _id: jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  if (!job.applicants.some((id) => id.toString() === candidateId)) {
    return sendError(res, 400, 'Candidate has not applied to this job');
  }

  const offer = await Offer.findOneAndUpdate(
    { job: jobId, candidate: candidateId },
    {
      recruiter: req.user._id,
      title,
      message,
      salary,
      startDate,
      status: 'pending',
      respondedAt: null,
    },
    { upsert: true, new: true }
  );

  const io = req.app.get('io');
  await pushNotification(io, candidateId, {
    title: 'Job Offer Received',
    message: `You received an offer for ${job.title}`,
    type: 'success',
    link: '/candidate/offers',
  });

  const candidate = await User.findById(candidateId).select('name email calendarSyncEmail');
  try {
    await sendOfferEmail({ offer, job, candidate, recruiterId: req.user._id });
  } catch {
    // offer saved; email is best-effort
  }

  await logAudit(req.user._id, 'offer.create', {
    targetType: 'Offer',
    targetId: offer._id,
    details: { jobId, candidateId },
  });

  sendResponse(res, 201, true, 'Offer sent', { offer });
});

const respondToOffer = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['accepted', 'rejected'].includes(status)) {
    return sendError(res, 400, 'Status must be accepted or rejected');
  }

  const offer = await Offer.findOne({ _id: req.params.id, candidate: req.user._id });
  if (!offer) return sendError(res, 404, 'Offer not found');
  if (offer.status !== 'pending') return sendError(res, 400, 'Offer already responded');

  offer.status = status;
  offer.respondedAt = new Date();
  await offer.save();

  const io = req.app.get('io');
  await pushNotification(io, offer.recruiter, {
    title: `Offer ${status}`,
    message: `Candidate ${status} your offer`,
    type: status === 'accepted' ? 'success' : 'info',
    link: '/recruiter/offers',
  });

  await logAudit(req.user._id, 'offer.respond', {
    targetType: 'Offer',
    targetId: offer._id,
    details: { status },
  });

  sendResponse(res, 200, true, `Offer ${status}`, { offer });
});

module.exports = { getOffers, createOffer, respondToOffer };
