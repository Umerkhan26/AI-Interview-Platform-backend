const EmailTemplate = require('../models/EmailTemplate');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { DEFAULT_HIRING_BODIES } = require('../utils/emailLayout');

const DEFAULT_TEMPLATES = [
  {
    name: 'Application Received',
    type: 'application_received',
    subject: 'Application received — {{jobTitle}} at {{companyName}}',
    body: DEFAULT_HIRING_BODIES.application_received,
  },
  {
    name: 'Interview Invite',
    type: 'interview_invite',
    subject: 'You\'re shortlisted — {{jobTitle}} at {{companyName}}',
    body: DEFAULT_HIRING_BODIES.interview_invite,
  },
  {
    name: 'Rejection',
    type: 'rejection',
    subject: 'Update on your application — {{jobTitle}}',
    body: DEFAULT_HIRING_BODIES.rejection,
  },
  {
    name: 'Job Offer',
    type: 'offer',
    subject: 'Job offer — {{jobTitle}} at {{companyName}}',
    body: DEFAULT_HIRING_BODIES.offer,
  },
];

const getTemplates = asyncHandler(async (req, res) => {
  let templates = await EmailTemplate.find({ recruiter: req.user._id }).sort({ type: 1 });
  if (!templates.length) {
    templates = await EmailTemplate.insertMany(
      DEFAULT_TEMPLATES.map((t) => ({ ...t, recruiter: req.user._id, isDefault: true }))
    );
  } else {
    await Promise.all(
      DEFAULT_TEMPLATES.map(async (def) => {
        const existing = templates.find((t) => t.type === def.type && t.isDefault);
        if (!existing) return;
        if (existing.subject !== def.subject || existing.body !== def.body || existing.name !== def.name) {
          await EmailTemplate.updateOne(
            { _id: existing._id },
            { subject: def.subject, body: def.body, name: def.name }
          );
        }
      })
    );
    templates = await EmailTemplate.find({ recruiter: req.user._id }).sort({ type: 1 });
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
