const Job = require('../models/Job');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Interview = require('../models/Interview');
const Offer = require('../models/Offer');
const Application = require('../models/Application');
const { buildApplicationTimeline } = require('../utils/applicationTimeline');
const Resume = require('../models/Resume');
const { sendResponse, sendError } = require('../utils/apiResponse');
const { calculateJobMatch, getCandidateSkills, analyzeSkillGap } = require('../utils/jobMatch');
const { enrichApplicant, PIPELINE_STAGES } = require('../utils/applicantEnrichment');
const {
  notifyJobApplication,
  notifyApplicationSubmitted,
  notifyJobStatusChange,
  notifyApplicationStatusUpdate,
  notifyInterviewInvite,
} = require('../services/notificationService');
const {
  sendApplicationReceivedEmail,
  sendStatusChangeEmail,
} = require('../services/recruiterEmailService');
const { logAudit } = require('../utils/auditLog');

const JOB_FIELDS = [
  'title', 'description', 'role', 'skills', 'experienceLevel', 'location', 'salary', 'status',
  'questionMode', 'customQuestionRatio',
];

const pickJobFields = (body) => {
  const data = {};
  JOB_FIELDS.forEach((key) => {
    if (body[key] !== undefined) data[key] = body[key];
  });
  if (data.skills && !Array.isArray(data.skills)) {
    data.skills = String(data.skills).split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (data.customQuestionRatio !== undefined) {
    data.customQuestionRatio = Math.min(80, Math.max(10, Number(data.customQuestionRatio) || 40));
  }
  return data;
};
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginationMeta } = require('../utils/pagination');

const createJob = asyncHandler(async (req, res) => {
  const { title, description, role, skills, experienceLevel, location, salary, status } = req.body;
  const job = await Job.create({
    title,
    description,
    role,
    skills: Array.isArray(skills) ? skills : [],
    experienceLevel,
    location,
    salary,
    status,
    recruiter: req.user._id,
  });
  sendResponse(res, 201, true, 'Job created', { job });
});

const getJobs = asyncHandler(async (req, res) => {
  const { search, status, location, sort = 'newest' } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10 });

  const query = req.user.role === 'recruiter'
    ? { recruiter: req.user._id }
    : { status: 'active' };

  if (status) query.status = status;
  if (location) query.location = { $regex: location, $options: 'i' };
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { role: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    title: { title: 1 },
  };

  const [jobs, total] = await Promise.all([
    Job.find(query)
      .populate('recruiter', 'name email')
      .sort(sortMap[sort] || sortMap.newest)
      .skip(skip)
      .limit(limit),
    Job.countDocuments(query),
  ]);

  if (req.user.role === 'candidate') {
    const candidateSkills = await getCandidateSkills(req.user._id, Resume, Profile);
    const jobList = jobs.map((job) => {
      const obj = job.toObject();
      const gap = analyzeSkillGap(job, candidateSkills);
      obj.matchScore = gap.matchScore;
      obj.skillGap = {
        matchedSkills: gap.matchedSkills,
        missingSkills: gap.missingSkills,
        summary: gap.summary,
        breakdown: gap.breakdown,
        tips: gap.tips,
      };
      return obj;
    });
    return sendResponse(res, 200, true, 'Jobs fetched', {
      jobs: jobList,
      pagination: paginationMeta(page, limit, total),
    });
  }

  sendResponse(res, 200, true, 'Jobs fetched', {
    jobs,
    pagination: paginationMeta(page, limit, total),
  });
});

const getJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id).populate('recruiter', 'name email');
  if (!job) return sendError(res, 404, 'Job not found');
  sendResponse(res, 200, true, 'Job fetched', { job });
});

const updateJob = asyncHandler(async (req, res) => {
  const existing = await Job.findOne({ _id: req.params.id, recruiter: req.user._id });
  if (!existing) return sendError(res, 404, 'Job not found');

  const updates = pickJobFields(req.body);
  const job = await Job.findOneAndUpdate(
    { _id: req.params.id, recruiter: req.user._id },
    updates,
    { new: true, runValidators: true }
  );

  if (updates.status && updates.status !== existing.status) {
    try {
      await notifyJobStatusChange(req.user._id, job.title, updates.status, job._id, req.app.get('io'));
    } catch {
      // job saved; notification is best-effort
    }
  }

  sendResponse(res, 200, true, 'Job updated', { job });
});

