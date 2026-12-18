const notificationService = require('./notification.service');
const AppError = require('../../utils/AppError');

exports.getSettings = async (req, res, next) => {
    try {
        const companyId = req.user.company_id;
        const settings = await notificationService.getSettings(companyId);
        res.status(200).json({ status: 'success', data: settings || {} });
    } catch (error) {
        next(error);
    }
};

exports.updateSettings = async (req, res, next) => {
    try {
        const companyId = req.user.company_id;
        const settings = await notificationService.updateSettings(companyId, req.body);
        res.status(200).json({ status: 'success', data: settings });
    } catch (error) {
        next(error);
    }
};

exports.getTemplates = async (req, res, next) => {
    try {
        const companyId = req.user.company_id;
        const templates = await notificationService.getTemplates(companyId);
        res.status(200).json({ status: 'success', data: templates });
    } catch (error) {
        next(error);
    }
};

exports.createTemplate = async (req, res, next) => {
    try {
        const companyId = req.user.company_id;
        const template = await notificationService.createTemplate(companyId, req.body);
        res.status(201).json({ status: 'success', data: template });
    } catch (error) {
        next(error);
    }
};

exports.updateTemplate = async (req, res, next) => {
    try {
        const companyId = req.user.company_id;
        const template = await notificationService.updateTemplate(req.params.id, companyId, req.body);
        if (!template) throw new AppError('Template not found or unauthorized', 404);
        res.status(200).json({ status: 'success', data: template });
    } catch (error) {
        next(error);
    }
};

exports.deleteTemplate = async (req, res, next) => {
    try {
        const companyId = req.user.company_id;
        const template = await notificationService.deleteTemplate(req.params.id, companyId);
        if (!template) throw new AppError('Template not found or unauthorized', 404);
        res.status(200).json({ status: 'success', data: template });
    } catch (error) {
        next(error);
    }
};

exports.getUserNotifications = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const data = await notificationService.getUserNotifications(userId, req.query);
        res.status(200).json({ status: 'success', data: data.notifications, total: data.total });
    } catch (error) {
        next(error);
    }
};

exports.markAsRead = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const notification = await notificationService.markAsRead(userId, req.params.id);
        if (!notification) throw new AppError('Notification not found', 404);
        res.status(200).json({ status: 'success', data: notification });
    } catch (error) {
        next(error);
    }
};

exports.markAllAsRead = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const notifications = await notificationService.markAllAsRead(userId);
        res.status(200).json({ status: 'success', data: notifications });
    } catch (error) {
        next(error);
    }
};

exports.broadcastNotification = async (req, res, next) => {
    try {
        const { title, message, targetRoles } = req.body;
        const result = await notificationService.broadcastNotification({
            senderId: req.user.id,
            senderRole: req.user.role,
            senderCompanyId: req.user.role === 'SUPER_ADMIN' ? null : req.user.company_id,
            title,
            message,
            targetRoles
        });
        res.status(200).json({ status: 'success', data: result });
    } catch (error) {
        next(error);
    }
};
