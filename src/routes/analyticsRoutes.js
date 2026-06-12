const express = require('express');
const {
  getCandidateDashboard,
  getRecruiterDashboard,
  getAdminDashboard,
  getRecruiterAnalytics,
} = require('../controllers/analyticsController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/candidate/dashboard', authorize('candidate'), getCandidateDashboard);
router.get('/recruiter/dashboard', authorize('recruiter'), getRecruiterDashboard);
router.get('/recruiter/analytics', authorize('recruiter'), getRecruiterAnalytics);
router.get('/admin/dashboard', authorize('admin'), getAdminDashboard);

module.exports = router;
