const express = require('express');
const { body, param, query } = require('express-validator');
const employeeController = require('./employee.controller');
const authMiddleware = require('../../middlewares/authMiddleware');
const employeeUpload = require('./employee.upload');

const router = express.Router();

// Common validators
const validateEmployeeId = [
  param('id').isUUID().withMessage('Valid employee ID (UUID) is required'),
];

// Validation for Creating an Employee
const validateCreateEmployee = [
  body('firstName').notEmpty().withMessage('First name is required'),
  body('lastName').notEmpty().withMessage('Last name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('roleId').isUUID().withMessage('Valid role ID (UUID) is required'),
  body('departmentId').isUUID().withMessage('Valid department ID (UUID) is required'),
  body('designationId').isUUID().withMessage('Valid designation ID (UUID) is required'),
  body('reportingManagerId').optional({ nullable: true, checkFalsy: true }).isUUID().withMessage('Valid reporting manager ID (UUID) is required'),
  body('dateOfBirth').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Valid date of birth is required'),
  body('gender').optional({ nullable: true, checkFalsy: true }).isIn(['male', 'female', 'other']).withMessage('Valid gender is required'),
  body('contactNumber').optional({ nullable: true, checkFalsy: true }).isString(),
  body('hireDate').isISO8601().withMessage('Valid hire date is required'),
  body('joiningDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Valid joining date is required'),
  body('employmentType').optional({ nullable: true, checkFalsy: true }).isIn(['full_time', 'part_time', 'contract', 'intern']).withMessage('Valid employment type is required'),
  body('salaryType').optional({ nullable: true, checkFalsy: true }).isIn(['hourly', 'monthly', 'annual']).withMessage('Valid salary type is required'),
  body('baseSalary')
    .optional({ nullable: true, checkFalsy: true })
    .isNumeric().withMessage('Base salary must be a valid numeric monetary value')
    .isFloat({ gt: 0, max: 9999999999.99 }).withMessage('Base salary must be greater than 0 and fit within NUMERIC(12,2)'),
  body('status').optional({ nullable: true, checkFalsy: true }).isIn(['active', 'on_leave', 'terminated']).withMessage('Valid status is required'),
];

// Validation for Updating an Employee
const validateUpdateEmployee = [
  ...validateEmployeeId,
  body('firstName').optional({ nullable: true, checkFalsy: true }).notEmpty().withMessage('First name cannot be empty'),
  body('lastName').optional({ nullable: true, checkFalsy: true }).notEmpty().withMessage('Last name cannot be empty'),
  body('email').optional({ nullable: true, checkFalsy: true }).isEmail().withMessage('Valid email is required'),
  body('departmentId').optional({ nullable: true, checkFalsy: true }).isUUID().withMessage('Valid department ID (UUID) is required'),
  body('designationId').optional({ nullable: true, checkFalsy: true }).isUUID().withMessage('Valid designation ID (UUID) is required'),
  body('reportingManagerId').optional({ nullable: true, checkFalsy: true }).isUUID().withMessage('Valid reporting manager ID (UUID) is required'),
  body('dateOfBirth').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Valid date of birth is required'),
  body('gender').optional({ nullable: true, checkFalsy: true }).isIn(['male', 'female', 'other']).withMessage('Valid gender is required'),
  body('contactNumber').optional({ nullable: true, checkFalsy: true }).isString(),
  body('hireDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Valid hire date is required'),
  body('joiningDate').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Valid joining date is required'),
  body('employmentType').optional({ nullable: true, checkFalsy: true }).isIn(['full_time', 'part_time', 'contract', 'intern']).withMessage('Valid employment type is required'),
  body('salaryType').optional({ nullable: true, checkFalsy: true }).isIn(['hourly', 'monthly', 'annual']).withMessage('Valid salary type is required'),
  body('baseSalary').optional({ nullable: true, checkFalsy: true })
    .isNumeric().withMessage('Base salary must be a valid numeric monetary value')
    .isFloat({ gt: 0, max: 9999999999.99 }).withMessage('Base salary must be greater than 0 and fit within NUMERIC(12,2)'),
  body('status').optional({ nullable: true, checkFalsy: true }).isIn(['active', 'on_leave', 'terminated']).withMessage('Valid status is required'),
];

// Protect all employee routes
router.use(authMiddleware.protect);

/**
 * @swagger
 * /api/v1/employees:
 *   get:
 *     summary: Get all employees (with pagination, filtering, search, sorting)
 *     tags: [Employees]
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
 *         name: status
 *         schema:
 *           type: string
 *       - in: query
 *         name: employmentType
 *         schema:
 *           type: string
 *       - in: query
 *         name: managerId
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *     responses:
 *       200:
 *         description: Employees retrieved successfully
 */
router.get('/', employeeController.getAllEmployees);

/**
 * @swagger
 * /api/v1/employees/import/template:
 *   get:
 *     summary: Download employee import Excel template
 *     tags: [Employees]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Excel template downloaded
 *         content:
 *           application/vnd.openxmlformats-officedocument.spreadsheetml.sheet:
 *             schema:
 *               type: string
 *               format: binary
 */
router.get('/import/template', authMiddleware.restrictTo('Admin', 'HR'), employeeController.downloadTemplate);

/**
 * @swagger
 * /api/v1/employees/import/preview:
 *   post:
 *     summary: Preview employee import Excel file
 *     tags: [Employees]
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
 *         description: Employee Excel file validated successfully
 *       400:
 *         description: Invalid file or data
 */
router.post('/import/preview', authMiddleware.restrictTo('Admin', 'HR'), employeeUpload.uploadEmployeeExcel, employeeController.previewImport);

/**
 * @swagger
 * /api/v1/employees/import/confirm:
 *   post:
 *     summary: Confirm employee import
 *     tags: [Employees]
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
 *         description: Employees imported successfully
 *       400:
 *         description: Session expired or invalid
 *       404:
 *         description: Session not found
 */
router.post('/import/confirm', authMiddleware.restrictTo('Admin', 'HR'), employeeController.confirmImport);

/**
 * @swagger
 * /api/v1/employees/import/history:
 *   get:
 *     summary: Get import history
 *     tags: [Employees]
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
 *     responses:
 *       200:
 *         description: Import history retrieved
 */
router.get('/import/history', authMiddleware.restrictTo('Admin', 'HR'), employeeController.getImportHistory);

/**
 * @swagger
 * /api/v1/employees/import/{importSessionId}/errors:
 *   get:
 *     summary: Download import error report
 *     tags: [Employees]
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
 *         description: Error report downloaded
 *         content:
 *           application/vnd.openxmlformats-officedocument.spreadsheetml.sheet:
 *             schema:
 *               type: string
 *               format: binary
 *       404:
 *         description: Errors or session not found
 */
router.get('/import/:importSessionId/errors', authMiddleware.restrictTo('Admin', 'HR'), employeeController.getImportErrors);

/**
 * @swagger
 * /api/v1/employees/next-code:
 *   get:
 *     summary: Get the next available employee code
 *     tags: [Employees]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Next employee code retrieved
 */
router.get('/next-code', authMiddleware.restrictTo('Admin', 'HR'), employeeController.getNextEmployeeCode);

/**
 * @swagger
 * /api/v1/employees/{id}:
 *   get:
 *     summary: Get a single employee by ID
 *     tags: [Employees]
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
 *         description: Employee retrieved successfully
 *       404:
 *         description: Employee not found
 */
router.get('/:id', validateEmployeeId, employeeController.getEmployee);

/**
 * @swagger
 * /api/v1/employees:
 *   post:
 *     summary: Create a new employee
 *     tags: [Employees]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - firstName
 *               - lastName
 *               - email
 *               - roleId
 *               - employeeCode
 *               - departmentId
 *               - designationId
 *               - hireDate
 *               - employmentType
 *               - salaryType
 *               - baseSalary
 *               - status
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               roleId:
 *                 type: string
 *                 format: uuid
 *               employeeCode:
 *                 type: string
 *               departmentId:
 *                 type: string
 *                 format: uuid
 *               designationId:
 *                 type: string
 *                 format: uuid
 *               reportingManagerId:
 *                 type: string
 *                 format: uuid
 *                 nullable: true
 *               dateOfBirth:
 *                 type: string
 *                 format: date
 *               gender:
 *                 type: string
 *                 enum: [male, female, other]
 *               contactNumber:
 *                 type: string
 *               hireDate:
 *                 type: string
 *                 format: date
 *               joiningDate:
 *                 type: string
 *                 format: date
 *               employmentType:
 *                 type: string
 *                 enum: [full_time, part_time, contract, intern]
 *               salaryType:
 *                 type: string
 *                 enum: [hourly, monthly, annual]
 *               baseSalary:
 *                 type: number
 *                 format: float
 *               status:
 *                 type: string
 *                 enum: [active, on_leave, terminated]
 *     responses:
 *       201:
 *         description: Employee created successfully
 *       409:
 *         description: Conflict - Employee code or email already exists
 */
router.post('/', authMiddleware.restrictTo('Admin', 'HR'), validateCreateEmployee, employeeController.createEmployee);

/**
 * @swagger
 * /api/v1/employees/{id}:
 *   patch:
 *     summary: Update an existing employee
 *     tags: [Employees]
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
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               departmentId:
 *                 type: string
 *                 format: uuid
 *               designationId:
 *                 type: string
 *                 format: uuid
 *               reportingManagerId:
 *                 type: string
 *                 format: uuid
 *                 nullable: true
 *               dateOfBirth:
 *                 type: string
 *                 format: date
 *               gender:
 *                 type: string
 *                 enum: [male, female, other]
 *               contactNumber:
 *                 type: string
 *               hireDate:
 *                 type: string
 *                 format: date
 *               joiningDate:
 *                 type: string
 *                 format: date
 *               employmentType:
 *                 type: string
 *                 enum: [full_time, part_time, contract, intern]
 *               salaryType:
 *                 type: string
 *                 enum: [hourly, monthly, annual]
 *               baseSalary:
 *                 type: number
 *                 format: float
 *               status:
 *                 type: string
 *                 enum: [active, on_leave, terminated]
 *     responses:
 *       200:
 *         description: Employee updated successfully
 *       404:
 *         description: Employee not found
 */
router.patch('/:id/approve', authMiddleware.restrictTo('Company Admin', 'Admin', 'HR', 'Super Admin'), employeeController.approveEmployee);
router.patch('/:id/reject', authMiddleware.restrictTo('Company Admin', 'Admin', 'HR', 'Super Admin'), employeeController.rejectEmployee);
router.patch('/:id', authMiddleware.restrictTo('Admin', 'HR'), validateUpdateEmployee, employeeController.updateEmployee);

/**
 * @swagger
 * /api/v1/employees/{id}:
 *   delete:
 *     summary: Soft delete an employee
 *     tags: [Employees]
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
 *         description: Employee deleted successfully
 *       404:
 *         description: Employee not found
 */
router.delete('/:id', authMiddleware.restrictTo('Admin', 'HR'), validateEmployeeId, employeeController.deleteEmployee);

module.exports = router;
