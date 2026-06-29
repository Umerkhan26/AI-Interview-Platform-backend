const User = require('../models/User');
const Profile = require('../models/Profile');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { uploadBuffer, deleteFile } = require('../services/cloudinaryService');
const { logAudit } = require('../utils/auditLog');
const { cascadeDeleteUser } = require('../utils/cascadeDeleteUser');
const { sendAccountCredentialsEmail } = require('../services/emailService');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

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
  sendResponse(res, 200, true, 'Profile fetched', {
    profile: profile || { onboardingCompleted: false },
  });
});

const completeOnboarding = asyncHandler(async (req, res) => {
  const profile = await Profile.findOneAndUpdate(
    { user: req.user._id },
    { onboardingCompleted: true },
    { new: true, upsert: true }
  );
  sendResponse(res, 200, true, 'Onboarding completed', { profile });
});

const getAllUsers = asyncHandler(async (req, res) => {
  const { role, search, status } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20 });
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
    .skip(skip)
    .limit(limit);

  const total = await User.countDocuments(query);

  sendResponse(res, 200, true, 'Users fetched', {
    users,
    pagination: paginationMeta(page, limit, total),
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
  const user = await User.findById(req.params.id);
  if (!user) return sendError(res, 404, 'User not found');

  await cascadeDeleteUser(user._id);
  await User.findByIdAndDelete(user._id);

  await logAudit(req.user._id, 'user.delete', {
    targetType: 'User',
    targetId: user._id,
    details: { email: user.email, role: user.role },
  });

  sendResponse(res, 200, true, 'User and related data deleted');
});

const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;
  const userRole = role === 'recruiter' ? 'recruiter' : 'candidate';

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return sendError(res, 400, 'Email already registered');
  }

  const user = await User.create({
    name,
    email,
    password,
    role: userRole,
    isVerified: true,
    isActive: true,
  });

  await Profile.create({ user: user._id });

  await logAudit(req.user._id, 'user.create', {
    targetType: 'User',
    targetId: user._id,
    details: { email: user.email, role: userRole, createdByAdmin: true },
  });

  let emailSent = false;
  try {
    const result = await sendAccountCredentialsEmail({
      name: user.name,
      email: user.email,
      password,
      role: userRole,
    });
    emailSent = result?.sent === true;
  } catch {
    // account is created even if email fails
  }

  sendResponse(res, 201, true, `${userRole === 'recruiter' ? 'Recruiter' : 'Candidate'} account created`, {
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      isVerified: user.isVerified,
      createdAt: user.createdAt,
    },
    emailSent,
  });
});

const { collectUserExportData, collectRecruiterExportData } = require('../utils/userDataExport');

const exportMyData = asyncHandler(async (req, res) => {
  const data = req.user.role === 'recruiter'
    ? await collectRecruiterExportData(req.user._id)
    : await collectUserExportData(req.user._id);

  await logAudit(req.user._id, 'user.self_export', {
    targetType: 'User',
    targetId: req.user._id,
  });

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="my-data-export.json"`);
  res.send(JSON.stringify(data, null, 2));
});

module.exports = {
  updateProfile,
  uploadAvatar,
  getProfile,
  completeOnboarding,
  changePassword,
  getAllUsers,
  updateUserStatus,
  updateUserPlan,
  deleteUser,
  createUser,
  exportMyData,
};