const deleteJob = asyncHandler(async (req, res) => {
  const job = await Job.findOneAndDelete({ _id: req.params.id, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');
  sendResponse(res, 200, true, 'Job deleted');
});

const getMyApplications = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10 });

  const appQuery = { candidate: req.user._id };
  if (status) appQuery.status = status;

  let applications = await Application.find(appQuery).sort({ updatedAt: -1 });

  const jobIds = applications.map((a) => a.job);
  const jobs = await Job.find({ _id: { $in: jobIds } }).populate('recruiter', 'name email');
  const jobMap = Object.fromEntries(jobs.map((j) => [j._id.toString(), j]));

  const interviews = await Interview.find({
    candidate: req.user._id,
    job: { $in: jobIds },
  }).select('job status overallScore completedAt updatedAt');

  const offers = await Offer.find({
    candidate: req.user._id,
    job: { $in: jobIds },
  }).select('job status createdAt updatedAt salary');

  const interviewByJob = Object.fromEntries(
    interviews.map((i) => [i.job?.toString(), i])
  );
  const offerByJob = Object.fromEntries(
    offers.map((o) => [o.job?.toString(), o])
  );

  const candidateSkills = await getCandidateSkills(req.user._id, Resume, Profile);

  let list = applications.map((app) => {
    const job = jobMap[app.job.toString()];
    const interview = interviewByJob[app.job.toString()];
    const offer = offerByJob[app.job.toString()];
    let appStatus = app.status;
    if (appStatus === 'applied' && interview?.status === 'completed') appStatus = 'interviewed';
    const skillGap = job ? analyzeSkillGap(job, candidateSkills) : null;
    return {
      _id: app._id,
      status: appStatus,
      matchScore: app.matchScore,
      skillGap,
      appliedAt: app.createdAt,
      updatedAt: app.updatedAt,
      job: job
        ? {
            _id: job._id,
            title: job.title,
            role: job.role,
            location: job.location,
            status: job.status,
            recruiter: job.recruiter,
          }
        : null,
      interview: interview
        ? {
            _id: interview._id,
            status: interview.status,
            overallScore: interview.overallScore,
            completedAt: interview.completedAt,
            updatedAt: interview.updatedAt,
          }
        : null,
      offer: offer
        ? {
            _id: offer._id,
            status: offer.status,
            salary: offer.salary,
            createdAt: offer.createdAt,
          }
        : null,
      timeline: buildApplicationTimeline(
        { ...app.toObject(), status: appStatus },
        interview,
        offer
      ),
    };
  });

  if (search) {
    const term = search.toLowerCase();
    list = list.filter(
      (a) =>
        a.job?.title?.toLowerCase().includes(term) ||
        a.job?.role?.toLowerCase().includes(term)
    );
  }

  const total = list.length;
  const paginated = list.slice(skip, skip + limit);

  sendResponse(res, 200, true, 'Applications fetched', {
    applications: paginated,
    pagination: paginationMeta(page, limit, total),
  });
});

