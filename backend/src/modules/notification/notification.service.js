const db = require('../../config/database');
const AppError = require('../../utils/AppError');

const ADMIN_ROLES = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'];

// -----------------------------------------
// NOTIFICATION SETTINGS
// -----------------------------------------
exports.getSettings = async (companyId) => {
    const q = 'SELECT * FROM notification_settings WHERE company_id = $1';
    const { rows } = await db.query(q, [companyId]);
    return rows[0] || null;
};

exports.updateSettings = async (companyId, data) => {
    let q = 'SELECT * FROM notification_settings WHERE company_id = $1';
    let { rows } = await db.query(q, [companyId]);
    
    if (rows.length === 0) {
        const iQ = `INSERT INTO notification_settings (company_id, email_enabled, sms_enabled, in_app_enabled, push_enabled) 
                    VALUES ($1, $2, $3, $4, $5) RETURNING *`;
        const res = await db.query(iQ, [companyId, data.email_enabled, data.sms_enabled, data.in_app_enabled, data.push_enabled]);
        return res.rows[0];
    } else {
        const uQ = `UPDATE notification_settings 
                    SET email_enabled = $1, sms_enabled = $2, in_app_enabled = $3, push_enabled = $4, updated_at = CURRENT_TIMESTAMP
                    WHERE company_id = $5 RETURNING *`;
        const res = await db.query(uQ, [data.email_enabled, data.sms_enabled, data.in_app_enabled, data.push_enabled, companyId]);
        return res.rows[0];
    }
};

// -----------------------------------------
// NOTIFICATION TEMPLATES
// -----------------------------------------
exports.getTemplates = async (companyId) => {
    const q = `SELECT * FROM notification_templates WHERE company_id = $1 OR company_id IS NULL AND deleted_at IS NULL`;
    const { rows } = await db.query(q, [companyId]);
    return rows;
};

exports.createTemplate = async (companyId, data) => {
    const q = `INSERT INTO notification_templates (company_id, title, message, module, notification_type, channel) 
               VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`;
    const values = [companyId, data.title, data.message, data.module, data.notification_type, data.channel || 'IN_APP'];
    const { rows } = await db.query(q, values);
    return rows[0];
};

exports.updateTemplate = async (id, companyId, data) => {
    const q = `UPDATE notification_templates 
               SET title = $1, message = $2, module = $3, notification_type = $4, channel = $5, updated_at = CURRENT_TIMESTAMP
               WHERE id = $6 AND (company_id = $7 OR company_id IS NULL) AND deleted_at IS NULL RETURNING *`;
    const values = [data.title, data.message, data.module, data.notification_type, data.channel, id, companyId];
    const { rows } = await db.query(q, values);
    return rows[0];
};

exports.deleteTemplate = async (id, companyId) => {
    const q = `UPDATE notification_templates SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1 AND company_id = $2 RETURNING *`;
    const { rows } = await db.query(q, [id, companyId]);
    return rows[0];
};

