const express = require('express');
const { body, param, query } = require('express-validator');
const loansController = require('./loans.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware.protect);

const adminRoles = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR'];

// Loan Policies (admin)
router.get('/policies', loansController.getPolicies);
router.post('/policies', authMiddleware.restrictTo(...adminRoles), loansController.createPolicy);
router.put('/policies/:id', authMiddleware.restrictTo(...adminRoles), loansController.updatePolicy);
router.delete('/policies/:id', authMiddleware.restrictTo(...adminRoles), loansController.deletePolicy);

// Loan Types
router.get('/types', loansController.getTypes);
router.post('/types', authMiddleware.restrictTo(...adminRoles), loansController.createType);
router.put('/types/:id', authMiddleware.restrictTo(...adminRoles), loansController.updateType);
router.delete('/types/:id', authMiddleware.restrictTo(...adminRoles), loansController.deleteType);

// Loans
router.post('/apply', loansController.applyLoan);
router.get('/', authMiddleware.restrictTo(...adminRoles), loansController.getLoans);
router.get('/history', loansController.getLoanHistory);
router.put('/:id/approve', authMiddleware.restrictTo(...adminRoles), loansController.approveLoan);
router.put('/:id/reject', authMiddleware.restrictTo(...adminRoles), loansController.rejectLoan);

module.exports = router;
