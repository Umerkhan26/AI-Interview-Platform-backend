const express = require('express');
const {
  createJob,
  getJobs,
  getJob,
  updateJob,
  deleteJob,
  getMyApplications,
  applyToJob,
  getSkillPreview,
  getCandidates,
  getJobApplicants,
  getJobPipeline,
  getJobAnalytics,
  compareCandidates,
  getCandidateDetails,
  updateApplicantStatus,
  updateApplicant,
  updatePipelineStage,
  updateApplicantNotes,
} = require('../controllers/jobController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createJobRules, updateJobRules } = require('../validators/jobValidator');

const router = express.Router();

router.use(protect);

router.get('/my-applications', authorize('candidate'), getMyApplications);
router.get('/candidates', authorize('recruiter', 'admin'), getCandidates);
router.get('/candidates/:id', authorize('recruiter', 'admin'), getCandidateDetails);
router.get('/applicants/:id', authorize('recruiter', 'admin'), getJobApplicants);
router.get('/:id/skill-preview', authorize('candidate'), getSkillPreview);
router.get('/:id/pipeline', authorize('recruiter', 'admin'), getJobPipeline);
router.get('/:id/analytics', authorize('recruiter', 'admin'), getJobAnalytics);
router.get('/:jobId/compare', authorize('recruiter', 'admin'), compareCandidates);

router.route('/')
  .get(getJobs)
  .post(authorize('recruiter'), createJobRules, validate, createJob);

router.route('/:id')
  .get(getJob)
  .put(authorize('recruiter'), updateJobRules, validate, updateJob)
  .delete(authorize('recruiter'), deleteJob);

router.post('/:id/apply', authorize('candidate'), applyToJob);
router.put('/:jobId/applicants', authorize('recruiter'), updateApplicant);
router.put('/:jobId/applicants/:candidateId/status', authorize('recruiter'), updateApplicantStatus);
router.put('/:jobId/applicants/:candidateId/pipeline', authorize('recruiter'), updatePipelineStage);
router.put('/:jobId/applicants/:candidateId/notes', authorize('recruiter'), updateApplicantNotes);

module.exports = router;
