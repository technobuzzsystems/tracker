const express = require('express');
const { body, param, query } = require('express-validator');
const designationController = require('./designation.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

// Common validators
const validateDesignationId = [
  param('id').isUUID().withMessage('Valid designation ID (UUID) is required'),
];

// Validation for Creating a Designation
const validateCreateDesignation = [
  body('title').notEmpty().withMessage('Title is required'),
  body('departmentId').isUUID().withMessage('Valid department ID (UUID) is required'),
];

// Validation for Updating a Designation
const validateUpdateDesignation = [
  ...validateDesignationId,
  body('title').optional().notEmpty().withMessage('Title cannot be empty'),
  body('departmentId').optional().isUUID().withMessage('Valid department ID (UUID) is required'),
];

// Protect all designation routes
router.use(authMiddleware.protect);

/**
 * @swagger
 * /api/v1/designations:
 *   get:
 *     summary: Get all designations (with pagination, search, sorting, filtering)
 *     tags: [Designations]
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
 *         name: search
 *         schema:
 *           type: string
 *       - in: query
 *         name: departmentId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [designation_code, title, level, created_at]
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *     responses:
 *       200:
 *         description: Designations retrieved successfully
 */
router.get('/', authMiddleware.restrictTo('Admin', 'HR', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), designationController.getAllDesignations);

/**
 * @swagger
 * /api/v1/designations/{id}:
 *   get:
 *     summary: Get a single designation by ID
 *     tags: [Designations]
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
 *         description: Designation retrieved successfully
 *       404:
 *         description: Designation not found
 */
router.get('/:id', authMiddleware.restrictTo('Admin', 'HR', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), validateDesignationId, designationController.getDesignation);

/**
 * @swagger
 * /api/v1/designations:
 *   post:
 *     summary: Create a new designation
 *     tags: [Designations]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - departmentId
 *             properties:
 *               title:
 *                 type: string
 *               departmentId:
 *                 type: string
 *                 format: uuid
 *     responses:
 *       201:
 *         description: Designation created successfully
 *       400:
 *         description: Invalid input data
 *       404:
 *         description: Department not found
 *       409:
 *         description: Conflict - Designation code or title already exists
 */
router.post('/', authMiddleware.restrictTo('Admin', 'HR', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), validateCreateDesignation, designationController.createDesignation);

/**
 * @swagger
 * /api/v1/designations/{id}:
 *   patch:
 *     summary: Update an existing designation
 *     tags: [Designations]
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
 *               title:
 *                 type: string
 *               departmentId:
 *                 type: string
 *                 format: uuid
 *     responses:
 *       200:
 *         description: Designation updated successfully
 *       400:
 *         description: Invalid input data
 *       404:
 *         description: Designation or Department not found
 *       409:
 *         description: Conflict - Designation code or title already exists
 */
router.patch('/:id', authMiddleware.restrictTo('Admin', 'HR', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), validateUpdateDesignation, designationController.updateDesignation);

/**
 * @swagger
 * /api/v1/designations/{id}:
 *   delete:
 *     summary: Soft delete a designation
 *     tags: [Designations]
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
 *         description: Designation deleted successfully
 *       404:
 *         description: Designation not found
 */
router.delete('/:id', authMiddleware.restrictTo('Admin', 'HR', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), validateDesignationId, designationController.deleteDesignation);

module.exports = router;
