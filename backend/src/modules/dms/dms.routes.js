const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const dmsController = require('./dms.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const adminRoles = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR'];

// Multer Config — sanitize filenames
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, '../../../uploads/documents'));
    },
    filename: (req, file, cb) => {
        const safeBase = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
        cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeBase}`);
    }
});
const upload = multer({ 
    storage, 
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});

router.use((req, res, next) => authMiddleware.protect(req, res, next));

// Document Types (Admin)
router.post('/types', authMiddleware.restrictTo(...adminRoles), dmsController.createDocumentType);
router.get('/types', dmsController.getDocumentTypes);
router.put('/types/:id', authMiddleware.restrictTo(...adminRoles), dmsController.updateDocumentType);

// Document Generation & Download
router.post('/generate', authMiddleware.restrictTo(...adminRoles), dmsController.generateAndReleaseDocument);
router.get('/download/:id', dmsController.downloadDocument);

// Employee Documents
router.post('/upload', upload.single('document'), dmsController.uploadEmployeeDocument);
router.get('/pending-verifications', authMiddleware.restrictTo(...adminRoles), dmsController.getPendingVerifications);
router.get('/employee/:employeeId', dmsController.getEmployeeDocuments);
router.patch('/verify/:id', authMiddleware.restrictTo(...adminRoles), dmsController.verifyDocument);
router.delete('/:id', dmsController.deleteDocument);

// Company Documents
router.post('/company/upload', authMiddleware.restrictTo(...adminRoles), upload.single('document'), dmsController.uploadCompanyDocument);
router.get('/company', authMiddleware.restrictTo(...adminRoles), dmsController.getCompanyDocuments);

// MIS & Reports
router.get('/reports/dashboard-stats', authMiddleware.restrictTo(...adminRoles), dmsController.getDashboardStats);
router.get('/reports/missing', authMiddleware.restrictTo(...adminRoles), dmsController.getMissingDocumentsReport);
router.get('/reports/expiring', authMiddleware.restrictTo(...adminRoles), dmsController.getExpiringDocumentsReport);

module.exports = router;
