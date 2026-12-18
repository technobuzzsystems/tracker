const biometricImportService = require('./biometric.import.service');
const biometricProcessingService = require('./biometric.processing.service');
const AppError = require('../../utils/AppError');
const catchAsync = require('../../utils/catchAsync');

exports.downloadTemplate = (req, res) => {
  const excelBuffer = biometricImportService.generateBiometricTemplate();

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    'attachment; filename=' + 'biometric_punch_log_template.xlsx'
  );

  res.send(excelBuffer);
};

exports.previewImport = catchAsync(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Please upload an Excel file', 400));
  }

  const result = await biometricImportService.previewBiometricImport(
    req.file.buffer,
    req.file.originalname,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Preview successful',
    data: result,
  });
});

exports.confirmImport = catchAsync(async (req, res, next) => {
  const { importSessionId } = req.body;

  if (!importSessionId) {
    return next(new AppError('Import session ID is required', 400));
  }

  const result = await biometricImportService.confirmBiometricImport(
    importSessionId,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Import confirmed',
    data: result,
  });
});

exports.processImport = catchAsync(async (req, res, next) => {
  const { importSessionId } = req.body;

  if (!importSessionId) {
    return next(new AppError('Import session ID is required', 400));
  }

  const result = await biometricProcessingService.processSession(
    importSessionId,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Import processed successfully',
    data: result,
  });
});

exports.downloadErrors = catchAsync(async (req, res, next) => {
  const { sessionId } = req.params;

  if (!sessionId) {
    return next(new AppError('Session ID is required', 400));
  }

  const excelBuffer = await biometricImportService.getBiometricImportErrors(sessionId);

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    'attachment; filename=' + `biometric_import_errors_${sessionId}.xlsx`
  );

  res.send(excelBuffer);
});

exports.getImportHistory = catchAsync(async (req, res, next) => {
  const result = await biometricImportService.getBiometricImportHistory(req.query);

  res.status(200).json({
    success: true,
    message: 'History fetched',
    data: result,
  });
});
