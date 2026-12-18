const express = require('express');
const { body, param } = require('express-validator');
const salaryStructureController = require('./salaryStructure.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router({ mergeParams: true }); // mergeParams captures :id from parent router

// Protect all salary-structure routes — Admin and HR only
router.use(authMiddleware.protect);
router.use(authMiddleware.restrictTo('Admin', 'HR'));

// ─── Shared validators ──────────────────────────────────────────────────────

const validateEmployeeId = [
  param('id').isUUID().withMessage('Valid employee ID (UUID) is required'),
];

const salaryBodyValidators = [
  body('basic')
    .isFloat({ gt: 0, max: 9999999999.99 })
    .withMessage('basic must be a number greater than 0'),
  body('hra')
    .optional()
    .isFloat({ min: 0, max: 9999999999.99 })
    .withMessage('hra must be a non-negative number'),
  body('allowances')
    .optional()
    .isFloat({ min: 0, max: 9999999999.99 })
    .withMessage('allowances must be a non-negative number'),
  body('medicalAllowance')
    .optional()
    .isFloat({ min: 0, max: 9999999999.99 })
    .withMessage('medicalAllowance must be a non-negative number'),
  body('travelAllowance')
    .optional()
    .isFloat({ min: 0, max: 9999999999.99 })
    .withMessage('travelAllowance must be a non-negative number'),
];

const salaryBodyValidatorsOptional = [
  body('basic')
    .optional()
    .isFloat({ gt: 0, max: 9999999999.99 })
    .withMessage('basic must be a number greater than 0'),
  body('hra')
    .optional()
    .isFloat({ min: 0, max: 9999999999.99 })
    .withMessage('hra must be a non-negative number'),
  body('allowances')
    .optional()
    .isFloat({ min: 0, max: 9999999999.99 })
    .withMessage('allowances must be a non-negative number'),
  body('medicalAllowance')
    .optional()
    .isFloat({ min: 0, max: 9999999999.99 })
    .withMessage('medicalAllowance must be a non-negative number'),
  body('travelAllowance')
    .optional()
    .isFloat({ min: 0, max: 9999999999.99 })
    .withMessage('travelAllowance must be a non-negative number'),
];

// ─── Swagger Tag ─────────────────────────────────────────────────────────────

/**
 * @swagger
 * tags:
 *   name: Salary Structure
 *   description: Employee salary structure management
 */

// ─── POST /api/v1/employees/:id/salary-structure ─────────────────────────────

/**
 * @swagger
 * /api/v1/employees/{id}/salary-structure:
 *   post:
 *     summary: Assign a salary structure to an employee
 *     tags: [Salary Structure]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Employee UUID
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
 *               - basic
 *             properties:
 *               basic:
 *                 type: number
 *                 description: Basic salary (must be > 0)
 *                 example: 15000
 *               hra:
 *                 type: number
 *                 description: House Rent Allowance (>= 0, defaults to 0)
 *                 example: 7500
 *               allowances:
 *                 type: number
 *                 description: Other allowances (>= 0, defaults to 0)
 *                 example: 5000
 *               medicalAllowance:
 *                 type: number
 *                 description: Medical allowance (>= 0, defaults to 0)
 *                 example: 1250
 *               travelAllowance:
 *                 type: number
 *                 description: Travel allowance (>= 0, defaults to 0)
 *                 example: 1600
 *     responses:
 *       201:
 *         description: Salary structure assigned successfully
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
 *                   $ref: '#/components/schemas/SalaryStructure'
 *       400:
 *         description: Validation error
 *       404:
 *         description: Employee not found
 *       409:
 *         description: Salary structure already exists for this employee
 */
router.post(
  '/',
  [...validateEmployeeId, ...salaryBodyValidators],
  salaryStructureController.assignSalaryStructure
);

// ─── GET /api/v1/employees/:id/salary-structure ──────────────────────────────

/**
 * @swagger
 * /api/v1/employees/{id}/salary-structure:
 *   get:
 *     summary: Get the salary structure of an employee
 *     tags: [Salary Structure]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Employee UUID
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Salary structure retrieved successfully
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
 *                   $ref: '#/components/schemas/SalaryStructure'
 *       404:
 *         description: Employee or salary structure not found
 */
router.get('/', validateEmployeeId, salaryStructureController.getSalaryStructure);

// ─── PATCH /api/v1/employees/:id/salary-structure ────────────────────────────

/**
 * @swagger
 * /api/v1/employees/{id}/salary-structure:
 *   patch:
 *     summary: Update the salary structure of an employee
 *     tags: [Salary Structure]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Employee UUID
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
 *               basic:
 *                 type: number
 *                 description: Updated basic salary (must be > 0)
 *                 example: 18000
 *               hra:
 *                 type: number
 *                 description: Updated HRA (>= 0)
 *                 example: 9000
 *               allowances:
 *                 type: number
 *                 description: Updated allowances (>= 0)
 *                 example: 6000
 *               medicalAllowance:
 *                 type: number
 *                 description: Updated medical allowance (>= 0)
 *                 example: 1250
 *               travelAllowance:
 *                 type: number
 *                 description: Updated travel allowance (>= 0)
 *                 example: 1600
 *     responses:
 *       200:
 *         description: Salary structure updated successfully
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
 *                   $ref: '#/components/schemas/SalaryStructure'
 *       400:
 *         description: Validation error
 *       404:
 *         description: Employee or salary structure not found
 */
router.patch(
  '/',
  [...validateEmployeeId, ...salaryBodyValidatorsOptional],
  salaryStructureController.updateSalaryStructure
);

// ─── Swagger Schema Component ─────────────────────────────────────────────────

/**
 * @swagger
 * components:
 *   schemas:
 *     SalaryStructure:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           format: uuid
 *         employee_id:
 *           type: string
 *           format: uuid
 *         basic:
 *           type: number
 *           example: 15000
 *         hra:
 *           type: number
 *           example: 7500
 *         allowances:
 *           type: number
 *           example: 5000
 *         medicalAllowance:
 *           type: number
 *           example: 1250
 *         travelAllowance:
 *           type: number
 *           example: 1600
 *         fixed_gross:
 *           type: number
 *           description: Computed as basic + hra + allowances + medical_allowance + travel_allowance
 *           example: 30350
 *         created_by:
 *           type: string
 *           format: uuid
 *         updated_by:
 *           type: string
 *           format: uuid
 *         created_at:
 *           type: string
 *           format: date-time
 *         updated_at:
 *           type: string
 *           format: date-time
 */

module.exports = router;
