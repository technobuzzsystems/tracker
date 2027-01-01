const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const AppError = require('./utils/AppError');
const globalErrorHandler = require('./middlewares/errorHandler');

// Route imports
const healthRoutes = require('./modules/health/health.routes');
const authRoutes = require('./modules/auth/auth.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');
const employeeRoutes = require('./modules/employee/employee.routes');
const salaryStructureRoutes = require('./modules/salaryStructure/salaryStructure.routes');
const organizationRoutes = require('./modules/organization/organization.routes');
const departmentRoutes = require('./modules/department/department.routes');
const designationRoutes = require('./modules/designation/designation.routes');
const leaveRoutes = require('./modules/leave/leave.routes');
const leaveTypeRoutes = require('./modules/leaveType/leaveType.routes');
const attendanceRoutes = require('./modules/attendance/attendance.routes');
const overtimeRoutes = require('./modules/attendance/overtime.routes');
const compOffRoutes = require('./modules/attendance/compoff.routes');
const biometricRoutes = require('./modules/attendance/biometric.routes');
const payrollRoutes = require('./modules/payroll/payroll.routes');
const holidayRoutes = require('./modules/holiday/holiday.routes');
const settingsRoutes = require('./modules/settings/settings.routes');
const companyRoutes = require('./modules/company/company.routes');
const branchRoutes = require('./modules/branch/branch.routes');
const essRoutes = require('./modules/ess/ess.routes');
const salaryComponentRoutes = require('./modules/salaryComponent/salaryComponent.routes');
const shiftRoutes = require('./modules/shift/shift.routes');
const loansRoutes = require('./modules/loans/loans.routes');
const taxRoutes = require('./modules/tax/tax.routes');
const dmsRoutes = require('./modules/dms/dms.routes');
const performanceRoutes = require('./modules/performance/performance.routes');
const notificationRoutes = require('./modules/notification/notification.routes');
// Some field-only distributions omit the general reporting module.
const reportsRoutes = require('node:fs').existsSync(require('node:path').join(__dirname,'modules/reports/reports.routes.js'))
  ? require('./modules/reports/reports.routes')
  : (_req,res) => res.status(503).json({success:false,message:'General reports module unavailable.'});
const auditRoutes = require('./modules/audit/audit.routes');
const reimbursementRoutes = require('./modules/reimbursement/reimbursement.routes');
const complianceRoutes = require('./modules/compliance/compliance.routes');
const chatRoutes = require('./modules/chat/chat.routes');
const faceAttendanceRoutes = require('./modules/faceAttendance/faceAttendance.routes');
const workLocationRoutes = require('./modules/workLocation/workLocation.routes');
const workAreaTrackingRoutes = require('./modules/workAreaTracking/workAreaTracking.routes');
const swaggerUi = require('swagger-ui-express');
const swaggerJsdoc = require('swagger-jsdoc');

const app = express();

// Global Middlewares
// Set security HTTP headers (allow CDN for face recognition models & camera blob/data URLs)
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

// Development logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Routes
const API_VERSION = '/api/v1';

// Serve static files — documents require auth; public assets (logos) remain open
const path = require('path');
const authMiddleware = require('./middlewares/authMiddleware');
app.use('/uploads/documents', authMiddleware.protect, express.static(path.join(__dirname, '../uploads/documents')));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
app.use(`${API_VERSION}/uploads/documents`, authMiddleware.protect, express.static(path.join(__dirname, '../uploads/documents')));
app.use(`${API_VERSION}/uploads`, express.static(path.join(__dirname, '../uploads')));

// Body parser, reading data from body into req.body
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Implement CORS — restrict to known frontend origins
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:4200,http://localhost:4300')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    // Allow non-browser / same-origin tools (no Origin header)
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
}));
// app.options('*', cors());

// Routes


// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Payroll API',
      version: '1.0.0',
      description: 'API documentation for Payroll backend',
    },
    servers: [
      {
        url: `http://localhost:${process.env.PORT || 3000}`,
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
  },
  apis: ['./src/modules/**/*.routes.js'],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
app.use(`${API_VERSION}/docs`, swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use(`${API_VERSION}/health`, healthRoutes);
app.use(`${API_VERSION}/auth`, authRoutes);
app.use(`${API_VERSION}/dashboard`, dashboardRoutes);
app.use(`${API_VERSION}/employees`, employeeRoutes);
app.use(`${API_VERSION}/employees/:id/salary-structure`, salaryStructureRoutes);
app.use(`${API_VERSION}/organization`, organizationRoutes);
app.use(`${API_VERSION}/departments`, departmentRoutes);
app.use(`${API_VERSION}/designations`, designationRoutes);
app.use(`${API_VERSION}/leave-types`, leaveTypeRoutes);
app.use(`${API_VERSION}/leaves`, leaveRoutes);
app.use(`${API_VERSION}/attendance`, attendanceRoutes);
app.use(`${API_VERSION}/overtime`, overtimeRoutes);
app.use(`${API_VERSION}/comp-off`, compOffRoutes);
app.use(`${API_VERSION}/biometric`, biometricRoutes);
app.use(`${API_VERSION}/payroll`, payrollRoutes);
app.use(`${API_VERSION}/holidays`, holidayRoutes);
app.use(`${API_VERSION}/leave`, leaveRoutes);
app.use(`${API_VERSION}/settings`, settingsRoutes);
app.use(`${API_VERSION}/companies`, companyRoutes);
app.use(`${API_VERSION}/branches`, branchRoutes);
app.use(`${API_VERSION}/ess`, essRoutes);
app.use(`${API_VERSION}/salary-components`, salaryComponentRoutes);
app.use(`${API_VERSION}/shifts`, shiftRoutes);
app.use(`${API_VERSION}/loans`, loansRoutes);
app.use(`${API_VERSION}/tax`, taxRoutes);
app.use(`${API_VERSION}/dms`, dmsRoutes);
app.use(`${API_VERSION}/performance`, performanceRoutes);
app.use(`${API_VERSION}/notifications`, notificationRoutes);
app.use(`${API_VERSION}/reports`, reportsRoutes);
app.use(`${API_VERSION}/audit-logs`, auditRoutes);
app.use(`${API_VERSION}/reimbursement`, reimbursementRoutes);
app.use(`${API_VERSION}/compliance`, complianceRoutes);
app.use(`${API_VERSION}/chat`, chatRoutes);
app.use(`${API_VERSION}/face-attendance`, faceAttendanceRoutes);
app.use(`${API_VERSION}/work-locations`, workLocationRoutes);
app.use(`${API_VERSION}/work-area-tracking`, workAreaTrackingRoutes);
app.use(`${API_VERSION}/field-operations`, require('./modules/fieldOperations/fieldOperations.routes'));

// Handle unhandled routes
app.use((req, res, next) => {
  next(new AppError(`Can't find ${req.originalUrl} on this server!`, 404));
});

// Global Error Handling Middleware
app.use(globalErrorHandler);

module.exports = app;
