const express = require('express');
const { body, param, query } = require('express-validator');
const leaveTypeController = require('./leaveType.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

// Protect all routes
router.use(authMiddleware.protect);

const validateId = [param('id').isUUID().withMessage('Valid ID (UUID) is required')];

const validateCreate = [
  body('leaveCode').notEmpty().withMessage('Leave code is required'),
  body('leaveName').notEmpty().withMessage('Leave name is required'),
  body('maxDays').isInt({ min: 1 }).withMessage('Max days must be greater than 0'),
  body('status').optional().isIn(['Active', 'Inactive']).withMessage('Status must be Active or Inactive'),
];

const validateUpdate = [
  ...validateId,
  body('leaveCode').optional().notEmpty().withMessage('Leave code is required'),
  body('leaveName').optional().notEmpty().withMessage('Leave name is required'),
  body('maxDays').optional().isInt({ min: 1 }).withMessage('Max days must be greater than 0'),
  body('status').optional().isIn(['Active', 'Inactive']).withMessage('Status must be Active or Inactive'),
];

/**
 * @swagger
 * tags:
 *   name: LeaveTypes
 *   description: Leave type management
 */

/**
 * @swagger
 * /api/v1/leave-types:
 *   get:
 *     summary: Get all leave types
 *     tags: [LeaveTypes]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Leave types retrieved successfully
 */
router.get('/', leaveTypeController.getAllLeaveTypes);

/**
 * @swagger
 * /api/v1/leave-types/{id}:
 *   get:
 *     summary: Get a leave type by ID
 *     tags: [LeaveTypes]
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
 *         description: Leave type retrieved successfully
 *       404:
 *         description: Leave type not found
 */
router.get('/:id', validateId, leaveTypeController.getLeaveTypeById);

/**
 * @swagger
 * /api/v1/leave-types:
 *   post:
 *     summary: Create a new leave type
 *     tags: [LeaveTypes]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - leaveCode
 *               - leaveName
 *               - maxDays
 *             properties:
 *               leaveCode:
 *                 type: string
 *               leaveName:
 *                 type: string
 *               maxDays:
 *                 type: integer
 *               description:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [Active, Inactive]
 *     responses:
 *       201:
 *         description: Leave type created successfully
 *       400:
 *         description: Invalid input data
 */
router.post('/', authMiddleware.restrictTo('Admin', 'HR'), validateCreate, leaveTypeController.createLeaveType);

/**
 * @swagger
 * /api/v1/leave-types/{id}:
 *   put:
 *     summary: Update a leave type
 *     tags: [LeaveTypes]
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
 *               leaveCode:
 *                 type: string
 *               leaveName:
 *                 type: string
 *               maxDays:
 *                 type: integer
 *               description:
 *                 type: string
 *               status:
 *                 type: string
 *                 enum: [Active, Inactive]
 *     responses:
 *       200:
 *         description: Leave type updated successfully
 *       400:
 *         description: Invalid input data
 *       404:
 *         description: Leave type not found
 */
router.put('/:id', authMiddleware.restrictTo('Admin', 'HR'), validateUpdate, leaveTypeController.updateLeaveType);

/**
 * @swagger
 * /api/v1/leave-types/{id}:
 *   delete:
 *     summary: Delete a leave type
 *     tags: [LeaveTypes]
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
 *         description: Leave type deleted successfully
 *       404:
 *         description: Leave type not found
 */
router.delete('/:id', authMiddleware.restrictTo('Admin', 'HR'), validateId, leaveTypeController.deleteLeaveType);

module.exports = router;
