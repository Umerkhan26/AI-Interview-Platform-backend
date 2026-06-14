const EmailTemplate = require('../models/EmailTemplate');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');

const DEFAULT_TEMPLATES = [
  {
    name: 'Application Received',
    type: 'application_received',
    subject: 'We received your application for {{jobTitle}}',
    body: 'Hi {{candidateName}},\n\nThank you for applying to {{jobTitle}}. We will review your profile and get back to you soon.\n\nBest regards,\n{{companyName}}',
  },
  {
    name: 'Interview Invite',
    type: 'interview_invite',
    subject: 'Interview invitation — {{jobTitle}}',
    body: 'Hi {{candidateName}},\n\nYou are invited to complete an AI interview for {{jobTitle}}. Please log in to your dashboard to begin.\n\n{{companyName}}',
  },
  {
    name: 'Rejection',
    type: 'rejection',
    subject: 'Update on your application — {{jobTitle}}',
    body: 'Hi {{candidateName}},\n\nThank you for your interest in {{jobTitle}}. After careful review, we will not be moving forward at this time.\n\nWe wish you the best.\n{{companyName}}',
  },
];

const getTemplates = asyncHandler(async (req, res) => {
  let templates = await EmailTemplate.find({ recruiter: req.user._id }).sort({ type: 1 });
  if (!templates.length) {
    templates = await EmailTemplate.insertMany(
      DEFAULT_TEMPLATES.map((t) => ({ ...t, recruiter: req.user._id, isDefault: true }))
    );
  }
  sendResponse(res, 200, true, 'Email templates fetched', { templates });
});

const upsertTemplate = asyncHandler(async (req, res) => {
  const { id, name, type, subject, body } = req.body;
  if (!name || !subject || !body) return sendError(res, 400, 'Name, subject, and body required');

  let template;
  if (id) {
    template = await EmailTemplate.findOneAndUpdate(
      { _id: id, recruiter: req.user._id },
      { name, type, subject, body },
      { new: true }
    );
  } else {
    template = await EmailTemplate.create({ recruiter: req.user._id, name, type, subject, body });
  }

  sendResponse(res, 200, true, 'Template saved', { template });
});

module.exports = { getTemplates, upsertTemplate };
