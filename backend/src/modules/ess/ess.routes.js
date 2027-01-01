const express = require('express');
const router = express.Router();
const essAttendanceController = require('./ess.attendance.controller');
const essController = require('./ess.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

router.use(authMiddleware.protect);
const {regularPunchOnly}=require('../fieldOperations/integrity');
// We allow employees to access ESS routes
router.use(authMiddleware.restrictTo('Employee'));

/**
 * @swagger
 * /api/v1/ess/attendance/punch-in:
 *   post:
 *     summary: Employee punch in
 *     tags: [ESS Attendance]
 */
router.post('/attendance/punch-in', regularPunchOnly, essAttendanceController.punchIn);

/**
 * @swagger
 * /api/v1/ess/attendance/punch-out:
 *   post:
 *     summary: Employee punch out
 *     tags: [ESS Attendance]
 */
router.post('/attendance/punch-out', regularPunchOnly, essAttendanceController.punchOut);

/**
 * @swagger
 * /api/v1/ess/attendance:
 *   get:
 *     summary: Get my attendance
 *     tags: [ESS Attendance]
 */
router.get('/attendance', essAttendanceController.getMyAttendance);
router.get('/attendance/today-status', essAttendanceController.getTodayStatus);
router.get('/profile', essAttendanceController.getMyProfile);
router.get('/payslips', essAttendanceController.getMyPayslips);

/**
 * @swagger
 * /api/v1/ess/documents/{type}/download:
 *   get:
 *     summary: Download ESS documents
 *     tags: [ESS Documents]
 */
router.get('/documents/:type/download', essController.downloadDocument);

/**
 * @swagger
 * /api/v1/ess/my-shift:
 *   get:
 *     summary: Get my assigned shift
 *     tags: [ESS Shift]
 */
router.get('/my-shift', essAttendanceController.getMyShift);

module.exports = router;

