const express = require('express');
const { getBilling } = require('../controllers/billingController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);
router.get('/', getBilling);

module.exports = router;
