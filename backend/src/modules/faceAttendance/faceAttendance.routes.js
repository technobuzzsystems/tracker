const express = require('express');
const router = express.Router();
const controller = require('./faceAttendance.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const liveScan = require('./liveScan');
const catchAsync = require('../../utils/catchAsync');
router.post('/challenge', catchAsync(async (req, res) => {
  // Installed clients predating blink-only capture always wait for five frames.
  const challenge = await liveScan.issue(req.body?.purpose, req.body?.supportsBlinkOnly === true);
  res.set('Cache-Control', 'no-store').json(challenge);
}));

router.use(authMiddleware.protect);

// Accessible by all authenticated users (ESS Employees, Branch Admin, Company Admin, Super Admin)
router.get('/my-status', controller.getMyStatus);
router.post('/enrol-self', controller.enrolSelf);
router.post('/ess-punch', require('../fieldOperations/integrity').regularPunchOnly, controller.essPunch);

// Accessible by Admin / HR / Branch Admin / Company Admin / Super Admin
router.get('/employees', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.getBranchEmployees);
router.get('/branch-employees', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.getBranchEmployees);
router.post('/enrol-employee/:employeeId', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.enrolEmployee);
router.delete('/enrol-employee/:employeeId', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.deleteEmployeeFace);

router.post('/kiosk-scan-punch', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.kioskScanPunch);
router.post('/group-photo-punch', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.groupPhotoPunch);
router.post('/admin-bulk-punch', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.adminBulkPunch);

router.get('/geofences', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.getGeofences);
router.post('/geofences', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.saveGeofence);
router.delete('/geofences/:id', authMiddleware.restrictTo('Admin', 'HR', 'Supervisor', 'Branch Admin', 'Branch Supervisor'), controller.deleteGeofence);

module.exports = router;
