const User = require('../models/User');
const { sendResponse } = require('../utils/apiResponse');
const { resetBillingPeriodIfNeeded, canStartInterview, getInterviewLimit } = require('../utils/billing');
const asyncHandler = require('../utils/asyncHandler');

const getBilling = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  await resetBillingPeriodIfNeeded(user);

  const usage = canStartInterview(user);
  const limit = getInterviewLimit(user);

  sendResponse(res, 200, true, 'Billing info fetched', {
    plan: user.plan || 'free',
    interviewsUsedThisMonth: user.interviewsUsedThisMonth || 0,
    interviewLimit: limit === Infinity ? null : limit,
    unlimited: limit === Infinity,
    billingPeriodStart: user.billingPeriodStart,
    canStartInterview: usage.allowed,
  });
});

module.exports = { getBilling };
