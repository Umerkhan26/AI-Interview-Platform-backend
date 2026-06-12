const express = require('express');
const { getReport, getMyReports, getLearningRoadmap, getRecommendedSkillsHandler } = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/my', authorize('candidate'), getMyReports);
router.get('/recommended-skills', authorize('candidate'), getRecommendedSkillsHandler);
router.get('/:interviewId', getReport);
router.get('/:interviewId/roadmap', authorize('candidate'), getLearningRoadmap);

module.exports = router;
