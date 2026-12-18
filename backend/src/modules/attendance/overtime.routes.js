const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const overtimeController = require('./overtime.controller');
const { protect, restrictTo } = require('../../middlewares/authMiddleware');

router.use(protect);

router.get('/', overtimeController.getAll);

router.post(
  '/',
  restrictTo('company_admin', 'branch_admin', 'super_admin'),
  [
    body('employeeId').isUUID().withMessage('Invalid employee ID'),
    body('date').isDate().withMessage('Valid date is required'),
    body('expectedOtUntil').notEmpty().withMessage('Expected OT Until is required'),
    body('reason').notEmpty().withMessage('Reason is required')
  ],
  overtimeController.create
);

router.put(
  '/:id/status',
  restrictTo('company_admin', 'super_admin'),
  [
    body('status').isIn(['approved', 'rejected']).withMessage('Status must be approved or rejected'),
    body('approvedHours').optional().isNumeric().withMessage('Approved hours must be numeric')
  ],
  overtimeController.updateStatus
);

module.exports = router;
