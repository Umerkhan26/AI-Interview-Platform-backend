const express = require('express');
const {
  startInterview,
  getInterviews,
  getInterview,
  getInterviewReplay,
  updateProgress,
  submitAnswer,
  completeInterview,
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
router.post('/:id/complete', authorize('candidate'), completeInterview);
router.post('/:id/proctoring', authorize('candidate'), logProctoringEvent);

module.exports = router;
