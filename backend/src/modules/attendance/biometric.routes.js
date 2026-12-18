const express = require('express');
const biometricController = require('./biometric.controller');
const { uploadBiometricExcel } = require('./biometric.upload');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

// All biometric routes require authentication
router.use(authMiddleware.protect);
// Restrict to admin/hr roles (adjust based on your roles table, using the same pattern as attendance)
router.use(authMiddleware.restrictTo('Admin', 'admin', 'HR', 'hr'));

// Import flow
router.get('/import/template', biometricController.downloadTemplate);
router.post('/import/preview', uploadBiometricExcel, biometricController.previewImport);
router.post('/import/confirm', biometricController.confirmImport);
router.post('/import/process', biometricController.processImport);
router.get('/import/:sessionId/errors', biometricController.downloadErrors);
router.get('/import/history', biometricController.getImportHistory);

module.exports = router;
