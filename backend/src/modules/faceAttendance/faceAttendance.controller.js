const catchAsync = require('../../utils/catchAsync');
const faceAttendanceService = require('./faceAttendance.service');

exports.getMyStatus = catchAsync(async (req, res) => {
  const data = await faceAttendanceService.getMyFaceAndGeoStatus(req.user, req.query);
  res.status(200).json({
    success: true,
    data
  });
});

exports.enrolSelf = catchAsync(async (req, res) => {
  const data = await faceAttendanceService.enrolSelfFace(req.user, req.body);
  res.status(200).json({
    success: true,
    message: 'Face registered successfully!',
    data
  });
});

exports.essPunch = catchAsync(async (req, res) => {
  const result = await faceAttendanceService.essFaceGeoPunch(req.user, req.body);
  res.status(200).json({
    success: true,
    message: result.message || (result.action === 'punch_in'
      ? 'Punched in with Face & Geolocation successfully!'
      : 'Punched out with Face & Geolocation successfully!'),
    data: result
  });
});

exports.getBranchEmployees = catchAsync(async (req, res) => {
  const employees = await faceAttendanceService.getBranchEmployeesForFaceAttendance(req.user, req.query);
  res.status(200).json({
    success: true,
    data: {
      employees
    }
  });
});

exports.enrolEmployee = catchAsync(async (req, res) => {
  const data = await faceAttendanceService.enrolEmployeeFaceByAdmin(req.user, req.params.employeeId, req.body);
  res.status(200).json({
    success: true,
    message: `Face registered for ${data.fullName} (${data.employeeCode}) • ID: ${data.face_id_code}`,
    data
  });
});

exports.deleteEmployeeFace = catchAsync(async (req, res) => {
  const data = await faceAttendanceService.deleteEmployeeFaceByAdmin(req.user, req.params.employeeId);
  res.status(200).json({
    success: true,
    message: 'Employee face template removed.',
    data
  });
});

exports.kioskScanPunch = catchAsync(async (req, res) => {
  const result = await faceAttendanceService.kioskIdentifyAndPunch(req.user, req.body);
  res.status(200).json({
    success: true,
    message: result.message,
    data: result
  });
});

exports.groupPhotoPunch = catchAsync(async (req, res) => {
  const result = await faceAttendanceService.groupPhotoIdentifyAndPunch(req.user, req.body);
  res.status(200).json({
    success: true,
    message: result.message,
    data: result
  });
});

exports.adminBulkPunch = catchAsync(async (req, res) => {
  const result = await faceAttendanceService.adminBulkFacePunch(req.user, req.body);
  res.status(200).json({
    success: true,
    message: `Successfully marked attendance for ${result.markedCount} employees!`,
    data: result
  });
});

exports.getGeofences = catchAsync(async (req, res) => {
  const geofences = await faceAttendanceService.getGeofences(req.user);
  res.status(200).json({
    success: true,
    data: {
      geofences
    }
  });
});

exports.saveGeofence = catchAsync(async (req, res) => {
  const data = await faceAttendanceService.saveGeofence(req.user, req.body);
  res.status(200).json({
    success: true,
    message: 'Geofence saved successfully!',
    data
  });
});

exports.deleteGeofence = catchAsync(async (req, res) => {
  const data = await faceAttendanceService.deleteGeofence(req.user, req.params.id);
  res.status(200).json({
    success: true,
    message: 'Geofence deleted.',
    data
  });
});
