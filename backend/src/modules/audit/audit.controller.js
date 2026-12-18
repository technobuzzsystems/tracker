const auditService = require('./audit.service');
const AppError = require('../../utils/AppError');

exports.getAuditLogs = async (req, res, next) => {
    try {
        const result = await auditService.getAuditLogs(req.query, req.user);
        res.status(200).json({
            status: 'success',
            data: result
        });
    } catch (error) {
        next(new AppError(error.message, 500));
    }
};

exports.getAuditMetrics = async (req, res, next) => {
    try {
        const metrics = await auditService.getAuditMetrics(req.user);
        res.status(200).json({
            status: 'success',
            data: metrics
        });
    } catch (error) {
        next(new AppError(error.message, 500));
    }
};
