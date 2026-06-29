const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const {
  getAdminJobs,
  getAdminPeople,
  exportAdminPeopleCsv,
  getAdminAnalytics,
  getAdminSystemHealth,
  moderateAdminJob,
  deleteAdminJob,
  getEmailLogs,
  exportUserData,
} = require('../controllers/adminController');
const {
  getAllAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
} = require('../controllers/announcementController');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/jobs', getAdminJobs);
router.patch('/jobs/:id/moderate', moderateAdminJob);
router.delete('/jobs/:id', deleteAdminJob);
router.get('/people', getAdminPeople);
router.get('/people/export', exportAdminPeopleCsv);
router.get('/analytics', getAdminAnalytics);
router.get('/health', getAdminSystemHealth);
router.get('/email-logs', getEmailLogs);
router.get('/users/:userId/export', exportUserData);

router.get('/announcements', getAllAnnouncements);
router.post('/announcements', createAnnouncement);
router.put('/announcements/:id', updateAnnouncement);
router.delete('/announcements/:id', deleteAnnouncement);

module.exports = router;
