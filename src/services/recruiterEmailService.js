const EmailTemplate = require('../models/EmailTemplate');
const Company = require('../models/Company');
const User = require('../models/User');
const Job = require('../models/Job');
const { sendEmail } = require('./emailService');
const { buildCalendarInvite } = require('../utils/calendarIcs');
const { buildHiringEmailHtml, DEFAULT_HIRING_BODIES } = require('../utils/emailLayout');

const FALLBACK_TEMPLATES = {
  application_received: {
    subject: 'Application received — {{jobTitle}} at {{companyName}}',
    body: DEFAULT_HIRING_BODIES.application_received,
  },
  interview_invite: {
    subject: 'You\'re shortlisted — {{jobTitle}} at {{companyName}}',
    body: DEFAULT_HIRING_BODIES.interview_invite,
  },
  rejection: {
    subject: 'Update on your application — {{jobTitle}}',
    body: DEFAULT_HIRING_BODIES.rejection,
  },
  offer: {
    subject: 'Job offer — {{jobTitle}} at {{companyName}}',
    body: DEFAULT_HIRING_BODIES.offer,
  },
};

const renderTemplate = (text, vars) => {
  let out = String(text || '');
  Object.entries(vars).forEach(([key, value]) => {
    out = out.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value ?? '');
  });
  return out;
};

const getCompanyName = async (recruiterId) => {
  const company = await Company.findOne({ recruiter: recruiterId });
  return company?.name || 'Hiring Team';
};

const getTemplateForRecruiter = async (recruiterId, type) => {
  const template = await EmailTemplate.findOne({ recruiter: recruiterId, type });
  if (template) return template;
  const fallback = FALLBACK_TEMPLATES[type];
  if (!fallback) return null;
  return { subject: fallback.subject, body: fallback.body };
};

const statusToTemplateType = (status) => {
  if (status === 'rejected') return 'rejection';
  if (status === 'shortlisted' || status === 'interviewed') return 'interview_invite';
  return null;
};

const sendRecruiterTemplateEmail = async ({
  recruiterId,
  toEmail,
  type,
  vars = {},
  calendarInvite = null,
}) => {
  if (!toEmail) return { sent: false, reason: 'no_email' };

  const template = await getTemplateForRecruiter(recruiterId, type);
  if (!template) return { sent: false, reason: 'no_template' };

  const companyName = await getCompanyName(recruiterId);
  const mergedVars = { companyName, ...vars };
  const subject = renderTemplate(template.subject, mergedVars);
  const bodyText = renderTemplate(template.body, mergedVars);
  const html = buildHiringEmailHtml({
    type,
    subject,
    bodyText,
    companyName,
  });

  const mailOptions = { to: toEmail, subject, html, type };
  if (calendarInvite) {
    mailOptions.attachments = [{
      filename: 'interview-invite.ics',
      content: calendarInvite,
      contentType: 'text/calendar; charset=utf-8; method=REQUEST',
    }];
  }

  try {
    await sendEmail(mailOptions);
    return { sent: true };
  } catch (err) {
    console.error(`[email] ${type} failed for ${toEmail}:`, err.message);
    return { sent: false, reason: err.message };
  }
};

const sendApplicationReceivedEmail = async ({ recruiterId, candidateId, jobId }) => {
  const [candidate, job] = await Promise.all([
    User.findById(candidateId).select('name email calendarSyncEmail'),
    Job.findById(jobId).select('title'),
  ]);
  if (!candidate || !job) return { sent: false, reason: 'not_found' };

  const toEmail = candidate.calendarSyncEmail || candidate.email;
  console.log(`[email] application_received → ${toEmail} (candidate: ${candidate.name})`);

  return sendRecruiterTemplateEmail({
    recruiterId,
    toEmail,
    type: 'application_received',
    vars: {
      candidateName: candidate.name,
      jobTitle: job.title,
    },
  });
};

const sendStatusChangeEmail = async ({ recruiterId, candidateId, jobId, status }) => {
  const type = statusToTemplateType(status);
  if (!type) return { sent: false, reason: 'no_template_for_status' };

  const [candidate, job] = await Promise.all([
    User.findById(candidateId).select('name email calendarSyncEmail'),
    Job.findById(jobId).select('title'),
  ]);
  if (!candidate || !job) return { sent: false, reason: 'not_found' };

  const toEmail = candidate.calendarSyncEmail || candidate.email;
  console.log(`[email] ${type} (${status}) → ${toEmail}`);

  const scheduleDetails = (status === 'shortlisted' || status === 'interviewed')
    ? 'Next step: Log in to your candidate dashboard to view interview details and prepare for your AI interview.'
    : '';

  return sendRecruiterTemplateEmail({
    recruiterId,
    toEmail,
    type,
    vars: {
      candidateName: candidate.name,
      jobTitle: job.title,
      scheduleDetails,
    },
  });
};

const sendScheduleInviteEmail = async ({ schedule, recruiter, candidate, job }) => {
  const scheduledDate = new Date(schedule.scheduledAt);
  const endDate = new Date(scheduledDate.getTime() + (schedule.durationMinutes || 60) * 60 * 1000);
  const jobTitle = job?.title || 'Interview';
  const scheduleDetails = schedule.scheduledAt
    ? `Interview details:\n• Date & time: ${scheduledDate.toLocaleString()} (${schedule.timezone || 'UTC'})\n• Duration: ${schedule.durationMinutes || 60} minutes${schedule.notes ? `\n• Notes: ${schedule.notes}` : ''}`
    : '';

  const attendeeEmail = candidate.calendarSyncEmail || candidate.email;
  const calendarInvite = buildCalendarInvite({
    uid: `interview-${schedule._id}@ai-interview-platform`,
    title: `Interview — ${jobTitle}`,
    description: schedule.notes || `AI interview for ${jobTitle}`,
    start: scheduledDate,
    end: endDate,
    organizerEmail: recruiter.email,
    organizerName: recruiter.name,
    attendeeEmail,
    attendeeName: candidate.name,
  });

  return sendRecruiterTemplateEmail({
    recruiterId: recruiter._id,
    toEmail: attendeeEmail,
    type: 'interview_invite',
    vars: {
      candidateName: candidate.name,
      jobTitle,
      scheduleDetails,
    },
    calendarInvite,
  });
};

const sendOfferEmail = async ({ offer, job, candidate, recruiterId }) => {
  const offerDetails = [
    offer.salary ? `Salary: ${offer.salary}` : '',
    offer.startDate ? `Start date: ${new Date(offer.startDate).toLocaleDateString()}` : '',
    offer.message ? offer.message : '',
  ].filter(Boolean).join('\n');

  return sendRecruiterTemplateEmail({
    recruiterId,
    toEmail: candidate.calendarSyncEmail || candidate.email,
    type: 'offer',
    vars: {
      candidateName: candidate.name,
      jobTitle: job.title,
      offerDetails,
    },
  });
};

module.exports = {
  sendApplicationReceivedEmail,
  sendStatusChangeEmail,
  sendScheduleInviteEmail,
  sendOfferEmail,
  sendRecruiterTemplateEmail,
  renderTemplate,
  statusToTemplateType,
};
