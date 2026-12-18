const express = require('express');
const companyController = require('./company.controller');
const { protect, restrictTo } = require('../../middlewares/authMiddleware');

const router = express.Router();

// Company management
router.use(protect);

router
  .route('/')
  .get(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'), companyController.getAllCompanies)
  .post(restrictTo('SUPER_ADMIN'), companyController.createCompany);

// Multi-tenant customer onboarding (creates company + default branch + company admin)
router.post('/onboard', restrictTo('SUPER_ADMIN'), companyController.onboardCustomer);
router.patch('/:id/status', restrictTo('SUPER_ADMIN'), companyController.toggleCompanyStatus);

// Payslip display settings (Accessible by Company Admin as well)
router
  .route('/payslip-settings')
  .get(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'), companyController.getPayslipSettings)
  .put(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN'), companyController.updatePayslipSettings);

router
  .route('/:id')
  .get(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'), companyController.getCompany)
  .patch(restrictTo('SUPER_ADMIN', 'COMPANY_ADMIN'), companyController.updateCompany)
  .delete(restrictTo('SUPER_ADMIN'), companyController.deleteCompany);

module.exports = router;
