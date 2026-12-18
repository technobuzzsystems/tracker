const express = require('express');
const { body, param } = require('express-validator');
const shiftController = require('./shift.controller');
const { protect, restrictTo } = require('../../middlewares/authMiddleware');

const router = express.Router();

// All shift routes require authentication
router.use(protect);

const SHIFT_MANAGERS = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Admin', 'HR'];

// ─── Shift Template Routes ────────────────────────────────────────────────────

/**
 * @swagger
 * /api/v1/shifts:
 *   get:
 *     summary: Get all shifts
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Shifts retrieved
 */
router.get('/', restrictTo(...SHIFT_MANAGERS), shiftController.getAllShifts);

/**
 * @swagger
 * /api/v1/shifts:
 *   post:
 *     summary: Create a new shift template
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.post(
  '/',
  restrictTo(...SHIFT_MANAGERS),
  [
    body('name').notEmpty().withMessage('Shift name is required'),
    body('startTime').notEmpty().withMessage('Start time is required'),
    body('endTime').notEmpty().withMessage('End time is required'),
    body('weeklyOff').optional().isArray().withMessage('Weekly off must be an array'),
  ],
  shiftController.createShift
);

/**
 * @swagger
 * /api/v1/shifts/assignments:
 *   get:
 *     summary: Get all shift assignments
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.get('/assignments', restrictTo(...SHIFT_MANAGERS), shiftController.getAllAssignments);

/**
 * @swagger
 * /api/v1/shifts/assign:
 *   post:
 *     summary: Assign a shift to an employee
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.post(
  '/assign',
  restrictTo(...SHIFT_MANAGERS),
  [
    body('employeeId').isUUID().withMessage('Valid employee ID is required'),
    body('shiftId').isUUID().withMessage('Valid shift ID is required'),
    body('effectiveFrom').isISO8601().withMessage('Valid effective from date is required'),
    body('effectiveTo').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Valid effective to date'),
  ],
  shiftController.assignShift
);

/**
 * @swagger
 * /api/v1/shifts/assign/bulk:
 *   post:
 *     summary: Bulk assign shift to multiple employees
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.post(
  '/assign/bulk',
  restrictTo(...SHIFT_MANAGERS),
  [
    body('employeeIds').isArray({ min: 1 }).withMessage('Employee IDs array is required'),
    body('shiftId').isUUID().withMessage('Valid shift ID is required'),
    body('effectiveFrom').isISO8601().withMessage('Valid effective from date is required'),
  ],
  shiftController.bulkAssignShift
);

/**
 * @swagger
 * /api/v1/shifts/assignments/employee/{employeeId}:
 *   get:
 *     summary: Get current shift assignment for a specific employee
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.get(
  '/assignments/employee/:employeeId',
  restrictTo(...SHIFT_MANAGERS),
  param('employeeId').isUUID().withMessage('Valid employee UUID required'),
  shiftController.getEmployeeShift
);

/**
 * @swagger
 * /api/v1/shifts/assignments/{id}:
 *   delete:
 *     summary: Remove a shift assignment
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.delete(
  '/assignments/:id',
  restrictTo(...SHIFT_MANAGERS),
  param('id').isUUID().withMessage('Valid assignment UUID required'),
  shiftController.removeAssignment
);

/**
 * @swagger
 * /api/v1/shifts/{id}:
 *   get:
 *     summary: Get a single shift by ID
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.get(
  '/:id',
  restrictTo(...SHIFT_MANAGERS),
  param('id').isUUID().withMessage('Valid shift UUID required'),
  shiftController.getShift
);

/**
 * @swagger
 * /api/v1/shifts/{id}:
 *   patch:
 *     summary: Update a shift
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.patch(
  '/:id',
  restrictTo(...SHIFT_MANAGERS),
  param('id').isUUID().withMessage('Valid shift UUID required'),
  shiftController.updateShift
);

/**
 * @swagger
 * /api/v1/shifts/{id}:
 *   delete:
 *     summary: Delete a shift
 *     tags: [Shifts]
 *     security:
 *       - bearerAuth: []
 */
router.delete(
  '/:id',
  restrictTo(...SHIFT_MANAGERS),
  param('id').isUUID().withMessage('Valid shift UUID required'),
  shiftController.deleteShift
);

module.exports = router;
