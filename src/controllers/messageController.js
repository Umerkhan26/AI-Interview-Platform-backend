const User = require('../models/User');
const Message = require('../models/Message');
const Job = require('../models/Job');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { pushNotification } = require('../services/notificationService');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const threadKey = (userA, userB, jobId) => {
  const ids = [userA.toString(), userB.toString()].sort();
  return `${ids[0]}_${ids[1]}_${jobId || 'general'}`;
};

const getThreads = asyncHandler(async (req, res) => {
  const messages = await Message.find({
    $or: [{ sender: req.user._id }, { recipient: req.user._id }],
  })
    .sort({ createdAt: -1 })
    .populate('sender', 'name avatar')
    .populate('recipient', 'name avatar')
    .populate('job', 'title');

  const threadMap = new Map();
  messages.forEach((m) => {
    if (!threadMap.has(m.threadKey)) {
      const other = m.sender._id.toString() === req.user._id.toString() ? m.recipient : m.sender;
      const unread = messages.filter(
        (x) => x.threadKey === m.threadKey && x.recipient.toString() === req.user._id.toString() && !x.isRead
      ).length;
      threadMap.set(m.threadKey, {
        threadKey: m.threadKey,
        job: m.job,
        otherUser: other,
        lastMessage: m,
        unread,
      });
    }
  });

  sendResponse(res, 200, true, 'Threads fetched', { threads: [...threadMap.values()] });
});

const getMessages = asyncHandler(async (req, res) => {
  const { threadKey } = req.query;
  if (!threadKey) return sendError(res, 400, 'threadKey is required');

  const messages = await Message.find({
    threadKey,
    $or: [{ sender: req.user._id }, { recipient: req.user._id }],
  })
    .sort({ createdAt: 1 })
    .populate('sender', 'name avatar')
    .populate('recipient', 'name avatar');

  await Message.updateMany(
    { threadKey, recipient: req.user._id, isRead: false },
    { isRead: true }
  );

  sendResponse(res, 200, true, 'Messages fetched', { messages });
});

const sendMessage = asyncHandler(async (req, res) => {
  const { recipientId, jobId, body } = req.body;
  if (!recipientId || !body?.trim()) return sendError(res, 400, 'Recipient and message required');

  if (jobId) {
    const job = await Job.findById(jobId);
    if (!job) return sendError(res, 404, 'Job not found');
    const isRecruiter = job.recruiter.toString() === req.user._id.toString();
    const isApplicant = job.applicants.some((id) => id.toString() === req.user._id.toString());
    if (!isRecruiter && !isApplicant) return sendError(res, 403, 'Not part of this job');
  }

  const key = threadKey(req.user._id, recipientId, jobId);
  const message = await Message.create({
    sender: req.user._id,
    recipient: recipientId,
    job: jobId || undefined,
    body: body.trim(),
    threadKey: key,
  });

  await message.populate('sender', 'name avatar');

  const recipient = await User.findById(recipientId).select('role');
  const prefix = recipient?.role === 'recruiter' ? '/recruiter' : recipient?.role === 'admin' ? '/admin' : '/candidate';

  const io = req.app.get('io');
  await pushNotification(io, recipientId, {
    title: 'New Message',
    message: body.trim().slice(0, 80),
    type: 'info',
    link: `${prefix}/messages?thread=${key}`,
  });

  sendResponse(res, 201, true, 'Message sent', { message });
});

module.exports = { getThreads, getMessages, sendMessage };
