const express = require('express');
const {
  uploadResume,
  getResumes,
  getActiveResume,
  analyzeResumeHandler,
  reanalyzeResume,
  deleteResume,
} = require('../controllers/resumeController');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.use(protect, authorize('candidate'));

router.post('/upload', upload.single('resume'), uploadResume);
router.get('/', getResumes);
router.get('/active', getActiveResume);
router.post('/:id/analyze', analyzeResumeHandler);
router.post('/:id/reanalyze', reanalyzeResume);
router.delete('/:id', deleteResume);

module.exports = router;
