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
    .trim()
    .notEmpty()
    .withMessage('Job role is required')
    .isIn(ROLES)
    .withMessage(`Role must be one of: ${ROLES.join(', ')}`),
  body('questionCount')
    .optional()
    .isInt({ min: 5, max: 20 })
    .withMessage('Question count must be between 5 and 20'),
];

const submitAnswerRules = [
  body('questionId').notEmpty().withMessage('Question ID is required'),
  body('answerType')
    .optional()
    .isIn(['text', 'audio', 'video'])
    .withMessage('Answer type must be text, audio, or video'),
];

module.exports = { startInterviewRules, submitAnswerRules, INTERVIEW_ROLES: ROLES };