// -----------------------------------------
// NOTIFICATIONS
// -----------------------------------------
exports.getUserNotifications = async (userId, query) => {
    const { unreadOnly = false, limit = 50, page = 1 } = query;
    const offset = (page - 1) * limit;

    let conditions = ['recipient_id = $1', 'deleted_at IS NULL'];
    const values = [userId];
    let paramIndex = 2;

    if (String(unreadOnly) === 'true') {
        conditions.push(`read_status = false`);
    }

    const whereClause = 'WHERE ' + conditions.join(' AND ');

    const countQ = `SELECT COUNT(*) AS total FROM notifications ${whereClause}`;
    const dataQ = `SELECT * FROM notifications ${whereClause} ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    
    values.push(limit, offset);

    const [countR, dataR] = await Promise.all([
        db.query(countQ, values.slice(0, paramIndex - 1)),
        db.query(dataQ, values)
    ]);

    return {
        notifications: dataR.rows,
        total: parseInt(countR.rows[0].total, 10)
    };
};

exports.markAsRead = async (userId, notificationId) => {
    const q = `UPDATE notifications SET read_status = true, read_at = CURRENT_TIMESTAMP 
               WHERE id = $1 AND recipient_id = $2 RETURNING *`;
    const { rows } = await db.query(q, [notificationId, userId]);
    return rows[0];
};

exports.markAllAsRead = async (userId) => {
    const q = `UPDATE notifications SET read_status = true, read_at = CURRENT_TIMESTAMP 
               WHERE recipient_id = $1 AND read_status = false RETURNING *`;
    const { rows } = await db.query(q, [userId]);
    return rows;
};

// -----------------------------------------
// NOTIFICATION ENGINE (Internal Use)
// -----------------------------------------
exports.broadcastNotification = async (data) => {
    const { senderId, senderRole, senderCompanyId, senderBranchId, title, message, targetRoles } = data;
    const client = await db.pool.connect();
    try {
        await client.query('BEGIN');
        
        let conditions = ['u.deleted_at IS NULL', 'u.is_active = true'];
        let values = [];
        let paramIndex = 1;
        
        if (senderCompanyId) {
            conditions.push(`u.company_id = $${paramIndex}`);
            values.push(senderCompanyId);
            paramIndex++;
        }
        
        if (senderBranchId) {
            conditions.push(`u.branch_id = $${paramIndex}`);
            values.push(senderBranchId);
            paramIndex++;
        }
        
        // Convert targetRoles to postgres array
        if (targetRoles && targetRoles.length > 0) {
            const rolePlaceholders = targetRoles.map((_, i) => `$${paramIndex + i}`).join(',');
            conditions.push(`UPPER(REPLACE(r.name, ' ', '_')) IN (${rolePlaceholders})`);
            const normalizedRoles = targetRoles.map(r => r.toUpperCase().replace(/ /g, '_'));
            values.push(...normalizedRoles);
            paramIndex += targetRoles.length;
        }

        const query = `
            SELECT u.id, r.name as role_name 
            FROM users u
            JOIN roles r ON u.role_id = r.id
            WHERE ${conditions.join(' AND ')}
        `;
        const { rows } = await client.query(query, values);
        
        let inserted = 0;
        if (rows.length > 0) {
            const insertValues = [];
            const placeholders = [];
            let insertParam = 1;
            
            for (const user of rows) {
                placeholders.push(`($${insertParam}, $${insertParam+1}, $${insertParam+2}, $${insertParam+3}, $${insertParam+4}, $${insertParam+5})`);
                insertValues.push(user.id, user.role_name, title, message, 'IN_APP', 'Announcement');
                insertParam += 6;
            }
            
            const insertQuery = `
                INSERT INTO notifications (recipient_id, recipient_role, title, message, channel, related_module)
                VALUES ${placeholders.join(', ')}
            `;
            const result = await client.query(insertQuery, insertValues);
            inserted = result.rowCount;
        }
        
        await client.query('COMMIT');
        return { success: true, count: inserted };
    } catch (e) {
        await client.query('ROLLBACK');
        console.error('[Broadcast Engine Error]', e);
        throw e;
    } finally {
        client.release();
    }
};

exports.sendNotification = async ({ companyId, recipientId, recipientRole, module, notificationType, data, relatedModule, relatedModuleId }) => {
    try {
        // 1. Fetch Template
        const tQ = `SELECT * FROM notification_templates 
                    WHERE notification_type = $1 AND (company_id = $2 OR company_id IS NULL) AND deleted_at IS NULL LIMIT 1`;
        const { rows: tRows } = await db.query(tQ, [notificationType, companyId]);
        let template = tRows[0];
        
        // Fallback to basic message if no template defined
        if (!template) {
            console.log(`[Notification Engine] No template found for ${notificationType}. Using fallback.`);
            template = {
                title: 'System Notification',
                message: `Status update: {{status}}`,
                channel: 'IN_APP',
                id: null
            };
            if (notificationType === 'LEAVE_APPROVED') {
                template.title = 'Leave Approved';
                template.message = 'Your leave request has been approved.';
            } else if (notificationType === 'LEAVE_REJECTED') {
                template.title = 'Leave Rejected';
                template.message = 'Your leave request has been rejected.';
            } else if (notificationType === 'PAYSLIP_GENERATED') {
                template.title = 'Payslip Generated';
                template.message = 'Your payslip for {{payMonth}}/{{payYear}} was generated. Please go and check.';
            }
        }

        // 2. Render Template (Simple string replacement)
        let title = template.title;
        let message = template.message;
        for (const [key, value] of Object.entries(data || {})) {
            const regex = new RegExp(`{{${key}}}`, 'g');
            title = title.replace(regex, value);
            message = message.replace(regex, value);
        }

        // 3. Fetch Settings
        const sQ = `SELECT * FROM notification_settings WHERE company_id = $1`;
        const { rows: sRows } = await db.query(sQ, [companyId]);
        const settings = sRows[0] || { email_enabled: true, sms_enabled: true, in_app_enabled: true };

        // 4. Save In-App Notification if enabled
        let notification = null;
        if (settings.in_app_enabled && (template.channel === 'IN_APP' || template.channel === 'ALL')) {
            const iQ = `INSERT INTO notifications (recipient_id, recipient_role, template_id, title, message, channel, related_module, related_module_id)
                        VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`;
            const iValues = [recipientId, recipientRole, template.id, title, message, 'IN_APP', relatedModule, relatedModuleId];
            const { rows } = await db.query(iQ, iValues);
            notification = rows[0];
        }

        // Future enhancements: Mock email/sms sending if template.channel is EMAIL/SMS and settings enabled
        if (settings.email_enabled && (template.channel === 'EMAIL' || template.channel === 'ALL')) {
            console.log(`[Notification Engine] Mock Sending EMAIL to ${recipientId}: ${title}`);
        }
        if (settings.sms_enabled && (template.channel === 'SMS' || template.channel === 'ALL')) {
            console.log(`[Notification Engine] Mock Sending SMS to ${recipientId}: ${title}`);
        }

        return notification;
    } catch (e) {
        console.error('[Notification Engine Error]', e);
    }
};
