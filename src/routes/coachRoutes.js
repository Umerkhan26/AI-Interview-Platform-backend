const express = require('express');
const { body } = require('express-validator');
const { getOrCreateSession, sendMessage } = require('../controllers/coachController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(protect);
router.use(authorize('candidate'));

router.get('/interviews/:interviewId/session', getOrCreateSession);

router.post(
  '/interviews/:interviewId/messages',
  [
    body('message').trim().notEmpty().withMessage('Message is required').isLength({ max: 2000 }),
    body('questionId').optional().isMongoId(),
  ],
  validate,
  sendMessage
);

module.exports = router;
