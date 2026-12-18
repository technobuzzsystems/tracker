const db = require('../../config/database');
const AppError = require('../../utils/AppError');

/**
 * Log an event to the audit_logs table.
 * @param {Object} user - The user object from req.user
 * @param {string} module - The module name (e.g., 'Employee', 'Payroll')
 * @param {string} action - The action performed (e.g., 'Create', 'Update')
 * @param {string} recordId - Identifier for the affected record
 * @param {Object} oldValue - Previous state (or null)
 * @param {Object} newValue - New state (or null)
 * @param {string} status - 'Success' or 'Failed'
 * @param {Object} req - The Express request object (for IP and Device)
 */
exports.logEvent = async (user, module, action, recordId, oldValue, newValue, status, req) => {
    try {
        const userId = user?.id || null;
        const role = user?.roleName || user?.role || 'System';
        const companyId = user?.company_id || user?.companyId || null;
        const branchId = user?.branch_id || user?.branchId || null;
        
        const ipAddress = req?.ip || req?.connection?.remoteAddress || null;
        const device = req?.headers ? req.headers['user-agent'] : null;

        const query = `
            INSERT INTO audit_logs (
                user_id, role, company_id, branch_id, module, action, 
                record_id, old_value, new_value, status, ip_address, device
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `;

        const values = [
            userId, role, companyId, branchId, module, action,
            recordId, 
            oldValue ? JSON.stringify(oldValue) : null,
            newValue ? JSON.stringify(newValue) : null,
            status, ipAddress, device
        ];

        // We run this asynchronously without waiting for the response in most cases,
        // but we return the promise just in case it's awaited.
        return db.query(query, values);
    } catch (err) {
        console.error('Audit Log Error:', err);
        // We typically don't throw an error here to prevent blocking the main business logic
    }
};

/**
 * Get paginated audit logs with filters
 */
exports.getAuditLogs = async (query, user) => {
    const { page = 1, limit = 10, module, action, status, startDate, endDate } = query;
    const parsedLimit = parseInt(limit, 10);
    const parsedPage = parseInt(page, 10);
    const offset = (parsedPage - 1) * parsedLimit;

    let conditions = [];
    let values = [];
    let paramCount = 1;

    // Role-based filtering
    const userRole = (user.roleName || user.role).toUpperCase().replace(/ /g, '_');
    
    if (userRole !== 'SUPER_ADMIN') {
        if (user.company_id || user.companyId) {
            conditions.push(`a.company_id = $${paramCount}`);
            values.push(user.company_id || user.companyId);
            paramCount++;
        }
        if (userRole === 'BRANCH_ADMIN' && (user.branch_id || user.branchId)) {
            conditions.push(`a.branch_id = $${paramCount}`);
            values.push(user.branch_id || user.branchId);
            paramCount++;
        }
    }

    // Filters
    if (module) {
        conditions.push(`a.module = $${paramCount}`);
        values.push(module);
        paramCount++;
    }
    if (action) {
        conditions.push(`a.action = $${paramCount}`);
        values.push(action);
        paramCount++;
    }
    if (status) {
        conditions.push(`a.status = $${paramCount}`);
        values.push(status);
        paramCount++;
    }
    if (startDate && endDate) {
        conditions.push(`a.created_at BETWEEN $${paramCount} AND $${paramCount + 1}`);
        values.push(startDate, endDate);
        paramCount += 2;
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

    const countQuery = `SELECT COUNT(*) as total FROM audit_logs a ${whereClause}`;
    const dataQuery = `
        SELECT a.*, u.first_name, u.last_name, u.email 
        FROM audit_logs a
        LEFT JOIN users u ON a.user_id = u.id
        ${whereClause}
        ORDER BY a.created_at DESC
        LIMIT $${paramCount} OFFSET $${paramCount + 1}
    `;

    const dataValues = [...values, parsedLimit, offset];

    const [countResult, dataResult] = await Promise.all([
        db.query(countQuery, values),
        db.query(dataQuery, dataValues)
    ]);

    const total = parseInt(countResult.rows[0].total, 10);

    return {
        logs: dataResult.rows,
        pagination: {
            page: parseInt(page, 10),
            limit: parseInt(limit, 10),
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
};

/**
 * Get metrics for the dashboard
 */
exports.getAuditMetrics = async (user) => {
    let conditions = [];
    let values = [];
    let paramCount = 1;

    const userRole = (user.roleName || user.role).toUpperCase().replace(/ /g, '_');
    
    if (userRole !== 'SUPER_ADMIN') {
        if (user.company_id || user.companyId) {
            conditions.push(`company_id = $${paramCount}`);
            values.push(user.company_id || user.companyId);
            paramCount++;
        }
        if (userRole === 'BRANCH_ADMIN' && (user.branch_id || user.branchId)) {
            conditions.push(`branch_id = $${paramCount}`);
            values.push(user.branch_id || user.branchId);
            paramCount++;
        }
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const andWhereClause = conditions.length > 0 ? 'AND ' + conditions.join(' AND ') : '';

    const metricsQuery = `
        SELECT 
            COUNT(*) as total,
            SUM(CASE WHEN status = 'Failed' THEN 1 ELSE 0 END) as failed,
            SUM(CASE WHEN created_at >= CURRENT_DATE AND created_at < CURRENT_DATE + INTERVAL '1 day' THEN 1 ELSE 0 END) as today
        FROM audit_logs
        ${whereClause}
    `;

    const { rows } = await db.query(metricsQuery, values);

    return {
        totalActivities: parseInt(rows[0].total || 0, 10),
        failedActions: parseInt(rows[0].failed || 0, 10),
        todaysActivities: parseInt(rows[0].today || 0, 10)
    };
};
