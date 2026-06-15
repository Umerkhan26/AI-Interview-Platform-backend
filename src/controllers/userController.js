const User = require('../models/User');
const Profile = require('../models/Profile');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { uploadBuffer, deleteFile } = require('../services/cloudinaryService');
const { logAudit } = require('../utils/auditLog');
const asyncHandler = require('../utils/asyncHandler');

const updateProfile = asyncHandler(async (req, res) => {
  const { bio, phone, location, skills, experience, education, linkedin, github, portfolio, company, position } = req.body;

  const profile = await Profile.findOneAndUpdate(
    { user: req.user._id },
    { bio, phone, location, skills, experience, education, linkedin, github, portfolio, company, position },
    { new: true, upsert: true, runValidators: true }
  );

  if (req.body.name) {
    await User.findByIdAndUpdate(req.user._id, { name: req.body.name });
  }

  sendResponse(res, 200, true, 'Profile updated', { profile });
});

const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) return sendError(res, 400, 'No file uploaded');

  const user = await User.findById(req.user._id);
  if (user.avatarPublicId) {
    await deleteFile(user.avatarPublicId).catch(() => {});
  }

  const result = await uploadBuffer(req.file.buffer, 'avatars', 'image', req.file.originalname);
  user.avatar = result.secure_url;
  user.avatarPublicId = result.public_id;
  await user.save();

  sendResponse(res, 200, true, 'Avatar uploaded', { avatar: user.avatar });
});

const getProfile = asyncHandler(async (req, res) => {
  const profile = await Profile.findOne({ user: req.user._id });
  sendResponse(res, 200, true, 'Profile fetched', { profile });
});

const getAllUsers = asyncHandler(async (req, res) => {
  const { role, search, page = 1, limit = 20 } = req.query;
  const query = {};

  if (role) query.role = role;
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const users = await User.find(query)
    .select('-password')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  const total = await User.countDocuments(query);

  sendResponse(res, 200, true, 'Users fetched', {
    users,
    pagination: { page: parseInt(page), limit: parseInt(limit), total },
  });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { isActive: req.body.isActive },
    { new: true }
  ).select('-password');

  if (!user) return sendError(res, 404, 'User not found');

  await logAudit(req.user._id, 'user.status_update', {
    targetType: 'User',
    targetId: user._id,
    details: { isActive: req.body.isActive, email: user.email },
  });

  sendResponse(res, 200, true, 'User status updated', { user });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  if (!user) return sendError(res, 404, 'User not found');

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) return sendError(res, 400, 'Current password is incorrect');

  user.password = newPassword;
  await user.save();

  sendResponse(res, 200, true, 'Password changed successfully');
});

const updateUserPlan = asyncHandler(async (req, res) => {
  const { plan } = req.body;
  const allowed = ['free', 'professional', 'enterprise'];
  if (!allowed.includes(plan)) {
    return sendError(res, 400, 'Plan must be free, professional, or enterprise');
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { plan },
    { new: true }
  ).select('-password');

  if (!user) return sendError(res, 404, 'User not found');
  if (user.role === 'admin') return sendError(res, 400, 'Cannot change admin plan');

  await logAudit(req.user._id, 'user.plan_update', {
    targetType: 'User',
    targetId: user._id,
    details: { plan, email: user.email },
  });

  sendResponse(res, 200, true, 'User plan updated', { user });
});

const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) return sendError(res, 404, 'User not found');

  await Profile.findOneAndDelete({ user: req.params.id });
  sendResponse(res, 200, true, 'User deleted');
});

module.exports = {
  updateProfile,
  uploadAvatar,
  getProfile,
  changePassword,
  getAllUsers,
  updateUserStatus,
  updateUserPlan,
  deleteUser,
};
