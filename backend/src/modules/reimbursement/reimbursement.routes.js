const express = require('express');
const router = express.Router();
const reimbursementController = require('./reimbursement.controller');
const { protect, restrictTo } = require('../../middlewares/authMiddleware');
const { uploadReceipt } = require('./reimbursement.upload');

// All routes are protected
router.use(protect);

// Category & Policy routes
router.get('/categories', reimbursementController.getCategories);
router.get('/policies', reimbursementController.getPolicies);

// ESS Routes (Employee)
router.route('/my-claims')
  .get(reimbursementController.getMyClaims)
  .post(uploadReceipt, reimbursementController.submitClaim);

router.route('/my-claims/:id')
  .get(reimbursementController.getClaimDetails)
  .patch(reimbursementController.updateDraftClaim);

router.get('/claims/:id/receipt', reimbursementController.downloadReceipt);

// Admin / Finance Routes
router.use(restrictTo('Super Admin', 'Company Admin', 'Branch Admin', 'Finance', 'Admin'));

router.get('/pending-claims', reimbursementController.getPendingClaims);
router.patch('/claims/:id/approve', reimbursementController.approveClaim);

// Category Management
router.post('/categories', reimbursementController.createCategory);
router.put('/categories/:id', reimbursementController.updateCategory);
router.delete('/categories/:id', reimbursementController.deleteCategory);

module.exports = router;
