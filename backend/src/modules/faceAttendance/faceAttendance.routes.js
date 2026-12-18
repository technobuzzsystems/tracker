const express = require('express');
const router = express.Router();
const controller = require('./faceAttendance.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

router.use(authMiddleware.protect);

// Accessible by all authenticated users (ESS Employees, Branch Admin, Company Admin, Super Admin)
router.get('/my-status', controller.getMyStatus);
router.post('/enrol-self', controller.enrolSelf);
router.post('/ess-punch', controller.essPunch);

// Accessible by Admin / HR / Branch Admin / Company Admin / Super Admin
router.get('/employees', authMiddleware.restrictTo('Admin', 'HR'), controller.getBranchEmployees);
router.get('/branch-employees', authMiddleware.restrictTo('Admin', 'HR'), controller.getBranchEmployees);
router.post('/enrol-employee/:employeeId', authMiddleware.restrictTo('Admin', 'HR'), controller.enrolEmployee);
router.delete('/enrol-employee/:employeeId', authMiddleware.restrictTo('Admin', 'HR'), controller.deleteEmployeeFace);

router.post('/kiosk-scan-punch', authMiddleware.restrictTo('Admin', 'HR'), controller.kioskScanPunch);
router.post('/group-photo-punch', authMiddleware.restrictTo('Admin', 'HR'), controller.groupPhotoPunch);
router.post('/admin-bulk-punch', authMiddleware.restrictTo('Admin', 'HR'), controller.adminBulkPunch);

router.get('/geofences', authMiddleware.restrictTo('Admin', 'HR'), controller.getGeofences);
router.post('/geofences', authMiddleware.restrictTo('Admin', 'HR'), controller.saveGeofence);
router.delete('/geofences/:id', authMiddleware.restrictTo('Admin', 'HR'), controller.deleteGeofence);

module.exports = router;
