const User = require('../models/User');
const Profile = require('../models/Profile');
const Resume = require('../models/Resume');
const Application = require('../models/Application');
const Interview = require('../models/Interview');
const Report = require('../models/Report');
const Offer = require('../models/Offer');
const Notification = require('../models/Notification');
const Message = require('../models/Message');
const Job = require('../models/Job');

const collectUserExportData = async (userId) => {
  const user = await User.findById(userId).select('-password');
  if (!user) return null;

  const [
    profile,
    resumes,
    applications,
    interviews,
    reports,
    offers,
    notifications,
    messages,
  ] = await Promise.all([
    Profile.findOne({ user: userId }),
    Resume.find({ user: userId }),
    Application.find({ candidate: userId }).populate('job', 'title role'),
    Interview.find({ candidate: userId }),
    Report.find({ candidate: userId }),
    Offer.find({ candidate: userId }).populate('job', 'title'),
    Notification.find({ user: userId }).sort({ createdAt: -1 }).limit(500),
    Message.find({ $or: [{ from: userId }, { to: userId }] }).sort({ createdAt: -1 }).limit(500),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    user,
    profile,
    resumes,
    applications,
    interviews,
    reports,
    offers,
    notifications,
    messages,
  };
};

const collectRecruiterExportData = async (userId) => {
  const user = await User.findById(userId).select('-password');
  if (!user) return null;

  const jobs = await Job.find({ recruiter: userId });
  const jobIds = jobs.map((j) => j._id);

  const [profile, applications, interviews, offers] = await Promise.all([
    Profile.findOne({ user: userId }),
    Application.find({ job: { $in: jobIds } }),
    Interview.find({ job: { $in: jobIds } }),
    Offer.find({ recruiter: userId }),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    user,
    profile,
    jobs,
    applications,
    interviews,
    offers,
  };
};

module.exports = { collectUserExportData, collectRecruiterExportData };
