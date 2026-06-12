const Job = require('../models/Job');

const getResourceUserId = (resourceUserId) => {
  if (!resourceUserId) return null;
  if (typeof resourceUserId === 'object' && resourceUserId._id) {
    return resourceUserId._id;
  }
  return resourceUserId;
};

const isOwner = (userId, resourceUserId) => {
  const ownerId = getResourceUserId(resourceUserId);
  if (!ownerId) return false;
  return userId.toString() === ownerId.toString();
};

const canAccessInterview = async (user, interview) => {
  if (user.role === 'admin') return true;
  if (user.role === 'candidate') {
    return isOwner(user._id, interview.candidate);
  }
  if (user.role === 'recruiter') {
    const jobs = await Job.find({ recruiter: user._id }).select('applicants');
    const applicantIds = new Set(jobs.flatMap((j) => j.applicants.map(String)));
    const candidateId = getResourceUserId(interview.candidate);
    return candidateId ? applicantIds.has(candidateId.toString()) : false;
  }
  return false;
};

const canAccessReport = async (user, report) => {
  if (user.role === 'admin') return true;
  if (user.role === 'candidate') {
    return isOwner(user._id, report.candidate);
  }
  if (user.role === 'recruiter') {
    const jobs = await Job.find({ recruiter: user._id }).select('applicants');
    const applicantIds = new Set(jobs.flatMap((j) => j.applicants.map(String)));
    const candidateId = getResourceUserId(report.candidate);
    return candidateId ? applicantIds.has(candidateId.toString()) : false;
  }
  return false;
};

module.exports = { canAccessInterview, canAccessReport, isOwner };
