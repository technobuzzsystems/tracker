const express = require('express');
const router = express.Router();
const notificationController = require('./notification.controller');
const { protect, restrictTo } = require('../../middlewares/authMiddleware');

// Apply protection to all routes
router.use(protect);

// User Notification Routes
router.get('/my', notificationController.getUserNotifications);
router.put('/:id/read', notificationController.markAsRead);
router.put('/mark-all-read', notificationController.markAllAsRead);

// Broadcast Routes
router.post('/broadcast', restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'), notificationController.broadcastNotification);

// Settings Routes (Admin/Super Admin only)
router.get('/settings', restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN'), notificationController.getSettings);
router.put('/settings', restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN'), notificationController.updateSettings);

// Templates Routes (Admin/Super Admin only)
router.get('/templates', restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN'), notificationController.getTemplates);
router.post('/templates', restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN'), notificationController.createTemplate);
router.put('/templates/:id', restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN'), notificationController.updateTemplate);
router.delete('/templates/:id', restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN'), notificationController.deleteTemplate);

module.exports = router;
