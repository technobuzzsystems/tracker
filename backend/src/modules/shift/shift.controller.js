const catchAsync = require('../../utils/catchAsync');
const shiftService = require('./shift.service');

// ─── Helper ───────────────────────────────────────────────────────────────────
const sendSuccess = (res, data, message = 'Success', statusCode = 200) => {
  res.status(statusCode).json({ success: true, message, data });
};

// ─── Shift Templates ──────────────────────────────────────────────────────────

exports.getAllShifts = catchAsync(async (req, res) => {
  const result = await shiftService.getAllShifts(req.query, req.user);
  sendSuccess(res, result, 'Shifts retrieved successfully');
});

exports.getShift = catchAsync(async (req, res) => {
  const shift = await shiftService.getShiftById(req.params.id, req.user);
  sendSuccess(res, { shift }, 'Shift retrieved successfully');
});

exports.createShift = catchAsync(async (req, res) => {
  const shift = await shiftService.createShift(req.body, req.user);
  sendSuccess(res, { shift }, 'Shift created successfully', 201);
});

exports.updateShift = catchAsync(async (req, res) => {
  const shift = await shiftService.updateShift(req.params.id, req.body, req.user);
  sendSuccess(res, { shift }, 'Shift updated successfully');
});

exports.deleteShift = catchAsync(async (req, res) => {
  await shiftService.deleteShift(req.params.id, req.user);
  sendSuccess(res, null, 'Shift deleted successfully');
});

// ─── Assignments ──────────────────────────────────────────────────────────────

exports.getAllAssignments = catchAsync(async (req, res) => {
  const result = await shiftService.getAllAssignments(req.query, req.user);
  sendSuccess(res, result, 'Shift assignments retrieved successfully');
});

exports.assignShift = catchAsync(async (req, res) => {
  const assignment = await shiftService.assignShift(req.body, req.user);
  sendSuccess(res, { assignment }, 'Shift assigned successfully', 201);
});

exports.bulkAssignShift = catchAsync(async (req, res) => {
  const assignments = await shiftService.bulkAssignShift(req.body, req.user);
  sendSuccess(res, { assignments }, 'Shifts bulk assigned successfully', 201);
});

exports.getEmployeeShift = catchAsync(async (req, res) => {
  const assignment = await shiftService.getEmployeeShift(req.params.employeeId, req.user);
  sendSuccess(res, { assignment }, assignment ? 'Shift assignment found' : 'No shift assigned');
});

exports.removeAssignment = catchAsync(async (req, res) => {
  await shiftService.removeAssignment(req.params.id, req.user);
  sendSuccess(res, null, 'Assignment removed successfully');
});
