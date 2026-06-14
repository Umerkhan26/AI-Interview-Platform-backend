const Notification = require('../models/Notification');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const getNotifications = asyncHandler(async (req, res) => {
  const { type, unread } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20 });

  const query = { user: req.user._id };
  if (type) query.type = type;
  if (unread === 'true') query.isRead = false;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(query),
    Notification.countDocuments({ user: req.user._id, isRead: false }),
  ]);

  sendResponse(res, 200, true, 'Notifications fetched', {
    notifications,
    unreadCount,
    pagination: paginationMeta(page, limit, total),
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { isRead: true },
    { new: true }
  );

  if (!notification) return sendError(res, 404, 'Notification not found');
  sendResponse(res, 200, true, 'Notification marked as read', { notification });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, isRead: false }, { isRead: true });
  sendResponse(res, 200, true, 'All notifications marked as read');
});

const deleteNotification = asyncHandler(async (req, res) => {
  const result = await Notification.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!result) return sendError(res, 404, 'Notification not found');
  sendResponse(res, 200, true, 'Notification deleted');
});

module.exports = { getNotifications, markAsRead, markAllAsRead, deleteNotification };
