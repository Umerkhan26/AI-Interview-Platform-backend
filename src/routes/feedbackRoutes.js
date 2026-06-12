const express = require('express');
const {
  submitFeedback,
  getInterviewFeedback,
  getMyFeedback,
} = require('../controllers/feedbackController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/mine', getMyFeedback);
router.get('/interview/:interviewId', getInterviewFeedback);
router.post('/', submitFeedback);

module.exports = router;
