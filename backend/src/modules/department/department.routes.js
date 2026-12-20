const express = require('express');
const { body, param } = require('express-validator');
const departmentController = require('./department.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

// Common validators
const validateDepartmentId = [
  param('id').isUUID().withMessage('Valid department ID (UUID) is required'),
];

// Validation for Creating a Department
const validateCreateDepartment = [
  body('name').notEmpty().withMessage('Department name is required'),
  body('description').optional({ nullable: true }).isString(),
];

// Validation for Updating a Department
const validateUpdateDepartment = [
  ...validateDepartmentId,
  body('name').optional().notEmpty().withMessage('Department name cannot be empty'),
  body('description').optional({ nullable: true }).isString(),
];

// Protect all department routes
router.use(authMiddleware.protect);

/**
 * @swagger
 * /api/v1/departments:
 *   get:
 *     summary: Get all departments (with pagination, search, sorting)
 *     tags: [Departments]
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
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [department_code, name, created_at]
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *     responses:
 *       200:
 *         description: Departments retrieved successfully
 */
router.get('/', authMiddleware.restrictTo('Admin', 'HR', 'Manager', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), departmentController.getAllDepartments);

/**
 * @swagger
 * /api/v1/departments/{id}:
 *   get:
 *     summary: Get a single department by ID
 *     tags: [Departments]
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
 *         description: Department retrieved successfully
 *       404:
 *         description: Department not found
 */
router.get('/:id', authMiddleware.restrictTo('Admin', 'HR', 'Manager', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), validateDepartmentId, departmentController.getDepartment);

/**
 * @swagger
 * /api/v1/departments:
 *   post:
 *     summary: Create a new department
 *     tags: [Departments]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       201:
 *         description: Department created successfully
 *       400:
 *         description: Invalid input data
 *       409:
 *         description: Conflict - Department code or name already exists
 */
router.post('/', authMiddleware.restrictTo('Admin', 'HR', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), validateCreateDepartment, departmentController.createDepartment);

/**
 * @swagger
 * /api/v1/departments/{id}:
 *   patch:
 *     summary: Update an existing department
 *     tags: [Departments]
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
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *     responses:
 *       200:
 *         description: Department updated successfully
 *       400:
 *         description: Invalid input data
 *       404:
 *         description: Department not found
 *       409:
 *         description: Conflict - Department code or name already exists
 */
router.patch('/:id', authMiddleware.restrictTo('Admin', 'HR', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), validateUpdateDepartment, departmentController.updateDepartment);

/**
 * @swagger
 * /api/v1/departments/{id}:
 *   delete:
 *     summary: Soft delete a department
 *     tags: [Departments]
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
 *         description: Department deleted successfully
 *       404:
 *         description: Department not found
 */
router.delete('/:id', authMiddleware.restrictTo('Admin', 'HR', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'), validateDepartmentId, departmentController.deleteDepartment);

module.exports = router;
