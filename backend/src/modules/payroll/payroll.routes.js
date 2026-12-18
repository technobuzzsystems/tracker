const express = require('express');
const { body, param, query } = require('express-validator');
const payrollController = require('./payroll.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware.protect);

// ─── Employee Accessible Routes ──────────────────────────────────────────────────
// Authorization (ownership check) is handled inside the controller for Employees
const validatePayslipId = [
  param('id').isUUID().withMessage('Valid payslip ID (UUID) is required'),
];

router.get('/payslips/:id', validatePayslipId, payrollController.getPayslipById);
router.get('/payslips/:id/pdf', validatePayslipId, payrollController.downloadPayslipPDF);

// ─── Admin / HR Restricted Routes ───────────────────────────────────────────────
router.use(authMiddleware.restrictTo('Admin', 'HR'));

// Common validators
const validatePayrollRunId = [
  param('id').isUUID().withMessage('Valid payroll run ID (UUID) is required'),
];

// Validation for Creating a Payroll Run
const validateCreatePayrollRun = [
  body('payMonth')
    .isInt({ min: 1, max: 12 })
    .withMessage('Pay month must be between 1 and 12'),
  body('payYear')
    .isInt({ min: 2000, max: 2099 })
    .withMessage('Pay year must be between 2000 and 2099'),
];

// Validation for Updating a Payroll Run
const validateUpdatePayrollRun = [
  ...validatePayrollRunId,
  body('payMonth')
    .optional()
    .isInt({ min: 1, max: 12 })
    .withMessage('Pay month must be between 1 and 12'),
  body('payYear')
    .optional()
    .isInt({ min: 2000, max: 2099 })
    .withMessage('Pay year must be between 2000 and 2099'),
];

/**
 * @swagger
 * tags:
 *   name: Payroll
 *   description: Payroll run management
 */

/**
 * @swagger
 * /api/v1/payroll/runs:
 *   post:
 *     summary: Create a new payroll run
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - payMonth
 *               - payYear
 *             properties:
 *               payMonth:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 12
 *                 description: Month (1-12)
 *               payYear:
 *                 type: integer
 *                 minimum: 2000
 *                 maximum: 2099
 *                 description: Year (2000-2099)
 *     responses:
 *       201:
 *         description: Payroll run created successfully
 *       400:
 *         description: Invalid input data
 *       409:
 *         description: Payroll run already exists for this period
 */
router.post('/runs', validateCreatePayrollRun, payrollController.createPayrollRun);

/**
 * @swagger
 * /api/v1/payroll/runs:
 *   get:
 *     summary: Get all payroll runs with pagination and filtering
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *           maximum: 100
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, processing, processed, finalized, failed]
 *       - in: query
 *         name: payYear
 *         schema:
 *           type: integer
 *       - in: query
 *         name: payMonth
 *         schema:
 *           type: integer
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [created_at, updated_at, pay_year, pay_month, period_start, period_end, status, total_employees, total_gross, total_net]
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: desc
 *     responses:
 *       200:
 *         description: Payroll runs retrieved successfully
 */
router.get('/runs', payrollController.getAllPayrollRuns);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}:
 *   get:
 *     summary: Get a payroll run by ID
 *     tags: [Payroll]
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
 *         description: Payroll run retrieved successfully
 *       404:
 *         description: Payroll run not found
 */
router.get('/runs/:id', validatePayrollRunId, payrollController.getPayrollRunById);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}/payslips:
 *   get:
 *     summary: Get all payslips for a payroll run
 *     tags: [Payroll]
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
 *         description: Payslips retrieved successfully
 *       404:
 *         description: Payroll run not found
 */
router.get('/runs/:id/payslips', validatePayrollRunId, payrollController.getRunPayslips);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}:
 *   patch:
 *     summary: Update a payroll run (draft only)
 *     tags: [Payroll]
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
 *               payMonth:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 12
 *               payYear:
 *                 type: integer
 *                 minimum: 2000
 *                 maximum: 2099
 *     responses:
 *       200:
 *         description: Payroll run updated successfully
 *       400:
 *         description: Invalid input data or cannot modify non-draft run
 *       404:
 *         description: Payroll run not found
 *       409:
 *         description: Payroll run already exists for target period
 */
router.patch('/runs/:id', validateUpdatePayrollRun, payrollController.updatePayrollRun);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}:
 *   delete:
 *     summary: Soft delete a payroll run (draft only)
 *     tags: [Payroll]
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
 *         description: Payroll run deleted successfully
 *       400:
 *         description: Cannot delete non-draft run
 *       404:
 *         description: Payroll run not found
 */
router.delete('/runs/:id', validatePayrollRunId, payrollController.deletePayrollRun);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}/finalize:
 *   post:
 *     summary: Finalize a payroll run (processed only)
 *     tags: [Payroll]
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
 *         description: Payroll run finalized successfully
 *       400:
 *         description: Only processed payroll runs can be finalized
 *       404:
 *         description: Payroll run not found
 */