const applyToJob = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) return sendError(res, 404, 'Job not found');

  if (job.status !== 'active') {
    return sendError(res, 400, 'This job is no longer accepting applications');
  }

  const alreadyApplied = job.applicants.some((id) => id.toString() === req.user._id.toString());
  if (alreadyApplied) {
    return sendError(res, 400, 'Already applied');
  }

  job.applicants.push(req.user._id);
  await job.save();

  const candidateSkills = await getCandidateSkills(req.user._id, Resume, Profile);
  const gap = analyzeSkillGap(job, candidateSkills);
  const matchScore = gap.matchScore;

  await Application.findOneAndUpdate(
    { job: job._id, candidate: req.user._id },
    { recruiter: job.recruiter, status: 'applied', matchScore },
    { upsert: true, new: true }
  );

  const io = req.app.get('io');
  const application = await Application.findOne({ job: job._id, candidate: req.user._id });

  try {
    await notifyJobApplication(
      job.recruiter,
      req.user.name,
      job.title,
      req.user._id,
      job._id,
      io
    );
    await notifyApplicationSubmitted(req.user._id, job.title, job._id, io);

    if (matchScore >= 70 && application && !application.interviewInviteSent) {
      await notifyInterviewInvite(req.user._id, job.title, job._id, matchScore, io);
      application.interviewInviteSent = true;
      await application.save();
    }
  } catch {
    // application saved; notification is best-effort
  }

  let emailSent = false;
  try {
    const emailResult = await sendApplicationReceivedEmail({
      recruiterId: job.recruiter,
      candidateId: req.user._id,
      jobId: job._id,
    });
    emailSent = emailResult?.sent === true;
    console.log(`[email] application_received → ${req.user.email}`, emailResult);
  } catch (err) {
    console.error('[email] application_received failed:', err.message);
  }

  await logAudit(req.user._id, 'application.submit', {
    targetType: 'Job',
    targetId: job._id,
    details: { matchScore, emailSent },
  });

  sendResponse(res, 200, true, 'Application submitted', {
    job,
    matchScore,
    skillGap: {
      matchedSkills: gap.matchedSkills,
      missingSkills: gap.missingSkills,
      summary: gap.summary,
      breakdown: gap.breakdown,
      tips: gap.tips,
    },
    interviewInviteSent: matchScore >= 70,
    emailSent,
  });
});

const getCandidates = asyncHandler(async (req, res) => {
  const { search, skills, jobId, sort = 'score' } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12 });

  let jobInfo = null;
  const userQuery = { role: 'candidate', isActive: true };

  if (req.user.role === 'recruiter' && !jobId) {
    const jobs = await Job.find({ recruiter: req.user._id }).select('applicants');
    const applicantIds = [...new Set(jobs.flatMap((j) => j.applicants.map(String)))];

    if (!applicantIds.length) {
      return sendResponse(res, 200, true, 'Candidates fetched', {
        candidates: [],
        job: null,
        pagination: paginationMeta(page, limit, 0),
      });
    }

    userQuery._id = { $in: applicantIds };
  }

  if (jobId) {
    const job = await Job.findOne({ _id: jobId, recruiter: req.user._id });
    if (!job) return sendError(res, 404, 'Job not found');

    jobInfo = { _id: job._id, title: job.title, role: job.role };

    if (!job.applicants.length) {
      return sendResponse(res, 200, true, 'Candidates fetched', {
        candidates: [],
        job: jobInfo,
        pagination: paginationMeta(page, limit, 0),
      });
    }

    userQuery._id = { $in: job.applicants };
  }

  if (skills) {
    const skillFilter = skills.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const profileQuery = userQuery._id ? { user: userQuery._id } : {};
    const profiles = await Profile.find(profileQuery).select('user skills');
    const matchingIds = profiles
      .filter((p) => {
        const userSkills = (p.skills || []).map((s) => s.toLowerCase());
        return skillFilter.some((s) => userSkills.some((us) => us.includes(s)));
      })
      .map((p) => p.user.toString());

    if (!matchingIds.length) {
      return sendResponse(res, 200, true, 'Candidates fetched', {
        candidates: [],
        job: jobInfo,
        pagination: paginationMeta(page, limit, 0),
      });
    }

    if (userQuery._id) {
      const existing = userQuery._id.$in.map(String);
      userQuery._id = { $in: existing.filter((id) => matchingIds.includes(id)) };
    } else {
      userQuery._id = { $in: matchingIds };
    }
  }

  if (search) {
    userQuery.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const total = await User.countDocuments(userQuery);
  const users = await User.find(userQuery)
    .select('name email avatar createdAt')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const candidates = await Promise.all(
    users.map(async (user) => {
      const profile = await Profile.findOne({ user: user._id });
      const interviews = await Interview.find({ candidate: user._id, status: 'completed' });
      const avgScore = interviews.length
        ? interviews.reduce((sum, i) => sum + i.overallScore, 0) / interviews.length
        : 0;

      return {
        ...user.toObject(),
        profile,
        interviewCount: interviews.length,
        averageScore: Math.round(avgScore),
      };
    })
  );

  if (sort === 'score') {
    candidates.sort((a, b) => (b.averageScore || 0) - (a.averageScore || 0));
  } else if (sort === 'name') {
    candidates.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }

  sendResponse(res, 200, true, 'Candidates fetched', {
    candidates,
    job: jobInfo,
    pagination: paginationMeta(page, limit, total),
  });
});

