const dmsService = require('./dms.service');
const AppError = require('../../utils/AppError');

exports.createDocumentType = async (req, res, next) => {
    console.log("createDocumentType called with body:", req.body);
    try {
        const type = await dmsService.createDocumentType(req.body, req.user.company_id);
        res.status(201).json({ success: true, data: type });
    } catch (error) {
        next(error);
    }
};

exports.getDocumentTypes = async (req, res, next) => {
    try {
        const types = await dmsService.getDocumentTypes(req.user.company_id);
        res.status(200).json({ success: true, data: types });
    } catch (error) {
        next(error);
    }
};

exports.updateDocumentType = async (req, res, next) => {
    try {
        const type = await dmsService.updateDocumentType(req.params.id, req.body, req.user.company_id);
        res.status(200).json({ success: true, data: type });
    } catch (error) {
        next(error);
    }
};

exports.uploadEmployeeDocument = async (req, res, next) => {
    try {
        if (!req.file) {
            return next(new AppError('No document file uploaded', 400));
        }
        let { employee_id, document_type_id } = req.body;
        
        if (employee_id === 'me') {
            const db = require('../../config/database');
            const empRes = await db.query('SELECT id FROM employees WHERE user_id = $1 AND company_id = $2', [req.user.id, req.user.company_id]);
            if(empRes.rows.length === 0) {
                return next(new AppError('Employee profile not found for this user', 404));
            }
            employee_id = empRes.rows[0].id;
        }

        const db = require('../../config/database');
        const dtRes = await db.query('SELECT name FROM document_types WHERE id = $1', [document_type_id]);
        if (dtRes.rows.length > 0 && (dtRes.rows[0].name === 'Form 16 Part A' || dtRes.rows[0].name === 'Form 16') && req.file.mimetype === 'application/pdf') {
            const fs = require('fs');
            const pdfParse = require('pdf-parse');
            try {
                const dataBuffer = fs.readFileSync(req.file.path);
                const pdfData = await pdfParse(dataBuffer);
                const empRes2 = await db.query('SELECT pan_number FROM employees WHERE id = $1', [employee_id]);
                const empPan = empRes2.rows[0]?.pan_number;
                
                if (empPan && !pdfData.text.includes(empPan)) {
                    fs.unlinkSync(req.file.path);
                    return next(new AppError(`Validation Failed: The uploaded Form 16 Part A does not belong to this employee (PAN ${empPan} not found in document).`, 400));
                }
            } catch (err) {
                console.error("PDF Parsing error:", err);
            }
        }

        const allowMultiple = req.query.allowMultiple === 'true' || req.body.allowMultiple === 'true';

        const doc = await dmsService.uploadEmployeeDocument(
            employee_id, 
            document_type_id, 
            req.file, 
            req.user.id, 
            req.user.company_id,
            allowMultiple
        );
        res.status(201).json({ success: true, data: doc, message: 'Document uploaded successfully' });
    } catch (error) {
        next(error);
    }
};

exports.getPendingVerifications = async (req, res, next) => {
    try {
        const docs = await dmsService.getPendingVerifications(req.user.company_id);
        res.status(200).json({ success: true, data: docs });
    } catch (error) {
        next(error);
    }
};

exports.getEmployeeDocuments = async (req, res, next) => {
    try {
        let employee_id = req.params.employeeId;
        
        if (employee_id === 'me') {
            const db = require('../../config/database');
            const empRes = await db.query('SELECT id FROM employees WHERE user_id = $1 AND company_id = $2', [req.user.id, req.user.company_id]);
            if(empRes.rows.length === 0) {
                return res.status(200).json({ success: true, data: [] }); // return empty if no profile
            }
            employee_id = empRes.rows[0].id;
        }

        const docs = await dmsService.getEmployeeDocuments(employee_id, req.user.company_id);
        res.status(200).json({ success: true, data: docs });
    } catch (error) {
        next(error);
    }
};

exports.verifyDocument = async (req, res, next) => {
    try {
        const { status, remarks } = req.body;
        const doc = await dmsService.verifyDocument(req.params.id, status, remarks, req.user.id, req.user.company_id);
        res.status(200).json({ success: true, data: doc, message: 'Document verification updated' });
    } catch (error) {
        next(error);
    }
};

exports.deleteDocument = async (req, res, next) => {
    try {
        await dmsService.deleteDocument(req.params.id, req.user.id, req.user.company_id);
        res.status(200).json({ success: true, message: 'Document deleted' });
    } catch (error) {
        next(error);
    }
};

exports.uploadCompanyDocument = async (req, res, next) => {
    // Basic implementation
    res.status(501).json({ success: false, message: 'Not Implemented Yet' });
};

exports.getCompanyDocuments = async (req, res, next) => {
    res.status(501).json({ success: false, message: 'Not Implemented Yet' });
};

exports.getMissingDocumentsReport = async (req, res, next) => {
    try {
        const report = await dmsService.getMissingDocumentsReport(req.user.company_id || req.user.tenant_id);
        res.status(200).json({ success: true, data: report });
    } catch (error) {
        next(error);
    }
};

exports.getExpiringDocumentsReport = async (req, res, next) => {
    // implementation pending for expiring docs
    res.status(501).json({ success: false, message: 'Not Implemented Yet' });
};

exports.getDashboardStats = async (req, res, next) => {
    try {
        const stats = await dmsService.getDashboardStats(req.user.company_id);
        res.status(200).json({ success: true, data: stats });
    } catch (error) {
        next(error);
    }
};

exports.generateAndReleaseDocument = async (req, res, next) => {
    try {
        const { employeeId, templateId, documentName, htmlContent } = req.body;
        if (!employeeId || !htmlContent) {
            return next(new AppError('Missing required fields for generation', 400));
        }
        
        const doc = await dmsService.generateAndReleaseDocument(
            employeeId,
            templateId,
            documentName,
            htmlContent,
            req.user.id,
            req.user.company_id
        );
        
        res.status(201).json({ success: true, data: doc, message: 'Document generated and released successfully' });
    } catch (error) {
        console.error("ERROR IN generateAndReleaseDocument:", error);
        require('fs').appendFileSync('C:\\Users\\admin\\.gemini\\antigravity\\brain\\eee5002e-cea1-4585-98f5-c9a9e51a32a1\\scratch\\error.log', error.stack + '\n');
        next(error);
    }
};

exports.downloadDocument = async (req, res, next) => {
    try {
        const documentId = req.params.id;
        const employeeId = req.user.id; // Or resolve from user to employee
        const ipAddress = req.ip || req.connection.remoteAddress;

        const fileResult = await dmsService.downloadDocument(documentId, employeeId, ipAddress, req.user.company_id);
        
        res.download(fileResult.filePath, fileResult.fileName);
    } catch (error) {
        next(error);
    }
};
