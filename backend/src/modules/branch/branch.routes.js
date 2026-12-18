const express = require('express');
const branchController = require('./branch.controller');
const { protect, restrictTo } = require('../../middlewares/authMiddleware');

const router = express.Router();

// Super Admin, Company Admin, and Branch Admin can view/manage branches (filtered by service logic)
router.use(protect);
router.use(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'));

router
  .route('/')
  .get(branchController.getAllBranches)
  .post(branchController.createBranch);

router
  .route('/:id')
  .get(branchController.getBranch)
  .patch(branchController.updateBranch)
  .delete(branchController.deleteBranch);

module.exports = router;
