const express = require('express');
const router = express.Router();
const controller = require('./fieldOperations.controller');
const authMiddleware = require('../../middlewares/authMiddleware');
const { isManagement, normalizeRole } = require('../../utils/roleUtils');
const AppError = require('../../utils/AppError');

router.use(authMiddleware.protect);

const managementOnly = (req, res, next) => {
  if (isManagement(normalizeRole(req.user?.role)) || req.user?.has_tracker_admin_access) {
    return next();
  }
  return next(new AppError('Management / Supervisor / Reviewer access required.', 403));
};

router.use('/integrity', managementOnly, require('./integrity.routes'));

// Before / After Work Photos (with Live GPS) & Daily Attendance Register
router.post('/work-photos', controller.uploadWorkPhoto);
router.get('/work-photos/my', controller.listMyWorkPhotos);
router.get('/work-photos', managementOnly, controller.listWorkPhotos);
router.get('/attendance', managementOnly, controller.getAttendanceRegister);
router.post('/attendance/manage', managementOnly, controller.manageAttendance);

// Staff & Employee Creation (Admin / Dispatcher / HR)
router.get('/supervisors', managementOnly, controller.listSupervisors);
router.get('/staff/next-code', managementOnly, controller.getNextStaffCode);
router.get('/staff', managementOnly, controller.listStaff);
router.post('/staff', managementOnly, controller.createStaff);
router.patch('/staff/:employeeId/approval', managementOnly, controller.approveStaff);

// Language preference (English, Marathi, Hindi)
router.get('/preferences/language', controller.getLanguage);
router.patch('/preferences/language', controller.updateLanguage);

// Zones, Wards & Street Register
router.get('/zones', managementOnly, controller.listZones);
router.post('/zones', managementOnly, controller.createZone);
router.get('/wards', managementOnly, controller.listWards);
router.post('/wards', managementOnly, controller.createWard);
router.get('/streets', managementOnly, controller.listStreets);
router.patch('/streets/:id/meta', managementOnly, controller.assignStreetMeta);

// Daily Roster (recurring / temporary / permanent + publish)
router.get('/rosters', controller.listRosters);
router.get('/rosters/previous', managementOnly, controller.listPreviousRoutes);
router.post('/rosters', managementOnly, controller.createRoster);
router.post('/rosters/reassign-previous', managementOnly, controller.reassignPreviousRoute);
router.post('/rosters/publish', managementOnly, controller.publishRoster);

// Device Approval & Revocation (separate from face enrollment)
router.get('/devices/my', controller.getMyDevice);
router.post('/devices/register', controller.registerDevice);
router.get('/devices', managementOnly, controller.listDevices);
router.patch('/devices/:employeeId/approve', managementOnly, controller.approveDevice);
router.patch('/devices/:employeeId/revoke', managementOnly, controller.revokeDevice);

// Face Enrollment (Eye-Blink single capture OR 5-pose compatibility + Admin direct register)
router.get('/face-enrollments/my', controller.getMyFaceEnrollment);
router.post('/face-enrollments', controller.submitFaceEnrollment);
router.post('/face-enrollments/direct', managementOnly, controller.directEnrollFace);
router.get('/face-enrollments', managementOnly, controller.listFaceEnrollments);
router.patch('/face-enrollments/:id/review', managementOnly, controller.reviewFaceEnrollment);

// Face Attendance Logs (Success + Failed attempts with Photo, Time & GPS Location)
router.get('/face-logs', managementOnly, controller.listFaceLogs);
router.delete('/staff/:employeeId/session', managementOnly, controller.resetEmployeeSession);

// Supervisor Scan -> Present / Tracking Pending Handoff
router.get('/supervisor/my-team', managementOnly, controller.getMyTeam);
router.post('/supervisor/scan-match', managementOnly, controller.supervisorScanMatch);
router.post('/supervisor/scan-verify-employee', managementOnly, controller.supervisorScanVerifyEmployee);
router.post('/supervisor/scan-confirm', managementOnly, controller.supervisorScanConfirm);
router.get('/handoffs/my-pending', controller.getMyPendingHandoff);
router.post('/handoffs/:id/start-tracking', controller.startTrackingFromHandoff);
router.post('/handoffs/:id/dispute', controller.disputeHandoff);

// Control Room Live Board (6 PDF states) & Alert workflow
router.get('/control-room', managementOnly, controller.getControlRoom);
router.patch('/alerts/:id/acknowledge', managementOnly, controller.acknowledgeAlert);
router.patch('/alerts/:id/escalate', managementOnly, controller.escalateAlert);
router.patch('/alerts/:id/close', managementOnly, controller.closeAlert);

// Temporary Street Transfers
router.get('/transfers', managementOnly, controller.listTransfers);
router.post('/transfers', managementOnly, controller.createTransfer);
router.patch('/transfers/:id/end', managementOnly, controller.endTransfer);

// Authorized Breaks
router.get('/breaks/my', controller.getMyBreak);
router.post('/breaks/start', controller.startBreak);
router.post('/breaks/end', controller.endBreak);

// Cleaning Inspections (Pass / Rework / Re-inspection)
router.get('/inspections', managementOnly, controller.listInspections);
router.post('/inspections', managementOnly, controller.createInspection);

// 5-Category Shift Summary & Delayed Sample Reconciliation
router.get('/shift-summary/:employeeId', controller.getShiftSummary);
router.post('/shift-summary/reconcile', managementOnly, controller.reconcileDelayed);

// Disputes, Supervisor Context Note, Independent Reviewer Decision & Appeals
router.get('/disputes', controller.listDisputes);
router.post('/disputes', controller.createDispute);
router.patch('/disputes/:id/supervisor-note', managementOnly, controller.addSupervisorNote);
router.patch('/disputes/:id/review', managementOnly, controller.reviewDispute);
router.post('/disputes/:id/appeal', controller.appealDispute);

// Report Schedules & Revisions
router.get('/report-schedules', managementOnly, controller.getReportSchedules);
router.post('/report-schedules/run', managementOnly, controller.runReportSchedule);
router.get('/report-revisions', managementOnly, controller.listReportRevisions);

// All 18 Reports (R01–R18) + Excel & PDF exports
router.get('/reports', managementOnly, controller.getReport);
router.get('/reports/export', managementOnly, controller.exportReport);

module.exports = router;
