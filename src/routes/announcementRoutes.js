const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const { getActiveAnnouncements } = require('../controllers/announcementController');

const router = express.Router();

router.get('/active', protect, getActiveAnnouncements);

module.exports = router;
