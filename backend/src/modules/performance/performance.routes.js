const express = require('express');
const performanceController = require('./performance.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

// Protect all routes
router.use(authMiddleware.protect);

// Company Admin Routes (Cycles, KPIs, Final Review, Dashboard)
router.post('/cycles', authMiddleware.restrictTo('Company Admin', 'SUPER_ADMIN', 'Admin'), performanceController.createCycle);
router.get('/cycles', performanceController.getAllCycles);
router.post('/kpis', authMiddleware.restrictTo('Company Admin', 'SUPER_ADMIN', 'Admin'), performanceController.createKPI);
router.get('/kpis', performanceController.getAllKPIs);
router.post('/assign', authMiddleware.restrictTo('Company Admin', 'SUPER_ADMIN', 'Admin'), performanceController.assignKPIs);
router.get('/company/dashboard', authMiddleware.restrictTo('Company Admin', 'SUPER_ADMIN', 'Admin'), performanceController.getCompanyDashboard);
router.get('/company/pending-reviews', authMiddleware.restrictTo('Company Admin', 'SUPER_ADMIN', 'Admin'), performanceController.getCompanyPendingReviews);
router.post('/reviews/final', authMiddleware.restrictTo('Company Admin', 'SUPER_ADMIN', 'Admin'), performanceController.submitFinalReview);

// Branch Admin Routes (Evaluation, Branch Dashboard)
router.get('/branch/dashboard', authMiddleware.restrictTo('Branch Admin'), performanceController.getBranchDashboard);
router.get('/branch/employees', authMiddleware.restrictTo('Branch Admin'), performanceController.getBranchEmployees);
router.get('/branch/employees/:performanceId', authMiddleware.restrictTo('Branch Admin'), performanceController.getEmployeePerformanceDetails);
router.post('/reviews/branch', authMiddleware.restrictTo('Branch Admin'), performanceController.submitBranchReview);

// Employee (ESS) Routes
router.get('/my-goals', authMiddleware.restrictTo('Employee'), performanceController.getMyGoals);
router.post('/reviews/self', authMiddleware.restrictTo('Employee'), performanceController.submitSelfReview);
router.get('/my-history', authMiddleware.restrictTo('Employee'), performanceController.getMyPerformanceHistory);

module.exports = router;
