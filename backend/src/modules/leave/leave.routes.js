const express = require('express');
const { body, param, query } = require('express-validator');
const leaveController = require('./leave.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware.protect);

const validateId = [param('id').isUUID().withMessage('Valid ID (UUID) is required')];

const validateCreate = [
  body('employeeId').isUUID().withMessage('Valid employeeId is required'),
  body('fromDate').isISO8601().withMessage('Valid fromDate is required'),
  body('toDate').isISO8601().withMessage('Valid toDate is required'),
];

const validateUpdate = [
  ...validateId,
  body('fromDate').optional().isISO8601().withMessage('Valid fromDate is required'),
  body('toDate').optional().isISO8601().withMessage('Valid toDate is required'),
  body('reason').optional().notEmpty().withMessage('Reason is required'),
];

/**
 * @swagger
 * tags:
 *   name: Leaves
 *   description: Leave requests management
 */

/**
 * @swagger
 * /api/v1/leaves:
 *   get:
 *     summary: Get leave requests
 *     tags: [Leaves]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *       - in: query
 *         name: employeeId
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Leaves retrieved successfully
 */
router.get('/', leaveController.getAllLeaves);
router.get('/requests', leaveController.getAllLeaves);

/**
 * @swagger
 * /api/v1/leaves/summary:
 *   get:
 *     summary: Get leave summary statistics
 *     tags: [Leaves]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Leave summary retrieved successfully
 */
router.get('/summary', leaveController.getSummary);

/**
 * @swagger
 * /api/v1/leaves/balances/monthly:
 *   get:
 *     summary: Get monthly leave balances
 *     tags: [Leaves]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Monthly leave balances retrieved successfully
 */
router.get('/balances/monthly', leaveController.getMonthlyLeaveBalances);

/**
 * @swagger
 * /api/v1/leaves/balances:
 *   get:
 *     summary: Get leave balances
 *     tags: [Leaves]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Leave balances retrieved successfully
 */
router.get('/balances', leaveController.getLeaveBalances);

/**
 * @swagger
 * /api/v1/leaves/{id}:
 *   get:
 *     summary: Get a leave request by ID
 *     tags: [Leaves]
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
 *         description: Leave request retrieved successfully
 *       404:
 *         description: Leave request not found
 */
router.get('/:id', validateId, leaveController.getLeaveById);

/**
 * @swagger
 * /api/v1/leaves:
 *   post:
 *     summary: Create a leave request
 *     tags: [Leaves]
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
 *               - leaveTypeId
 *               - fromDate
 *               - toDate
 *               - reason
 *             properties:
 *               employeeId:
 *                 type: string
 *                 format: uuid
 *               leaveTypeId:
 *                 type: string
 *                 format: uuid
 *               fromDate:
 *                 type: string
 *                 format: date
 *               toDate:
 *                 type: string
 *                 format: date
 *               reason:
 *                 type: string
 *     responses:
 *       201:
 *         description: Leave request created successfully
 *       400:
 *         description: Invalid input data
 */
router.post('/', validateCreate, leaveController.createLeave);

/**
 * @swagger
 * /api/v1/leaves/{id}:
 *   put:
 *     summary: Update a leave request
 *     tags: [Leaves]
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
 *               fromDate:
 *                 type: string
 *                 format: date
 *               toDate:
 *                 type: string
 *                 format: date
 *               reason:
 *                 type: string
 *     responses:
 *       200:
 *         description: Leave request updated successfully
 *       400:
 *         description: Invalid input data
 *       404:
 *         description: Leave request not found
 */
router.put('/:id', validateUpdate, leaveController.updateLeave);

/**
 * @swagger
 * /api/v1/leaves/{id}/status:
 *   patch:
 *     summary: Approve or reject a leave request
 *     tags: [Leaves]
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
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [approved, rejected, pending]
 *     responses:
 *       200:
 *         description: Leave request status updated successfully
 *       400:
 *         description: Invalid input data
 *       404:
 *         description: Leave request not found
 */
router.patch('/:id/status', authMiddleware.restrictTo('Admin', 'HR'), validateId, leaveController.updateLeaveStatus);

/**
 * @swagger
 * /api/v1/leaves/summary:
 *   get:
 *     summary: Get leave summary for dashboard
 *     tags: [Leaves]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Leave summary retrieved successfully
 */
router.get('/summary', leaveController.getSummary);

/**
 * @swagger
 * /api/v1/leaves/balances/monthly:
 *   get:
 *     summary: Get monthly leave balances
 *     tags: [Leaves]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Monthly leave balances retrieved successfully
 */
router.get('/balances/monthly', leaveController.getMonthlyLeaveBalances);

/**
 * @swagger
 * /api/v1/leaves/balances:
 *   get:
 *     summary: Get leave balances
 *     tags: [Leaves]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Leave balances retrieved successfully
 */
router.get('/balances', leaveController.getLeaveBalances);

/**
 * @swagger
 * /api/v1/leaves/{id}:
 *   get:
 *     summary: Get a leave request by ID
 *     tags: [Leaves]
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
 *         description: Leave request retrieved successfully
 *       404:
 *         description: Leave request not found
 */
router.get('/:id', validateId, leaveController.getLeaveById);

/**
 * @swagger
 * /api/v1/leaves:
 *   post:
 *     summary: Create a leave request
 *     tags: [Leaves]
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
 *               - leaveTypeId
 *               - fromDate
 *               - toDate
 *               - reason
 *             properties:
 *               employeeId:
 *                 type: string
 *                 format: uuid
 *               leaveTypeId:
 *                 type: string
 *                 format: uuid
 *               fromDate:
 *                 type: string
 *                 format: date
 *               toDate:
 *                 type: string
 *                 format: date
 *               reason:
 *                 type: string
 *     responses:
 *       201:
 *         description: Leave request created successfully
 *       400:
 *         description: Invalid input data
 */
router.post('/', validateCreate, leaveController.createLeave);

/**
 * @swagger
 * /api/v1/leaves/{id}:
 *   put:
 *     summary: Update a leave request
 *     tags: [Leaves]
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
 *               fromDate:
 *                 type: string
 *                 format: date
 *               toDate:
 *                 type: string
 *                 format: date
 *               reason:
 *                 type: string
 *     responses:
 *       200:
 *         description: Leave request updated successfully
 *       400:
 *         description: Invalid input data
 *       404:
 *         description: Leave request not found
 */
router.put('/:id', validateUpdate, leaveController.updateLeave);

/**
 * @swagger
 * /api/v1/leaves/{id}/status:
 *   patch:
 *     summary: Approve or reject a leave request
 *     tags: [Leaves]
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
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [approved, rejected, pending]
 *     responses:
 *       200:
 *         description: Leave request status updated successfully
 *       400:
 *         description: Invalid input data
 *       404:
 *         description: Leave request not found
 */
router.patch('/:id/status', authMiddleware.restrictTo('Admin', 'HR'), validateId, leaveController.updateLeaveStatus);

/**
 * @swagger
 * /api/v1/leaves/{id}/cancel:
 *   post:
 *     summary: Cancel a leave request
 *     description: Allows an employee to cancel their own leave request. If pending, it is cancelled directly. If approved, a cancellation request is sent to the admin.
 *     tags: [Leaves]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Leave Request ID
 *     responses:
 *       200:
 *         description: Leave cancelled or cancellation requested
 *       400:
 *         description: Cannot cancel this leave (e.g. it has already passed)
 */
router.post('/:id/cancel', validateId, leaveController.cancelLeave);

module.exports = router;
