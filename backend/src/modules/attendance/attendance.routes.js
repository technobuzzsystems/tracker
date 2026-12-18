const express = require('express');
const router = express.Router();
const attendanceController = require('./attendance.controller');
const attendanceUpload = require('./attendance.upload');
const attendancePolicyController = require('./attendance_policy.controller');
const authMiddleware = require('../../middlewares/authMiddleware');
const { body, param, query } = require('express-validator');

router.use(authMiddleware.protect);
router.use(authMiddleware.restrictTo('Admin', 'HR'));

/**
 * @swagger
 * tags:
 *   name: Attendance
 *   description: Attendance management and bulk import
 */

/**
 * @swagger
 * /api/v1/attendance/summary:
 *   get:
 *     summary: Get today's attendance summary
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Success
 */
router.get('/summary', attendanceController.getSummary);

/**
 * @swagger
 * /api/v1/attendance/bulk-approve:
 *   post:
 *     summary: Bulk approve attendance records
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Success
 */
router.post('/bulk-approve', attendanceController.bulkApprove);
/**
 * @swagger
 * /api/v1/attendance/import/template:
 *   get:
 *     summary: Download Attendance Excel Import Template
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Excel file downloaded
 *         content:
 *           application/vnd.openxmlformats-officedocument.spreadsheetml.sheet:
 *             schema:
 *               type: string
 *               format: binary
 */
router.get('/import/template', attendanceController.downloadTemplate);

/**
 * @swagger
 * /api/v1/attendance/import/preview:
 *   post:
 *     summary: Upload Attendance Excel file for validation preview
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Validation preview results
 *       400:
 *         description: Invalid file format or missing data
 */
router.post(
  '/import/preview',
  attendanceUpload.uploadAttendanceExcel,
  attendanceController.previewImport
);

/**
 * @swagger
 * /api/v1/attendance/import/confirm:
 *   post:
 *     summary: Confirm and execute Attendance Bulk Import
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - importSessionId
 *             properties:
 *               importSessionId:
 *                 type: string
 *                 format: uuid
 *     responses:
 *       200:
 *         description: Import confirmed and completed
 *       400:
 *         description: Session expired, processed, or invalid
 *       404:
 *         description: Session not found
 *       409:
 *         description: Conflict, attendance record already exists
 */
router.post(
  '/import/confirm',
  body('importSessionId').isUUID().withMessage('Valid Import Session ID is required'),
  attendanceController.confirmImport
);

/**
 * @swagger
 * /api/v1/attendance/import/history:
 *   get:
 *     summary: Get Attendance Import History
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Items per page
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *         description: Filter by status
 *     responses:
 *       200:
 *         description: Paginated import history
 */
router.get('/import/history', attendanceController.getImportHistory);

/**
 * @swagger
 * /api/v1/attendance/import/{importSessionId}/errors:
 *   get:
 *     summary: Download Error Report Excel file for a session
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: importSessionId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Excel file containing errors downloaded
 *       404:
 *         description: Session not found or no errors
 */
router.get(
  '/import/:importSessionId/errors',
  param('importSessionId').isUUID().withMessage('Valid UUID required'),
  attendanceController.getImportErrors
);

/**
 * @swagger
 * /api/v1/attendance/policy:
 *   get:
 *     summary: Get current attendance policy
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Success
 */
router.get('/policy', attendancePolicyController.getPolicy);

/**
 * @swagger
 * /api/v1/attendance/policy:
 *   patch:
 *     summary: Update attendance policy
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Updated
 */
router.patch('/policy', attendancePolicyController.updatePolicy);

/**
 * @swagger
 * /api/v1/attendance/monthly-summary:
 *   get:
 *     summary: Get employee-wise monthly attendance summary
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: month
 *         required: true
 *         schema:
 *           type: integer
 *         description: Month number (1-12)
 *       - in: query
 *         name: year
 *         required: true
 *         schema:
 *           type: integer
 *         description: Year (e.g. 2026)
 *       - in: query
 *         name: employeeId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: departmentId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Monthly summary data
 */
router.get('/monthly-summary', attendanceController.getMonthlySummary);

/**
 * @swagger
 * /api/v1/attendance/monthly-summary/{employeeId}/daily:
 *   get:
 *     summary: Get daily attendance detail for an employee in a given month
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: employeeId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: month
 *         required: true
 *         schema:
 *           type: integer
 *       - in: query
 *         name: year
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Daily attendance detail
 */
router.get('/monthly-summary/:employeeId/daily', attendanceController.getEmployeeDailyDetail);
router.put('/monthly-summary/:employeeId/verify', attendanceController.verifyMonth);