const getJobApplicants = asyncHandler(async (req, res) => {
  const { search, status, stage } = req.query;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10 });

  const job = await Job.findOne({ _id: req.params.id, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const jobInfo = {
    _id: job._id,
    title: job.title,
    role: job.role,
    questionMode: job.questionMode,
    customQuestionRatio: job.customQuestionRatio,
  };

  if (!job.applicants.length) {
    return sendResponse(res, 200, true, 'Applicants fetched', {
      job: jobInfo,
      candidates: [],
      pagination: paginationMeta(page, limit, 0),
    });
  }

  const appQuery = { job: job._id };
  if (status) appQuery.status = status;
  if (stage) appQuery.stage = stage;

  if (search) {
    const matchingUsers = await User.find({
      _id: { $in: job.applicants },
      role: 'candidate',
      $or: [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ],
    }).select('_id');
    appQuery.candidate = { $in: matchingUsers.map((u) => u._id) };
  }

  const total = await Application.countDocuments(appQuery);
  const applications = await Application.find(appQuery)
    .sort({ matchScore: -1, updatedAt: -1 })
    .skip(skip)
    .limit(limit);

  const candidateIds = applications.map((a) => a.candidate);
  const users = await User.find({ _id: { $in: candidateIds }, role: 'candidate' })
    .select('name email avatar createdAt');
  const userMap = Object.fromEntries(users.map((u) => [u._id.toString(), u]));

  const candidates = await Promise.all(
    applications.map(async (app) => {
      const user = userMap[app.candidate.toString()];
      if (!user) return null;
      return enrichApplicant(user, job, app);
    })
  );

  const enriched = candidates.filter(Boolean);
  enriched.sort((a, b) => (b.hireScore || 0) - (a.hireScore || 0));

  sendResponse(res, 200, true, 'Applicants fetched', {
    job: jobInfo,
    candidates: enriched,
    pagination: paginationMeta(page, limit, total),
  });
});

const getSkillPreview = asyncHandler(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) return sendError(res, 404, 'Job not found');
  if (job.status !== 'active') return sendError(res, 400, 'Job is not open');

  const candidateSkills = await getCandidateSkills(req.user._id, Resume, Profile);
  const gap = analyzeSkillGap(job, candidateSkills);

  sendResponse(res, 200, true, 'Skill preview fetched', {
    job: { _id: job._id, title: job.title, role: job.role, skills: job.skills },
    ...gap,
  });
});

const getJobPipeline = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const [users, applications] = await Promise.all([
    User.find({ _id: { $in: job.applicants }, role: 'candidate' }).select('name email avatar createdAt'),
    Application.find({ job: job._id }),
  ]);

  const appByCandidate = Object.fromEntries(
    applications.map((a) => [a.candidate.toString(), a])
  );

  const enriched = await Promise.all(
    users.map((user) => enrichApplicant(user, job, appByCandidate[user._id.toString()]))
  );

  const pipeline = { applied: [], interviewed: [], shortlisted: [], rejected: [] };
  for (const c of enriched) {
    const stage = c.pipelineStage || 'applied';
    if (pipeline[stage]) pipeline[stage].push(c);
    else pipeline.applied.push(c);
  }

  for (const stage of PIPELINE_STAGES) {
    pipeline[stage].sort((a, b) => (b.hireScore || 0) - (a.hireScore || 0));
  }

  sendResponse(res, 200, true, 'Pipeline fetched', {
    job: { _id: job._id, title: job.title, role: job.role },
    pipeline,
  });
});

