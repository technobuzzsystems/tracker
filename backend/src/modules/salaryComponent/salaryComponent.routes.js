const express = require('express');
const router = express.Router();
const salaryComponentController = require('./salaryComponent.controller');
const { protect, restrictTo } = require('../../middlewares/authMiddleware');

router.use(protect);

router
  .route('/')
  .get(salaryComponentController.getAllComponents)
  .post(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'), salaryComponentController.createComponent);

router
  .route('/:id')
  .put(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'), salaryComponentController.updateComponent)
  .delete(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'), salaryComponentController.deleteComponent);

module.exports = router;
