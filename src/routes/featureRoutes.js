const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { getOffers, createOffer, respondToOffer } = require('../controllers/offerController');
const { getThreads, getMessages, sendMessage } = require('../controllers/messageController');
const { getMyCompany, upsertCompany } = require('../controllers/companyController');
const { getTemplates, createTemplate, deleteTemplate, createJobFromTemplate } = require('../controllers/jobTemplateController');
const { bulkUpdateApplicants, updateScorecard } = require('../controllers/bulkController');
const { exportApplicantsCsv, exportInterviewsCsv } = require('../controllers/exportController');
const { getTemplates: getEmailTemplates, upsertTemplate: upsertEmailTemplate } = require('../controllers/emailTemplateController');
const { getQuestionSets, upsertQuestionSet } = require('../controllers/questionSetController');
const { getAuditLogs } = require('../controllers/auditLogController');
const {
  getPrepHub,
  getPracticeAnalytics,
  getSkillProgress,
  updatePublicSlug,
  getProctoringDashboard,
  updateCalendarSync,
} = require('../controllers/featureController');

const router = express.Router();

router.use(protect);

// Offers
router.get('/offers', getOffers);
router.post('/offers', authorize('recruiter'), createOffer);
router.put('/offers/:id/respond', authorize('candidate'), respondToOffer);

// Messaging
router.get('/messages/threads', getThreads);
router.get('/messages', getMessages);
router.post('/messages', sendMessage);

// Company
router.get('/company', authorize('recruiter'), getMyCompany);
router.put('/company', authorize('recruiter'), upsertCompany);

// Job templates
router.get('/job-templates', authorize('recruiter'), getTemplates);
router.post('/job-templates', authorize('recruiter'), createTemplate);
router.delete('/job-templates/:id', authorize('recruiter'), deleteTemplate);
router.post('/job-templates/:id/create-job', authorize('recruiter'), createJobFromTemplate);

// Bulk & scorecards
router.post('/bulk/applicants', authorize('recruiter'), bulkUpdateApplicants);
router.put('/scorecard', authorize('recruiter'), updateScorecard);

// Export
router.get('/export/applicants/:jobId', authorize('recruiter'), exportApplicantsCsv);
router.get('/export/interviews', authorize('recruiter'), exportInterviewsCsv);

// Email templates
router.get('/email-templates', authorize('recruiter'), getEmailTemplates);
router.put('/email-templates', authorize('recruiter'), upsertEmailTemplate);

// Question sets
router.get('/question-sets', authorize('recruiter'), getQuestionSets);
router.put('/question-sets', authorize('recruiter'), upsertQuestionSet);

// Candidate features
router.get('/prep-hub', authorize('candidate'), getPrepHub);
router.get('/practice-analytics', authorize('candidate'), getPracticeAnalytics);
router.get('/skill-progress', authorize('candidate'), getSkillProgress);
router.put('/portfolio/slug', authorize('candidate'), updatePublicSlug);

// Recruiter proctoring
router.get('/proctoring', authorize('recruiter'), getProctoringDashboard);

// Calendar sync (all roles)
router.put('/calendar-sync', updateCalendarSync);

// Admin audit
router.get('/audit-logs', authorize('admin'), getAuditLogs);

module.exports = router;
