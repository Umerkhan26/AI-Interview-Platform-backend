const Announcement = require('../models/Announcement');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { logAudit } = require('../utils/auditLog');

const getActiveAnnouncements = asyncHandler(async (req, res) => {
  const now = new Date();
  const announcements = await Announcement.find({
    active: true,
    startsAt: { $lte: now },
    $or: [{ endsAt: null }, { endsAt: { $gte: now } }],
  }).sort({ createdAt: -1 }).limit(5);

  sendResponse(res, 200, true, 'Announcements fetched', { announcements });
});

const getAllAnnouncements = asyncHandler(async (req, res) => {
  const announcements = await Announcement.find().sort({ createdAt: -1 }).populate('createdBy', 'name');
  sendResponse(res, 200, true, 'Announcements fetched', { announcements });
});

const createAnnouncement = asyncHandler(async (req, res) => {
  const { title, message, type, active, endsAt, broadcast } = req.body;
  if (!title || !message) return sendError(res, 400, 'Title and message required');

  const announcement = await Announcement.create({
    title,
    message,
    type: type || 'info',
    active: active !== false,
    endsAt: endsAt ? new Date(endsAt) : undefined,
    createdBy: req.user._id,
  });

  if (broadcast) {
    const users = await User.find({ isActive: true }).select('_id');
    const notifications = users.map((u) => ({
      user: u._id,
      title,
      message,
      type: type === 'warning' ? 'warning' : type === 'success' ? 'success' : 'info',
      link: '',
      metadata: { announcementId: announcement._id },
    }));
    if (notifications.length) {
      await Notification.insertMany(notifications, { ordered: false });
    }
  }

  await logAudit(req.user._id, 'announcement.create', {
    targetType: 'Announcement',
    targetId: announcement._id,
    details: { broadcast: !!broadcast },
  });

  sendResponse(res, 201, true, 'Announcement created', { announcement });
});

const updateAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.findByIdAndUpdate(
    req.params.id,
    {
      title: req.body.title,
      message: req.body.message,
      type: req.body.type,
      active: req.body.active,
      endsAt: req.body.endsAt ? new Date(req.body.endsAt) : undefined,
    },
    { new: true }
  );
  if (!announcement) return sendError(res, 404, 'Announcement not found');
  sendResponse(res, 200, true, 'Announcement updated', { announcement });
});

const deleteAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.findByIdAndDelete(req.params.id);
  if (!announcement) return sendError(res, 404, 'Announcement not found');
  sendResponse(res, 200, true, 'Announcement deleted');
});

module.exports = {
  getActiveAnnouncements,
  getAllAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
};
