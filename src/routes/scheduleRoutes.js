const express = require('express');
const { createSchedule, getSchedules, updateSchedule } = require('../controllers/scheduleController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.post('/', authorize('recruiter'), createSchedule);
router.get('/', authorize('candidate', 'recruiter', 'admin'), getSchedules);
router.put('/:id', authorize('candidate', 'recruiter', 'admin'), updateSchedule);

module.exports = router;
