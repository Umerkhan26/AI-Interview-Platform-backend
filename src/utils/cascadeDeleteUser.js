const Profile = require('../models/Profile');
const Resume = require('../models/Resume');
const Interview = require('../models/Interview');
const Question = require('../models/Question');
const Answer = require('../models/Answer');
const Report = require('../models/Report');
const Job = require('../models/Job');
const Application = require('../models/Application');
const Offer = require('../models/Offer');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Feedback = require('../models/Feedback');
const EmailTemplate = require('../models/EmailTemplate');
const JobTemplate = require('../models/JobTemplate');
const QuestionSet = require('../models/QuestionSet');
const Company = require('../models/Company');
const InterviewSchedule = require('../models/InterviewSchedule');
const CoachSession = require('../models/CoachSession');

const cascadeDeleteUser = async (userId) => {
  const id = userId.toString();

  const interviews = await Interview.find({ candidate: userId }).select('_id');
  const interviewIds = interviews.map((i) => i._id);

  if (interviewIds.length) {
    await Promise.all([
      Question.deleteMany({ interview: { $in: interviewIds } }),
      Answer.deleteMany({ interview: { $in: interviewIds } }),
      Report.deleteMany({ interview: { $in: interviewIds } }),
      Feedback.deleteMany({ interview: { $in: interviewIds } }),
      CoachSession.deleteMany({ interview: { $in: interviewIds } }),
    ]);
    await Interview.deleteMany({ _id: { $in: interviewIds } });
  }

  const recruiterJobs = await Job.find({ recruiter: userId }).select('_id');
  const jobIds = recruiterJobs.map((j) => j._id);

  if (jobIds.length) {
    const jobInterviews = await Interview.find({ job: { $in: jobIds } }).select('_id');
    const jobInterviewIds = jobInterviews.map((i) => i._id);
    if (jobInterviewIds.length) {
      await Promise.all([
        Question.deleteMany({ interview: { $in: jobInterviewIds } }),
        Answer.deleteMany({ interview: { $in: jobInterviewIds } }),
        Report.deleteMany({ interview: { $in: jobInterviewIds } }),
        Feedback.deleteMany({ interview: { $in: jobInterviewIds } }),
        CoachSession.deleteMany({ interview: { $in: jobInterviewIds } }),
      ]);
      await Interview.deleteMany({ _id: { $in: jobInterviewIds } });
    }
    await Promise.all([
      Application.deleteMany({ job: { $in: jobIds } }),
      Offer.deleteMany({ job: { $in: jobIds } }),
      QuestionSet.deleteMany({ job: { $in: jobIds } }),
      InterviewSchedule.deleteMany({ job: { $in: jobIds } }),
    ]);
    await Job.deleteMany({ recruiter: userId });
  }

  await Promise.all([
    Profile.deleteOne({ user: userId }),
    Resume.deleteMany({ user: userId }),
    Application.deleteMany({ candidate: userId }),
    Offer.deleteMany({ candidate: userId }),
    InterviewSchedule.deleteMany({ $or: [{ candidate: userId }, { recruiter: userId }] }),
    Message.deleteMany({ $or: [{ sender: userId }, { recipient: userId }] }),
    Notification.deleteMany({ user: userId }),
    Feedback.deleteMany({ $or: [{ from: userId }, { to: userId }] }),
    EmailTemplate.deleteMany({ recruiter: userId }),
    JobTemplate.deleteMany({ recruiter: userId }),
    Company.deleteOne({ recruiter: userId }),
    Job.updateMany({ applicants: userId }, { $pull: { applicants: userId } }),
  ]);
};

module.exports = { cascadeDeleteUser };
