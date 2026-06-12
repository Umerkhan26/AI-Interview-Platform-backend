const PLAN_LIMITS = {
  free: 3,
  professional: Infinity,
  enterprise: Infinity,
};

const resetBillingPeriodIfNeeded = async (user) => {
  const now = new Date();
  const periodStart = user.billingPeriodStart || user.createdAt || now;
  const nextReset = new Date(periodStart);
  nextReset.setMonth(nextReset.getMonth() + 1);

  if (now >= nextReset) {
    user.interviewsUsedThisMonth = 0;
    user.billingPeriodStart = now;
    await user.save();
  }
};

const getInterviewLimit = (user) => {
  if (user.role !== 'candidate') return Infinity;
  return PLAN_LIMITS[user.plan || 'free'] ?? PLAN_LIMITS.free;
};

const canStartInterview = (user) => {
  const limit = getInterviewLimit(user);
  const used = user.interviewsUsedThisMonth || 0;

  if (limit === Infinity) {
    return { allowed: true, limit: null, used, plan: user.plan || 'free' };
  }

  if (used >= limit) {
    return { allowed: false, limit, used, plan: user.plan || 'free' };
  }

  return { allowed: true, limit, used, plan: user.plan || 'free' };
};

module.exports = {
  PLAN_LIMITS,
  resetBillingPeriodIfNeeded,
  getInterviewLimit,
  canStartInterview,
};