const updateApplicant = asyncHandler(async (req, res) => {
  const { candidateId, status, stage, notes } = req.body;
  if (!candidateId) return sendError(res, 400, 'candidateId is required');

  const job = await Job.findOne({ _id: req.params.jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  if (!job.applicants.some((id) => id.toString() === String(candidateId))) {
    return sendError(res, 404, 'Applicant not found for this job');
  }

  const updates = { recruiter: job.recruiter };
  const newStatus = stage || status;
  if (newStatus) {
    if (!PIPELINE_STAGES.includes(newStatus)) {
      return sendError(res, 400, `Status must be one of: ${PIPELINE_STAGES.join(', ')}`);
    }
    updates.status = newStatus;
  }
  if (notes !== undefined) updates.recruiterNotes = notes || '';

  const application = await Application.findOneAndUpdate(
    { job: job._id, candidate: candidateId },
    updates,
    { upsert: true, new: true }
  );

  const io = req.app.get('io');
  let emailSent = false;
  if (newStatus && ['shortlisted', 'rejected', 'interviewed'].includes(newStatus)) {
    try {
      await notifyApplicationStatusUpdate(candidateId, job.title, newStatus, job._id, io);
      const emailResult = await sendStatusChangeEmail({
        recruiterId: job.recruiter,
        candidateId,
        jobId: job._id,
        status: newStatus,
      });
      emailSent = emailResult?.sent === true;
    } catch (err) {
      console.error('[email] status change failed:', err.message);
    }
  }

  await logAudit(req.user._id, 'applicant.update', {
    targetType: 'Application',
    targetId: application._id,
    details: { candidateId, status: newStatus, emailSent },
  });

  sendResponse(res, 200, true, 'Applicant updated', { application, emailSent });
});

const updatePipelineStage = asyncHandler(async (req, res) => {
  const { stage } = req.body;
  if (!PIPELINE_STAGES.includes(stage)) {
    return sendError(res, 400, `Stage must be one of: ${PIPELINE_STAGES.join(', ')}`);
  }

  const job = await Job.findOne({ _id: req.params.jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const candidateId = req.params.candidateId;
  if (!job.applicants.some((id) => id.toString() === candidateId)) {
    return sendError(res, 404, 'Applicant not found for this job');
  }

  const application = await Application.findOneAndUpdate(
    { job: job._id, candidate: candidateId },
    { status: stage, recruiter: job.recruiter },
    { upsert: true, new: true }
  );

  const io = req.app.get('io');
  if (['shortlisted', 'rejected', 'interviewed'].includes(stage)) {
    try {
      await notifyApplicationStatusUpdate(candidateId, job.title, stage, job._id, io);
      await sendStatusChangeEmail({
        recruiterId: job.recruiter,
        candidateId,
        jobId: job._id,
        status: stage,
      });
    } catch {
      // saved
    }
  }

  await logAudit(req.user._id, 'applicant.pipeline', {
    targetType: 'Application',
    targetId: application._id,
    details: { candidateId, stage },
  });

  sendResponse(res, 200, true, 'Pipeline stage updated', { application });
});

const updateApplicantNotes = asyncHandler(async (req, res) => {
  const { notes } = req.body;
  const job = await Job.findOne({ _id: req.params.jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const candidateId = req.params.candidateId;
  if (!job.applicants.some((id) => id.toString() === candidateId)) {
    return sendError(res, 404, 'Applicant not found for this job');
  }

  const application = await Application.findOneAndUpdate(
    { job: job._id, candidate: candidateId },
    { recruiterNotes: notes || '', recruiter: job.recruiter },
    { upsert: true, new: true }
  );

  sendResponse(res, 200, true, 'Notes saved', { application });
});

const getJobAnalytics = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const applications = await Application.find({ job: job._id });
  const totalApplications = applications.length;

  const counts = { applied: 0, interviewed: 0, shortlisted: 0, rejected: 0 };
  let matchSum = 0;

  for (const app of applications) {
    counts[app.status] = (counts[app.status] || 0) + 1;
    matchSum += app.matchScore || 0;
  }

  const jobInterviews = await Interview.find({
    job: job._id,
    status: 'completed',
  });
  const avgInterviewScore = jobInterviews.length
    ? Math.round(jobInterviews.reduce((s, i) => s + i.overallScore, 0) / jobInterviews.length)
    : 0;

  const interviewedCount = counts.interviewed + counts.shortlisted;
  const conversionRate = totalApplications
    ? Math.round((interviewedCount / totalApplications) * 100)
    : 0;
  const hireRate = totalApplications
    ? Math.round((counts.shortlisted / totalApplications) * 100)
    : 0;

  sendResponse(res, 200, true, 'Job analytics fetched', {
    job: { _id: job._id, title: job.title, role: job.role },
    analytics: {
      totalApplications,
      applied: counts.applied,
      interviewed: counts.interviewed,
      shortlisted: counts.shortlisted,
      rejected: counts.rejected,
      interviewsCompleted: jobInterviews.length,
      avgMatchScore: totalApplications ? Math.round(matchSum / totalApplications) : 0,
      avgInterviewScore,
      conversionRate,
      hireRate,
    },
  });
});

const compareCandidates = asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const ids = (req.query.candidateIds || '').split(',').filter(Boolean);
  if (ids.length < 2 || ids.length > 2) {
    return sendError(res, 400, 'Provide exactly 2 candidate IDs via candidateIds=id1,id2');
  }

  const users = await User.find({ _id: { $in: ids }, role: 'candidate' });
  if (users.length !== 2) return sendError(res, 404, 'One or more candidates not found');

  for (const id of ids) {
    if (!job.applicants.some((a) => a.toString() === id)) {
      return sendError(res, 400, 'Both candidates must have applied to this job');
    }
  }

  const applications = await Application.find({ job: job._id, candidate: { $in: ids } });
  const appByCandidate = Object.fromEntries(
    applications.map((a) => [a.candidate.toString(), a])
  );

  const candidates = await Promise.all(
    users.map((user) => enrichApplicant(user, job, appByCandidate[user._id.toString()]))
  );

  sendResponse(res, 200, true, 'Comparison fetched', {
    job: { _id: job._id, title: job.title, role: job.role },
    candidates,
  });
});

const updateApplicantStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const allowed = ['applied', 'interviewed', 'shortlisted', 'rejected'];
  if (!allowed.includes(status)) {
    return sendError(res, 400, 'Invalid status');
  }

  const job = await Job.findOne({ _id: req.params.jobId, recruiter: req.user._id });
  if (!job) return sendError(res, 404, 'Job not found');

  const candidateId = req.params.candidateId;
  if (!job.applicants.some((id) => id.toString() === candidateId)) {
    return sendError(res, 404, 'Applicant not found for this job');
  }

  const application = await Application.findOneAndUpdate(
    { job: job._id, candidate: candidateId },
    { status, recruiter: job.recruiter },
    { upsert: true, new: true }
  );

  const io = req.app.get('io');
  if (status === 'shortlisted' || status === 'rejected') {
    try {
      await notifyApplicationStatusUpdate(candidateId, job.title, status, job._id, io);
      await sendStatusChangeEmail({
        recruiterId: job.recruiter,
        candidateId,
        jobId: job._id,
        status,
      });
    } catch {
      // status saved; notification is best-effort
    }
  }

  await logAudit(req.user._id, 'applicant.status', {
    targetType: 'Application',
    targetId: application._id,
    details: { candidateId, status },
  });

  sendResponse(res, 200, true, 'Applicant status updated', { application });
});

const getCandidateDetails = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');
  if (!user || user.role !== 'candidate') return sendError(res, 404, 'Candidate not found');

  if (req.user.role === 'recruiter') {
    const jobs = await Job.find({ recruiter: req.user._id, applicants: user._id });
    if (!jobs.length) return sendError(res, 403, 'This candidate has not applied to your jobs');
  }

  const profile = await Profile.findOne({ user: user._id });
  const interviews = await Interview.find({ candidate: user._id })
    .populate('resume')
    .sort({ createdAt: -1 });

  sendResponse(res, 200, true, 'Candidate details fetched', {
    candidate: user,
    profile,
    interviews,
  });
});

module.exports = {
  createJob,
  getJobs,
  getJob,
  updateJob,
  deleteJob,
  getMyApplications,
  applyToJob,
  getSkillPreview,
  getCandidates,
  getJobApplicants,
  getJobPipeline,
  getJobAnalytics,
  compareCandidates,
  getCandidateDetails,
  updateApplicantStatus,
  updateApplicant,
  updatePipelineStage,
  updateApplicantNotes,
};