// --- CRUD Routes ---


/**
 * @swagger
 * /api/v1/attendance:
 *   get:
 *     summary: Get all attendance records
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of records per page
 *       - in: query
 *         name: employeeId
 *         required: false
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter by employee UUID
 *       - in: query
 *         name: status
 *         required: false
 *         schema:
 *           type: string
 *           enum: [present, absent, half_day, on_leave]
 *         description: Filter by attendance status
 *       - in: query
 *         name: date
 *         required: false
 *         schema:
 *           type: string
 *           format: date
 *           example: '2026-09-29'
 *         description: Filter by exact date (YYYY-MM-DD). Returns only records whose attendance date exactly matches the provided value.
 *     responses:
 *       200:
 *         description: Paginated list of attendance records
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     attendance:
 *                       type: array
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         page:
 *                           type: integer
 *                         limit:
 *                           type: integer
 *                         total:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 *       400:
 *         description: Validation error (e.g. invalid date format or non-existent calendar date)
 */
router.get(
  '/',
  [
    query('date')
      .optional()
      // Enforce strict YYYY-MM-DD format and separator — rejects 20260929, 2026/09/29, etc.
      .isISO8601({ strict: true, strictSeparator: true })
      .withMessage('date must be a valid calendar date in YYYY-MM-DD format')
      // Additional calendar check: rejects logically impossible dates such as
      // 2026-02-30, 2026-13-01, 2026-00-10 that isISO8601 alone may accept.
      .custom((value) => {
        const [year, month, day] = value.split('-').map(Number);
        // Month must be 1-12
        if (month < 1 || month > 12) {
          throw new Error('date must be a valid calendar date in YYYY-MM-DD format');
        }
        // Day must be 1-31 as a rough check before the authoritative test
        if (day < 1 || day > 31) {
          throw new Error('date must be a valid calendar date in YYYY-MM-DD format');
        }
        // Authoritative check: construct a UTC Date and compare back the components.
        // new Date('2026-02-30') in UTC rolls over to a different month, so
        // comparing parsed components catches all invalid days-in-month cases.
        const d = new Date(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00.000Z`);
        if (
          isNaN(d.getTime()) ||
          d.getUTCFullYear() !== year ||
          d.getUTCMonth() + 1 !== month ||
          d.getUTCDate() !== day
        ) {
          throw new Error('date must be a valid calendar date in YYYY-MM-DD format');
        }
        return true;
      })
  ],
  attendanceController.getAllAttendance
);

/**
 * @swagger
 * /api/v1/attendance:
 *   post:
 *     summary: Create new attendance record
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - employeeId
 *               - date
 *               - status
 *             properties:
 *               employeeId:
 *                 type: string
 *                 format: uuid
 *               date:
 *                 type: string
 *                 format: date
 *               status:
 *                 type: string
 *                 enum: [present, absent, half_day, on_leave]
 *               checkIn:
 *                 type: string
 *               checkOut:
 *                 type: string
 *               remarks:
 *                 type: string
 *     responses:
 *       201:
 *         description: Created
 */
router.post(
  '/',
  [
    body('employeeId').isUUID().withMessage('Valid employee UUID required'),
    body('date').isISO8601().withMessage('Valid date required'),
    body('status').isIn(['present', 'absent', 'half_day', 'on_leave']).withMessage('Valid status required')
  ],
  attendanceController.createAttendance
);

/**
 * @swagger
 * /api/v1/attendance/{id}:
 *   get:
 *     summary: Get attendance record by ID
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Success
 */
router.get(
  '/:id',
  param('id').isUUID().withMessage('Valid UUID required'),
  attendanceController.getAttendanceById
);

/**
 * @swagger
 * /api/v1/attendance/{id}:
 *   patch:
 *     summary: Update attendance record
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [present, absent, half_day, on_leave]
 *               checkIn:
 *                 type: string
 *               checkOut:
 *                 type: string
 *               remarks:
 *                 type: string
 *     responses:
 *       200:
 *         description: Updated
 */
router.patch(
  '/:id',
  [
    param('id').isUUID().withMessage('Valid UUID required'),
    body('status').optional().isIn(['present', 'absent', 'half_day', 'on_leave']).withMessage('Valid status required')
  ],
  attendanceController.updateAttendance
);

/**
 * @swagger
 * /api/v1/attendance/{id}:
 *   delete:
 *     summary: Delete attendance record
 *     tags: [Attendance]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Deleted
 */
router.delete(
  '/:id',
  param('id').isUUID().withMessage('Valid UUID required'),
  attendanceController.deleteAttendance
);

module.exports = router;
