const express = require('express');
const router = express.Router();
const controller = require('./workAreaTracking.controller');
const service = require('./workAreaTracking.service');
const authMiddleware = require('../../middlewares/authMiddleware');
const AppError = require('../../utils/AppError');
const { isSuperAdmin, isTrackerAdmin, isManagement, normalizeRole } = require('../../utils/roleUtils');

// Ensure schema, Tracker Admin role, and default tracker@technobuzz.com login exist on startup
service.ensureSchema().catch((err) => {
  console.warn('[WorkAreaTracking] Startup schema init deferred:', err.message);
});

// ─── Public: Dedicated Field Employee Tracking Login ────────────────────────
router.post('/field-login', controller.fieldEmployeeLogin);
router.post('/field-login/request-otp', controller.requestFieldLoginOtp);
router.post('/field-login/verify-otp', controller.verifyFieldLoginOtp);
router.post('/field-login/firebase-verify', controller.verifyFirebaseFieldLogin);
router.post('/field-login/face-log', controller.recordClientFaceLog);

router.use(authMiddleware.protect);

// ─── ESS / Field Employee Routes (All authenticated employees) ──────────────
router.post('/field-logout', controller.fieldEmployeeLogout);
router.post('/face-log', controller.recordClientFaceLog);
router.get('/my-status', controller.getMyStatus);
router.post('/punch-in-track', controller.punchInAndStartTracking);
router.post('/punch-out-stop', controller.stopTrackingAndPunchOut);
router.post('/start', controller.startTracking);
router.post('/ping', controller.recordPing);
router.post('/pings/batch', controller.batchSyncPings);
router.post('/reason', controller.submitReason);
router.post('/stop', controller.stopTracking);
router.post('/rides/start', controller.startRide);
router.post('/rides/complete', controller.completeRide);
router.post('/shortcuts', controller.submitShortcut);
router.post('/work-photo', controller.uploadWorkPhoto);
router.get('/my-shortcuts', controller.listMyShortcuts);

// ─── Tracker Portal Admin Guard ─────────────────────────────────────────────
// Allows SUPER_ADMIN, TRACKER_ADMIN, OR any Branch Admin / Company Admin / Employee
// explicitly granted Tracker Admin Access by Tracker Admin!
const trackerAdminOnly = (req, res, next) => {
  const role = normalizeRole(req.user?.role);
  if (isSuperAdmin(role) || isTrackerAdmin(role) || req.user?.has_tracker_admin_access) {
    return next();
  }
  return next(new AppError('You do not have Tracker Admin access. Ask your Tracker Admin to grant access.', 403));
};

// Allows Management (Super Admin, Company Admin, Branch Admin, HR) + Tracker Admin + delegated access
const managementOrTrackerAdmin = (req, res, next) => {
  const role = normalizeRole(req.user?.role);
  if (isManagement(role) || isTrackerAdmin(role) || req.user?.has_tracker_admin_access) {
    return next();
  }
  return next(new AppError('You do not have access to view tracking data.', 403));
};

router.get('/dashboard', managementOrTrackerAdmin, controller.getDashboard);
router.get('/employees', managementOrTrackerAdmin, controller.listTrackingEmployees);

router.get('/route-catalog', managementOrTrackerAdmin, controller.routeCatalog);
router.post('/route-catalog', managementOrTrackerAdmin, controller.saveDefinition);
router.post('/route-catalog/import', managementOrTrackerAdmin, controller.importDefinitions);
router.patch('/route-catalog/:id', managementOrTrackerAdmin, controller.saveDefinition);
router.delete('/route-catalog/:id', managementOrTrackerAdmin, controller.deleteDefinition);
router.post('/route-catalog/assign', managementOrTrackerAdmin, controller.assignDefinitions);
router.delete('/route-catalog/:id/assignments/:assignmentId', managementOrTrackerAdmin, controller.removeAssignment);

router.get('/routes', managementOrTrackerAdmin, controller.listRoutes);
router.post('/routes', managementOrTrackerAdmin, controller.createRoute);
router.patch('/routes/:id', managementOrTrackerAdmin, controller.updateRoute);
router.delete('/routes/:id', managementOrTrackerAdmin, controller.deleteRoute);

router.get('/rides', managementOrTrackerAdmin, controller.listRideSchedules);
router.post('/rides', managementOrTrackerAdmin, controller.createRideSchedule);
router.patch('/rides/:id', managementOrTrackerAdmin, controller.updateRideSchedule);
router.delete('/rides/:id', managementOrTrackerAdmin, controller.deleteRideSchedule);
router.get('/rides-report', managementOrTrackerAdmin, controller.getRidesReport);

router.get('/live-monitor', managementOrTrackerAdmin, controller.getLiveMonitor);
router.get('/history-trail', managementOrTrackerAdmin, controller.getHistoryTrail);
router.get('/report', managementOrTrackerAdmin, controller.getReport);
router.get('/reports/monthly-attendance', managementOrTrackerAdmin, controller.getMonthlyAttendanceRouteReport);
router.get('/exits/:id/trail', managementOrTrackerAdmin, controller.getExitTrail);
router.patch('/exits/:id/review', managementOrTrackerAdmin, controller.reviewExit);

router.get('/shortcuts', managementOrTrackerAdmin, controller.listShortcuts);
router.patch('/shortcuts/:id/review', managementOrTrackerAdmin, controller.reviewShortcut);

router.get('/device-alerts', managementOrTrackerAdmin, controller.listDeviceAlerts);
router.patch('/device-alerts/:id/resolve', managementOrTrackerAdmin, controller.resolveDeviceAlert);
router.delete('/employees/:employeeId/device', managementOrTrackerAdmin, controller.resetEmployeeDevice);
router.get('/employees/:employeeId/overview', managementOrTrackerAdmin, controller.getEmployeeOverview);
router.patch('/employees/:employeeId/supervisor', managementOrTrackerAdmin, controller.assignEmployeeSupervisor);
router.post('/sessions/:sessionId/assign-current-path', managementOrTrackerAdmin, controller.assignCurrentPathAsRoute);

router.get('/branches', managementOrTrackerAdmin, controller.listCompanyBranches);
router.get('/tracker-admins', trackerAdminOnly, controller.listTrackerAdmins);
router.post('/tracker-admins', trackerAdminOnly, controller.createTrackerAdmin);
router.patch('/tracker-admins/:id/status', trackerAdminOnly, controller.toggleTrackerAdminStatus);
router.patch('/tracker-admins/:id/password', trackerAdminOnly, controller.resetTrackerAdminPassword);

// Employee Field Tracking Login Credentials + Today's Punch In/Out List
router.get('/field-logins', trackerAdminOnly, controller.listEmployeeFieldLogins);
router.post('/field-logins/:employeeId', trackerAdminOnly, controller.upsertEmployeeFieldLogin);
router.patch('/field-logins/:employeeId/status', trackerAdminOnly, controller.toggleEmployeeFieldLoginStatus);

// Delegated Admin Tracking Access Control (Branch Admin / Company Admin / Employee)
router.get('/access-candidates', trackerAdminOnly, controller.listAccessCandidates);
router.post('/access-grants', trackerAdminOnly, controller.grantTrackerAccess);
router.delete('/access-grants/:userId', trackerAdminOnly, controller.revokeTrackerAccess);

module.exports = router;
