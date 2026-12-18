const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const compOffController = require('./compoff.controller');
const { protect, restrictTo } = require('../../middlewares/authMiddleware');

router.use(protect);

router.get('/', compOffController.getAll);

router.post(
  '/',
  restrictTo('company_admin', 'branch_admin', 'super_admin'),
  [
    body('employeeId').isUUID().withMessage('Invalid employee ID'),
    body('workedDate').isDate().withMessage('Valid worked date is required'),
    body('workType').isIn(['holiday', 'weekly_off']).withMessage('Work type must be holiday or weekly_off'),
    body('daysEarned').isNumeric().withMessage('Days earned must be numeric (e.g., 0.5 or 1.0)'),
    body('reason').notEmpty().withMessage('Reason is required')
  ],
  compOffController.create
);

router.put(
  '/:id/status',
  restrictTo('company_admin', 'super_admin'),
  [
    body('status').isIn(['approved', 'rejected']).withMessage('Status must be approved or rejected'),
    body('daysEarned').optional().isNumeric().withMessage('Days earned must be numeric')
  ],
  compOffController.updateStatus
);

module.exports = router;
