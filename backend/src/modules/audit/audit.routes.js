const express = require('express');
const router = express.Router();
const auditController = require('./audit.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

// Protect all routes with auth
router.use(authMiddleware.protect);

// Allow access to admins only
router.use(authMiddleware.restrictTo('Super Admin', 'Company Admin', 'Branch Admin'));

router.get('/', auditController.getAuditLogs);
router.get('/metrics', auditController.getAuditMetrics);

module.exports = router;
