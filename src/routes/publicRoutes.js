const express = require('express');
const { getPublicJobs, getPublicJob } = require('../controllers/publicJobController');
const { getPublicCompany } = require('../controllers/companyController');
const { getPortfolio, getRoleCatalog } = require('../controllers/featureController');

const router = express.Router();

router.get('/jobs', getPublicJobs);
router.get('/jobs/:id', getPublicJob);
router.get('/companies/:recruiterId', getPublicCompany);
router.get('/portfolio/:slug', getPortfolio);
router.get('/roles', getRoleCatalog);

module.exports = router;
