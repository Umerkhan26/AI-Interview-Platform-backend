const crypto = require('crypto');
const User = require('../models/User');
const Profile = require('../models/Profile');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { generateToken, sendTokenCookie } = require('../utils/generateToken');
const { sendPasswordResetEmail, sendVerificationEmail } = require('../services/emailService');
const { verifyGoogleToken } = require('../services/googleAuthService');
const asyncHandler = require('../utils/asyncHandler');
const { notifyAdminsNewUser } = require('../services/notificationService');

const buildUserResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  avatar: user.avatar,
  isVerified: user.isVerified,
  plan: user.plan || 'free',
  publicSlug: user.publicSlug || '',
  calendarSyncEmail: user.calendarSyncEmail || '',
});

const sendVerificationForUser = async (user) => {
  const verifyToken = crypto.randomBytes(32).toString('hex');
  user.emailVerificationToken = crypto.createHash('sha256').update(verifyToken).digest('hex');
  user.emailVerificationExpire = Date.now() + 24 * 60 * 60 * 1000;
  await user.save();

  const verifyUrl = `${process.env.CLIENT_URL}/verify-email/${verifyToken}`;
  await sendVerificationEmail(user.email, verifyUrl);
  if (!process.env.SMTP_USER) {
    console.log(`Email verification (dev): ${verifyUrl}`);
  }
};

const register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return sendError(res, 400, 'Email already registered');
  }

  const allowedRoles = ['candidate', 'recruiter', 'admin'];
  const userRole = allowedRoles.includes(role) ? role : 'candidate';

  const user = await User.create({
    name,
    email,
    password,
    role: userRole,
    isVerified: false,
  });

  await Profile.create({ user: user._id });

  try {
    await sendVerificationForUser(user);
  } catch {
    // registration succeeds even if email fails
  }

  try {
    await notifyAdminsNewUser(user.name, user.role, req.app.get('io'));
  } catch {
    // registration succeeds even if notification fails
  }

  const token = generateToken(user._id);
  sendTokenCookie(res, token);

  sendResponse(res, 201, true, 'Registration successful. Please verify your email.', {
    token,
    user: buildUserResponse(user),
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.password || !(await user.comparePassword(password))) {
    return sendError(res, 401, 'Invalid email or password');
  }

  if (!user.isActive) {
    return sendError(res, 403, 'Account has been suspended');
  }

  const token = generateToken(user._id);
  sendTokenCookie(res, token);

  sendResponse(res, 200, true, 'Login successful', {
    token,
    user: buildUserResponse(user),
  });
});

const googleAuth = asyncHandler(async (req, res) => {
  const { credential, role } = req.body;
  if (!credential) return sendError(res, 400, 'Google credential is required');

  let googleUser;
  try {
    googleUser = await verifyGoogleToken(credential);
  } catch (err) {
    return sendError(res, 401, err.message || 'Google authentication failed');
  }

  let user = await User.findOne({
    $or: [{ googleId: googleUser.googleId }, { email: googleUser.email }],
  });

  let isNew = false;

  if (!user) {
    const allowedRoles = ['candidate', 'recruiter'];
    const userRole = allowedRoles.includes(role) ? role : 'candidate';

    user = await User.create({
      name: googleUser.name,
      email: googleUser.email,
      googleId: googleUser.googleId,
      avatar: googleUser.avatar,
      role: userRole,
      isVerified: googleUser.emailVerified,
    });

    await Profile.create({ user: user._id });
    isNew = true;

    try {
      await notifyAdminsNewUser(user.name, user.role, req.app.get('io'));
    } catch {
      // continue
    }
  } else {
    if (!user.googleId) {
      user.googleId = googleUser.googleId;
      if (googleUser.avatar && !user.avatar) user.avatar = googleUser.avatar;
      if (googleUser.emailVerified) user.isVerified = true;
      await user.save();
    }
  }

  if (!user.isActive) {
    return sendError(res, 403, 'Account has been suspended');
  }

  const token = generateToken(user._id);
  sendTokenCookie(res, token);

  sendResponse(res, isNew ? 201 : 200, true, isNew ? 'Account created with Google' : 'Login successful', {
    token,
    user: buildUserResponse(user),
  });
});

const logout = asyncHandler(async (req, res) => {
  res.cookie('token', '', { expires: new Date(0), httpOnly: true });
  sendResponse(res, 200, true, 'Logged out successfully');
});

const getMe = asyncHandler(async (req, res) => {
  const profile = await Profile.findOne({ user: req.user._id });
  const isVerified = req.user.googleId
    ? true
    : req.user.isVerified || !req.user.emailVerificationToken;

  sendResponse(res, 200, true, 'User fetched', {
    user: {
      ...buildUserResponse(req.user),
      isVerified,
      interviewsUsedThisMonth: req.user.interviewsUsedThisMonth || 0,
      profile,
    },
  });
});

const verifyEmail = asyncHandler(async (req, res) => {
  const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

  const user = await User.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpire: { $gt: Date.now() },
  });

  if (!user) {
    return sendError(res, 400, 'Invalid or expired verification link');
  }

  user.isVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpire = undefined;
  await user.save();

  sendResponse(res, 200, true, 'Email verified successfully', { user: buildUserResponse(user) });
});

const resendVerification = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) return sendError(res, 404, 'User not found');
  if (user.isVerified) return sendError(res, 400, 'Email is already verified');
  if (user.googleId) return sendError(res, 400, 'Google accounts are already verified');

  await sendVerificationForUser(user);
  sendResponse(res, 200, true, 'Verification email sent');
});

const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (!user) {
    return sendResponse(res, 200, true, 'If email exists, reset link has been sent');
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  user.resetPasswordExpire = Date.now() + 60 * 60 * 1000;
  await user.save();

  const resetUrl = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;
  await sendPasswordResetEmail(user.email, resetUrl);

  sendResponse(res, 200, true, 'If email exists, reset link has been sent');
});

const resetPassword = asyncHandler(async (req, res) => {
  const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpire: { $gt: Date.now() },
  });

  if (!user) {
    return sendError(res, 400, 'Invalid or expired reset token');
  }

  user.password = req.body.password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  const token = generateToken(user._id);
  sendTokenCookie(res, token);

  sendResponse(res, 200, true, 'Password reset successful', { token });
});

module.exports = {
  register,
  login,
  googleAuth,
  logout,
  getMe,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
};
