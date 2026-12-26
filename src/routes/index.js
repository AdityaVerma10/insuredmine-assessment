const express = require('express');
const { uploadSingleFile } = require('../middlewares/upload');
const { importPolicies } = require('../controllers/import.controller');
const { searchPolicies, aggregatePolicies } = require('../controllers/policy.controller');
const { scheduleMessage } = require('../controllers/message.controller');
const { getHealth } = require('../controllers/health.controller');

const router = express.Router();

router.post('/import', uploadSingleFile, importPolicies);
router.get('/policies/search', searchPolicies);
router.get('/policies/aggregate', aggregatePolicies);
router.post('/messages/schedule', scheduleMessage);
router.get('/health', getHealth);

module.exports = router;
