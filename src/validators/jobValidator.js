const { body } = require('express-validator');
const { INTERVIEW_ROLES: JOB_ROLES } = require('../config/roles');

const roleRule = body('role')
  .trim()
  .notEmpty()
  .withMessage('Role is required')
  .isIn(JOB_ROLES)
  .withMessage(`Invalid role. Must be one of the supported tracks (e.g. AI Engineer, React Developer).`);

const jobFields = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ min: 3, max: 120 }),
  body('description').trim().isLength({ min: 20, max: 5000 }).withMessage('Description must be 20–5000 characters'),
  roleRule,
  body('skills').optional().isArray().withMessage('Skills must be an array'),
  body('experienceLevel').optional().isIn(['entry', 'mid', 'senior', 'lead']),
  body('location').optional().trim().isLength({ min: 2, max: 100 }),
  body('salary').optional().trim().isLength({ max: 50 }),
  body('status').optional().isIn(['active', 'closed', 'draft']),
  body('questionMode').optional().isIn(['gemini_only', 'custom_only', 'mixed']),
  body('customQuestionRatio').optional().isInt({ min: 10, max: 80 }),
];

const createJobRules = jobFields;

const updateJobRules = [
  body('title').optional().trim().notEmpty().isLength({ min: 3, max: 120 }),
  body('description').optional().trim().isLength({ min: 20, max: 5000 }),
  body('role').optional().trim().isIn(JOB_ROLES).withMessage('Invalid role'),
  body('skills').optional().isArray(),
  body('experienceLevel').optional().isIn(['entry', 'mid', 'senior', 'lead']),
  body('location').optional().trim().isLength({ min: 2, max: 100 }),
  body('salary').optional().trim().isLength({ max: 50 }),
  body('status').optional().isIn(['active', 'closed', 'draft']),
  body('questionMode').optional().isIn(['gemini_only', 'custom_only', 'mixed']),
  body('customQuestionRatio').optional().isInt({ min: 10, max: 80 }),
];

module.exports = { createJobRules, updateJobRules };
