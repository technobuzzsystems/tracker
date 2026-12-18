const express = require('express');
const router = express.Router();
const complianceController = require('./compliance.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const adminRoles = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR'];

router.use(authMiddleware.protect);
router.use(authMiddleware.restrictTo(...adminRoles));

router.get('/epfo/ecr', complianceController.generateEcrText);
router.get('/epfo/summary', complianceController.getPfSummary);
router.get('/epfo/contribution-report', complianceController.getPfContributionReport);

router.route('/epfo/challan')
  .get(complianceController.getChallanHistory)
  .post(complianceController.createChallanHistory);

module.exports = router;
