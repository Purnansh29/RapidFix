const express = require('express');
const router = express.Router();
const { getNearbyWorkers } = require('../controllers/customerController');
const { protect } = require('../middleware/authMiddleware');

// Route to get available workers (supports category filtering and manual worker selection)
router.get('/workers/nearby', protect, getNearbyWorkers);
router.get('/workers', protect, getNearbyWorkers);

module.exports = router;
