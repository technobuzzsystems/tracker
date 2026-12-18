try {
  require('./src/modules/attendance/biometric.upload.js');
  require('./src/modules/attendance/biometric.controller.js');
  require('./src/modules/attendance/biometric.routes.js');
  require('./src/modules/attendance/biometric.import.service.js');
  require('./src/modules/attendance/biometric.processing.service.js');
  require('./src/modules/attendance/attendance_policy.service.js');
  console.log("All files loaded successfully.");
} catch(e) {
  console.error(e);
  process.exit(1);
}