router.post('/runs/:id/finalize', validatePayrollRunId, payrollController.finalizePayrollRun);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}/process:

 *   post:
 *     summary: Process a draft payroll run
 *     description: >
 *       Executes the full payroll processing engine for a draft run.
 *       Loads all active employees, their salary structures, and attendance
 *       records for the pay period. Calculates earnings, deductions (PF, ESI,
 *       Professional Tax), and net salary for each eligible employee.
 *       Inserts one payslip row per employee and updates run totals.
 *       Only draft runs can be processed. Calling this endpoint on an already
 *       processed run returns 409. If no employees can be processed, returns 422.
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Payroll run UUID
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Payroll processed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payroll processed successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     payrollRun:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                           format: uuid
 *                         payMonth:
 *                           type: integer
 *                           example: 7
 *                         payYear:
 *                           type: integer
 *                           example: 2026
 *                         status:
 *                           type: string
 *                           example: processed
 *                         totalEmployees:
 *                           type: integer
 *                           example: 3
 *                         totalGross:
 *                           type: string
 *                           example: "75000.00"
 *                         totalDeductions:
 *                           type: string
 *                           example: "9600.00"
 *                         totalNet:
 *                           type: string
 *                           example: "65400.00"
 *                         processedAt:
 *                           type: string
 *                           format: date-time
 *                     processedEmployees:
 *                       type: integer
 *                       example: 3
 *                     skippedEmployees:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           employeeId:
 *                             type: string
 *                             format: uuid
 *   get:
 *     summary: Get all payslips for a payroll run
 *     tags: [Payroll]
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
 *         description: Payslips retrieved successfully
 *       404:
 *         description: Payroll run not found
 */
router.post('/runs/:id/process', validatePayrollRunId, payrollController.processPayrollRun);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}/payslips:
 *   get:
 *     summary: Get all payslips for a payroll run
 *     tags: [Payroll]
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
 *         description: Payslips retrieved successfully
 *       404:
 *         description: Payroll run not found
 */
router.get('/runs/:id/payslips', validatePayrollRunId, payrollController.getRunPayslips);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}:
 *   patch:
 *     summary: Update a payroll run (draft only)
 *     tags: [Payroll]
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
 *               payMonth:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 12
 *               payYear:
 *                 type: integer
 *                 minimum: 2000
 *                 maximum: 2099
 *     responses:
 *       200:
 *         description: Payroll run updated successfully
 *       400:
 *         description: Invalid input data or cannot modify non-draft run
 *       404:
 *         description: Payroll run not found
 *       409:
 *         description: Payroll run already exists for target period
 */
router.patch('/runs/:id', validateUpdatePayrollRun, payrollController.updatePayrollRun);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}:
 *   delete:
 *     summary: Soft delete a payroll run (draft only)
 *     tags: [Payroll]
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
 *         description: Payroll run deleted successfully
 *       400:
 *         description: Cannot delete non-draft run
 *       404:
 *         description: Payroll run not found
 */
router.delete('/runs/:id', validatePayrollRunId, payrollController.deletePayrollRun);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}/finalize:
 *   post:
 *     summary: Finalize a payroll run (processed only)
 *     tags: [Payroll]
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
 *         description: Payroll run finalized successfully
 *       400:
 *         description: Only processed payroll runs can be finalized
 *       404:
 *         description: Payroll run not found
 */
router.post('/runs/:id/finalize', validatePayrollRunId, payrollController.finalizePayrollRun);

/**
 * @swagger
 * /api/v1/payroll/runs/{id}/process:
 *   post:
 *     summary: Process a draft payroll run
 *     description: >
 *       Executes the full payroll processing engine for a draft run.
 *       Loads all active employees, their salary structures, and attendance
 *       records for the pay period. Calculates earnings, deductions (PF, ESI,
 *       Professional Tax), and net salary for each eligible employee.
 *       Inserts one payslip row per employee and updates run totals.
 *       Only draft runs can be processed. Calling this endpoint on an already
 *       processed run returns 409. If no employees can be processed, returns 422.
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: Payroll run UUID
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Payroll processed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Payroll processed successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     payrollRun:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                           format: uuid
 *                         payMonth:
 *                           type: integer
 *                           example: 7
 *                         payYear:
 *                           type: integer
 *                           example: 2026
 *                         status:
 *                           type: string
 *                           example: processed
 *                         totalEmployees:
 *                           type: integer
 *                           example: 3
 *                         totalGross:
 *                           type: string
 *                           example: "75000.00"
 *                         totalDeductions:
 *                           type: string
 *                           example: "9600.00"
 *                         totalNet:
 *                           type: string
 *                           example: "65400.00"
 *                         processedAt:
 *                           type: string
 *                           format: date-time
 *                     processedEmployees:
 *                       type: integer
 *                       example: 3
 *                     skippedEmployees:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           employeeId:
 *                             type: string
 *                             format: uuid
 *                           employeeCode:
 *                             type: string
 *                           reason:
 *                             type: string
 *                             example: Salary structure not assigned
 *       400:
 *         description: Validation error — invalid UUID format
 *       404:
 *         description: Payroll run not found
 *       409:
 *         description: Payroll run is not in draft status (already processed/finalized)
 *       422:
 *         description: No employees could be processed (all skipped)
 *       401:
 *         description: Unauthorized — missing or invalid token
 *       403:
 *         description: Forbidden — Admin or HR role required
 *       500:
 *         description: PDF generation error
 */
router.get('/payslips/:id/pdf', validatePayslipId, payrollController.downloadPayslipPDF);

// Share / unshare payslip with employee
router.put('/payslips/:id/share', validatePayslipId, payrollController.sharePayslip);
router.put('/payslips/:id/unshare', validatePayslipId, payrollController.unsharePayslip);

module.exports = router;
