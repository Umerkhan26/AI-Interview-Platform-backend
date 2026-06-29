const express = require('express');
const { body } = require('express-validator');
const {
  startInterview,
  getInterviews,
  getInterview,
  getInterviewReplay,
  updateProgress,
  submitAnswer,
  processConversationTurn,
  completeInterview,
  retryReport,
  logProctoringEvent,
} = require('../controllers/interviewController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const upload = require('../middleware/upload');
const { startInterviewRules, submitAnswerRules } = require('../validators/interviewValidator');

const router = express.Router();

router.use(protect);

router.post('/start', authorize('candidate'), startInterviewRules, validate, startInterview);
router.get('/', getInterviews);
router.get('/:id/replay', getInterviewReplay);
router.get('/:id', getInterview);
router.put('/:id/progress', authorize('candidate'), updateProgress);
router.post('/:id/answer', authorize('candidate'), upload.single('recording'), submitAnswerRules, validate, submitAnswer);
router.post(
  '/:id/conversation',
  authorize('candidate'),
  [
    body('questionId').notEmpty().withMessage('Question ID is required'),
    body('userText').optional().isString().isLength({ max: 8000 }),
  ],
  validate,
  processConversationTurn
);
router.post('/:id/complete', authorize('candidate'), completeInterview);
router.post('/:id/retry-report', authorize('candidate'), retryReport);
router.post('/:id/proctoring', authorize('candidate'), logProctoringEvent);

module.exports = router;
