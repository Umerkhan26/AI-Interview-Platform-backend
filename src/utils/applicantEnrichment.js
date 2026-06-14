const Profile = require('../models/Profile');
const Interview = require('../models/Interview');
const { computeHireScore } = require('./hireScore');

const PIPELINE_STAGES = ['applied', 'interviewed', 'shortlisted', 'rejected'];

const resolvePipelineStage = (application, jobInterview) => {
  const status = application?.status || 'applied';
  if (['shortlisted', 'rejected', 'interviewed'].includes(status)) return status;
  if (jobInterview?.status === 'completed') return 'interviewed';
  if (jobInterview?.status === 'in_progress') return 'applied';
  return status;
};

const enrichApplicant = async (user, job, application) => {
  const profile = await Profile.findOne({ user: user._id });

  const jobInterview = await Interview.findOne({
    candidate: user._id,
    job: job._id,
  }).sort({ createdAt: -1 });

  const allInterviews = await Interview.find({
    candidate: user._id,
    status: 'completed',
  });
  const avgScore = allInterviews.length
    ? allInterviews.reduce((sum, i) => sum + i.overallScore, 0) / allInterviews.length
    : 0;

  const jobInterviewScore =
    jobInterview?.status === 'completed' ? jobInterview.overallScore : null;

  const pipelineStage = resolvePipelineStage(application, jobInterview);
  const appliedAt = application?.createdAt || user.createdAt;

  const hireScore = computeHireScore({
    matchScore: application?.matchScore ?? 0,
    interviewScore: jobInterviewScore,
    appliedAt,
  });

  return {
    ...user.toObject(),
    profile,
    interviewCount: allInterviews.length,
    averageScore: Math.round(avgScore),
    applicationStatus: pipelineStage,
    pipelineStage,
    matchScore: application?.matchScore ?? 0,
    jobInterviewScore,
    jobInterviewId: jobInterview?._id,
    jobInterviewStatus: jobInterview?.status,
    hireScore,
    recruiterNotes: application?.recruiterNotes || '',
    manualScore: application?.manualScore,
    scorecardNotes: application?.scorecardNotes || '',
    appliedAt,
    applicationId: application?._id,
  };
};

module.exports = { enrichApplicant, resolvePipelineStage, PIPELINE_STAGES };
