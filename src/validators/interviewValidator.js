const { body } = require('express-validator');

const ROLES = [
  'React Developer',
  'Node.js Developer',
  'Full Stack Developer',
  'Frontend Developer',
  'Backend Developer',
];

const startInterviewRules = [
  body('role')
    .optional({ checkFalsy: true })
    .trim()
    .isIn(ROLES)
    .withMessage(`Role must be one of: ${ROLES.join(', ')}`),
  body('jobId')
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid job ID'),
  body('questionCount')
    .optional()
    .isInt({ min: 5, max: 20 })
    .withMessage('Question count must be between 5 and 20'),
  body().custom((_, { req }) => {
    if (!req.body.role && !req.body.jobId) {
      throw new Error('Role or job is required');
    }
    return true;
  }),
];

const submitAnswerRules = [
  body('questionId').notEmpty().withMessage('Question ID is required'),
  body('answerType')
    .optional()
    .isIn(['text', 'audio', 'video'])
    .withMessage('Answer type must be text, audio, or video'),
];

module.exports = { startInterviewRules, submitAnswerRules, INTERVIEW_ROLES: ROLES };
