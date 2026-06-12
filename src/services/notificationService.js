const Notification = require('../models/Notification');
const User = require('../models/User');
const Job = require('../models/Job');

const userRoom = (userId) => `user-${String(userId)}`;

const pushNotification = async (io, userId, { title, message, type = 'info', link = '', metadata = {} }) => {
  const notification = await Notification.create({
    user: userId,
    title,
    message,
    type,
    link,
    metadata,
  });

  if (io) {
    const unreadCount = await Notification.countDocuments({ user: userId, isRead: false });
    io.to(userRoom(userId)).emit('new-notification', {
      notification,
      unreadCount,
    });
  }

  return notification;
};

const notifyInterviewComplete = async (userId, interviewId, score, io) => {
  return pushNotification(io, userId, {
    title: 'Interview Completed',
    message: `Your interview is complete. Score: ${score}% — view your report for detailed feedback.`,
    type: 'report',
    link: `/candidate/reports/${interviewId}`,
    metadata: { interviewId, score },
  });
};

const notifyJobApplication = async (recruiterId, candidateName, jobTitle, candidateId, jobId, io) => {
  return pushNotification(io, recruiterId, {
    title: 'New Job Application',
    message: `${candidateName} applied for ${jobTitle}`,
    type: 'info',
    link: `/recruiter/jobs/${jobId}/applicants`,
    metadata: { candidateId, jobId, jobTitle },
  });
};

const notifyApplicationSubmitted = async (candidateId, jobTitle, jobId, io) => {
  return pushNotification(io, candidateId, {
    title: 'Application Submitted',
    message: `Your application for ${jobTitle} was submitted successfully.`,
    type: 'success',
    link: '/candidate/jobs',
    metadata: { jobId, jobTitle },
  });
};

const notifyRecruitersInterviewComplete = async (candidateId, candidateName, interviewId, score, io) => {
  const jobs = await Job.find({ applicants: candidateId }).select('recruiter title _id');
  const seen = new Set();

  await Promise.all(
    jobs.map(async (job) => {
      const recruiterKey = String(job.recruiter);
      if (seen.has(recruiterKey)) return;
      seen.add(recruiterKey);

      return pushNotification(io, job.recruiter, {
        title: 'Candidate Interview Completed',
        message: `${candidateName} completed an interview — score: ${score}%`,
        type: 'interview',
        link: `/recruiter/results/${interviewId}`,
        metadata: { interviewId, candidateId, jobId: job._id },
      });
    })
  );
};

const notifyAdminsNewUser = async (userName, userRole, io) => {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  await Promise.all(
    admins.map((admin) =>
      pushNotification(io, admin._id, {
        title: 'New User Registered',
        message: `${userName} joined as ${userRole}`,
        type: 'info',
        link: '/admin/users',
        metadata: { role: userRole },
      })
    )
  );
};

const notifyInterviewInvite = async (candidateId, jobTitle, jobId, matchScore, io) => {
  return pushNotification(io, candidateId, {
    title: 'Interview Invite — Strong Match!',
    message: `You matched ${matchScore}% for ${jobTitle}. Start your job-specific interview now.`,
    type: 'interview',
    link: '/candidate/applications',
    metadata: { jobId, jobTitle, matchScore },
  });
};

const notifyApplicationStatusUpdate = async (candidateId, jobTitle, status, jobId, io) => {
  const labels = {
    shortlisted: 'Shortlisted',
    rejected: 'Not selected',
    applied: 'Under review',
    interviewed: 'Interview completed',
  };
  const label = labels[status] || status;

  return pushNotification(io, candidateId, {
    title: `Application ${label}`,
    message: `Your application for ${jobTitle} is now: ${label.toLowerCase()}`,
    type: status === 'shortlisted' ? 'success' : status === 'rejected' ? 'warning' : 'info',
    link: '/candidate/jobs',
    metadata: { jobId, status },
  });
};

const notifyJobStatusChange = async (recruiterId, jobTitle, status, jobId, io) => {
  return pushNotification(io, recruiterId, {
    title: 'Job Status Updated',
    message: `${jobTitle} is now ${status}`,
    type: 'info',
    link: '/recruiter/jobs',
    metadata: { jobId, status },
  });
};

module.exports = {
  pushNotification,
  notifyInterviewComplete,
  notifyInterviewInvite,
  notifyJobApplication,
  notifyApplicationSubmitted,
  notifyRecruitersInterviewComplete,
  notifyAdminsNewUser,
  notifyJobStatusChange,
  notifyApplicationStatusUpdate,
};
