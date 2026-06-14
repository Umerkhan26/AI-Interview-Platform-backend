const JobTemplate = require('../models/JobTemplate');
const Job = require('../models/Job');
const { sendResponse, sendError } = require('../utils/apiResponse');
const asyncHandler = require('../utils/asyncHandler');

const getTemplates = asyncHandler(async (req, res) => {
  const templates = await JobTemplate.find({ recruiter: req.user._id }).sort({ updatedAt: -1 });
  sendResponse(res, 200, true, 'Templates fetched', { templates });
});

const createTemplate = asyncHandler(async (req, res) => {
  const template = await JobTemplate.create({ ...req.body, recruiter: req.user._id });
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

  const job = await Job.create({
    recruiter: req.user._id,
    title: template.title,
    description: template.description,
    role: template.role,
    skills: template.skills,
    experienceLevel: template.experienceLevel,
    location: template.location,
    salary: template.salary,
    status: 'active',
  });

  sendResponse(res, 201, true, 'Job created from template', { job });
});

module.exports = { getTemplates, createTemplate, deleteTemplate, createJobFromTemplate };
