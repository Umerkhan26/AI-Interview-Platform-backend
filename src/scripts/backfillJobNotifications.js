require('dotenv').config();
const mongoose = require('mongoose');
const Job = require('../models/Job');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { pushNotification } = require('../services/notificationService');

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const jobs = await Job.find({ applicants: { $exists: true, $ne: [] } });
  let created = 0;

  for (const job of jobs) {
    for (const applicantId of job.applicants) {
      const exists = await Notification.findOne({
        user: job.recruiter,
        'metadata.jobId': job._id,
        'metadata.candidateId': applicantId,
      });

      if (exists) continue;

      const candidate = await User.findById(applicantId).select('name');
      if (!candidate) continue;

      await pushNotification(null, job.recruiter, {
        title: 'New Job Application',
        message: `${candidate.name} applied for ${job.title}`,
        type: 'info',
        link: `/recruiter/jobs/${job._id}/applicants`,
        metadata: { candidateId: applicantId, jobId: job._id, jobTitle: job.title },
      });
      created += 1;
    }
  }

  console.log(`Backfill complete: ${created} notification(s) created`);
  process.exit(0);
});
