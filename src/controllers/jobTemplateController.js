const JobTemplate = require('../models/JobTemplate');
const Job = require('../models/Job');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { INTERVIEW_ROLES: JOB_ROLES } = require('../config/roles');

const buildJobDescription = (template) => {
  const desc = String(template.description || '').trim();
  if (desc.length >= 20) return desc;

  const skills = (template.skills || []).filter(Boolean).join(', ');
  const parts = [
    `We are hiring a ${template.role} for the role of ${template.title}.`,
    skills ? `Required skills include ${skills}.` : '',
    template.location ? `Location: ${template.location}.` : '',
    template.salary ? `Compensation: ${template.salary}.` : '',
    'Qualified candidates will complete an AI interview as part of the hiring process.',
  ];

  return parts.filter(Boolean).join(' ');
};

const getTemplates = asyncHandler(async (req, res) => {
  const templates = await JobTemplate.find({ recruiter: req.user._id }).sort({ updatedAt: -1 });
  sendResponse(res, 200, true, 'Templates fetched', { templates });
});

const createTemplate = asyncHandler(async (req, res) => {
  const { name, title, role, description, skills, experienceLevel, location, salary } = req.body;

  if (!name?.trim() || !title?.trim()) {
    return sendError(res, 400, 'Template name and job title are required');
  }
  if (!JOB_ROLES.includes(role)) {
    return sendError(res, 400, 'Invalid role for job template');
  }

  const template = await JobTemplate.create({
    name: name.trim(),
    title: title.trim(),
    role,
    description: description?.trim() || '',
    skills: Array.isArray(skills) ? skills : [],
    experienceLevel: experienceLevel || 'mid',
    location: location?.trim() || 'Remote',
    salary: salary?.trim() || '',
    recruiter: req.user._id,
  });

  sendResponse(res, 201, true, 'Template created', { template });
});

const deleteTemplate = asyncHandler(async (req, res) => {
  const template = await JobTemplate.findOneAndDelete({ _id: req.params.id, recruiter: req.user._id });
  if (!template) return sendError(res, 404, 'Template not found');
  sendResponse(res, 200, true, 'Template deleted');
});

const createJobFromTemplate = asyncHandler(async (req, res) => {
  const template = await JobTemplate.findOne({ _id: req.params.id, recruiter: req.user._id });
  if (!template) return sendError(res, 404, 'Template not found');

  if (!JOB_ROLES.includes(template.role)) {
    return sendError(res, 400, `Template role "${template.role}" is not valid. Edit the template and pick a supported role.`);
  }

  const job = await Job.create({
    recruiter: req.user._id,
    title: template.title,
    description: buildJobDescription(template),
    role: template.role,
    skills: template.skills || [],
    experienceLevel: template.experienceLevel || 'mid',
    location: template.location || 'Remote',
    salary: template.salary || '',
    status: 'active',
  });

  sendResponse(res, 201, true, 'Job created from template', { job });
});

module.exports = { getTemplates, createTemplate, deleteTemplate, createJobFromTemplate };
