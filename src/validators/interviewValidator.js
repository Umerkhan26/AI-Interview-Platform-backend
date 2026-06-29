const { body } = require('express-validator');
const { INTERVIEW_ROLES: ROLES } = require('../config/roles');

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
    .isIn(['text', 'audio', 'video', 'voice'])
    .withMessage('Answer type must be text, audio, video, or voice'),
];

module.exports = { startInterviewRules, submitAnswerRules, INTERVIEW_ROLES: ROLES };
