const { body } = require('express-validator');

const JOB_ROLES = [
  'React Developer',
  'Node.js Developer',
  'Full Stack Developer',
  'Frontend Developer',
  'Backend Developer',
];

const jobFields = [
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ min: 3, max: 120 }),
  body('description').trim().isLength({ min: 20, max: 5000 }).withMessage('Description must be 20–5000 characters'),
  body('role').isIn(JOB_ROLES).withMessage('Invalid role'),
  body('skills').optional().isArray().withMessage('Skills must be an array'),
  body('experienceLevel').optional().isIn(['entry', 'mid', 'senior', 'lead']),
  body('location').optional().trim().isLength({ min: 2, max: 100 }),
  body('salary').optional().trim().isLength({ max: 50 }),
  body('status').optional().isIn(['active', 'closed', 'draft']),
];

const createJobRules = jobFields;

const updateJobRules = [
  body('title').optional().trim().notEmpty().isLength({ min: 3, max: 120 }),
  body('description').optional().trim().isLength({ min: 20, max: 5000 }),
  body('role').optional().isIn(JOB_ROLES),
  body('skills').optional().isArray(),
  body('experienceLevel').optional().isIn(['entry', 'mid', 'senior', 'lead']),
  body('location').optional().trim().isLength({ min: 2, max: 100 }),
  body('salary').optional().trim().isLength({ max: 50 }),
  body('status').optional().isIn(['active', 'closed', 'draft']),
];

module.exports = { createJobRules, updateJobRules };
