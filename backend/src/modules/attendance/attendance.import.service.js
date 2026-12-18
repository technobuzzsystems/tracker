const xlsx = require('xlsx');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');

const MAX_ROWS = 1000;

// Safe date normalizer: handles YYYY-MM-DD, Date objects, and numeric Excel serial dates safely without timezone shift
const normalizeAttendanceDate = (value) => {
  if (value === null || value === undefined || String(value).trim() === '') {
    return null;
  }

  // B. JavaScript Date
  if (value instanceof Date) {
    if (isNaN(value)) return null;
    const yyyy = value.getFullYear();
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    const dd = String(value.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  // C. number & D. numeric string
  const strVal = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(strVal)) {
    const numVal = Number(strVal);
    if (numVal > 0 && isFinite(numVal)) {
      try {
        const parsed = xlsx.SSF.parse_date_code(numVal);
        if (parsed) {
          const { y, m, d } = parsed;
          if (y > 1900 && y < 2100) {
            return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          }
        }
      } catch (e) {
        // Fall through
      }
    }
  }

  // E. exact YYYY-MM-DD string
  if (/^\d{4}-\d{2}-\d{2}$/.test(strVal)) {
    const [y, m, d] = strVal.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    if (dateObj.getFullYear() === y && dateObj.getMonth() === m - 1 && dateObj.getDate() === d) {
      return strVal;
    }
  }

  // F. anything else
  return null;
};

exports.normalizeAttendanceDate = normalizeAttendanceDate;

// Safe time normalizer: handles Excel decimal time (0.6666...), 12-hour AM/PM, single digits, and ISO time strings
const normalizeTimeString = (value) => {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    const hh = String(value.getHours()).padStart(2, '0');
    const mm = String(value.getMinutes()).padStart(2, '0');
    const ss = String(value.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  const rawStr = String(value).trim();

  if (typeof value === 'number' || (/^\d*(\.\d+)?$/.test(rawStr) && !rawStr.includes(':'))) {
    const num = Number(value);
    if (!isNaN(num) && num >= 0 && num < 1) {
      const totalSeconds = Math.round(num * 86400);
      const hours = Math.floor(totalSeconds / 3600) % 24;
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
  }

  let str = rawStr;
  if (!str) return null;

  if (str.includes('T') || str.includes(' ')) {
    const timePart = str.split(/[T ]/).pop().trim();
    if (timePart.includes(':')) {
      str = timePart.split('.')[0];
    }
  }

  let isPm = false;
  let isAm = false;
  if (/am/i.test(str)) {
    isAm = true;
    str = str.replace(/am/i, '').trim();
  } else if (/pm/i.test(str)) {
    isPm = true;
    str = str.replace(/pm/i, '').trim();
  }

  const parts = str.split(':');
  if (parts.length >= 2 && parts.length <= 3) {
    let h = parseInt(parts[0], 10);
    let m = parseInt(parts[1], 10);
    let s = parts.length === 3 ? parseInt(parts[2], 10) : 0;

    if (isNaN(h) || isNaN(m) || isNaN(s)) return null;

    if (isPm && h < 12) h += 12;
    if (isAm && h === 12) h = 0;

    if (h >= 0 && h < 24 && m >= 0 && m < 60 && s >= 0 && s < 60) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
  }

  return null;
};

exports.normalizeTimeString = normalizeTimeString;


const requiredColumns = [
  'Employee Code',
  'Attendance Date',
  'Status'
];
const optionalColumns = ['Check In', 'Check Out', 'Remarks'];

exports.generateTemplate = () => {
  const wb = xlsx.utils.book_new();

  // Attendance Data Sheet
  const wsData = [
    requiredColumns.concat(optionalColumns),
    ['EMP001', '2026-07-01', 'present', '09:00', '18:00', 'On time'],
    ['EMP002', '2026-07-01', 'absent', '', '', 'Sick leave']
  ];
  const ws = xlsx.utils.aoa_to_sheet(wsData);
  xlsx.utils.book_append_sheet(wb, ws, 'Attendance Data');

  // Instructions Sheet
  const instructionsData = [
    ['Field', 'Type', 'Description'],
    ['Employee Code', 'Required', 'Unique identifier for the employee'],
    ['Attendance Date', 'Required', 'Format YYYY-MM-DD'],
    ['Status', 'Required', 'Must be: present, absent, half_day, on_leave'],
    ['Check In', 'Conditional', 'Format HH:MM (24-hour). Required if Status is present or half_day. Must be blank if absent or on_leave.'],
    ['Check Out', 'Conditional', 'Format HH:MM (24-hour). Required if Status is present or half_day. Must be blank if absent or on_leave.'],
    ['Remarks', 'Optional', 'Any additional comments'],
    [],
    ['Note', '', 'Maximum 1000 records per upload.'],
    ['Note', '', 'Duplicate Employee Code + Date combinations are not allowed.']
  ];
  const wsInstructions = xlsx.utils.aoa_to_sheet(instructionsData);
  xlsx.utils.book_append_sheet(wb, wsInstructions, 'Instructions');

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

exports.previewImport = async (fileBuffer, originalName, userId) => {
  let wb;
  try {
    wb = xlsx.read(fileBuffer, { type: 'buffer' });
  } catch (error) {
    throw new AppError('Invalid Excel file', 400);
  }

  if (wb.SheetNames.length === 0) {
    throw new AppError('Workbook contains no worksheets', 400);
  }

  const ws = wb.Sheets[wb.SheetNames[0]]; // usually "Attendance Data"
  const rawData = xlsx.utils.sheet_to_json(ws, { defval: '' });

  if (rawData.length === 0) {
    throw new AppError('Worksheet contains no data', 400);
  }

  if (rawData.length > MAX_ROWS) {
    throw new AppError(`Maximum ${MAX_ROWS} rows allowed per upload`, 400);
  }

  const headers = Object.keys(rawData[0] || {});
  const missingColumns = requiredColumns.filter(col => !headers.includes(col));
  if (missingColumns.length > 0) {
    throw new AppError(`Missing required columns: ${missingColumns.join(', ')}`, 400);
  }

  // Fetch active employees
  let dbEmployees;
  try {
    dbEmployees = await db.query(`
      SELECT id, employee_code 
      FROM employees 
      WHERE deleted_at IS NULL AND status != 'terminated'
    `);
  } catch (err) {
    throw new AppError('Failed to fetch employees from database', 500);
  }
  
  const empCodeMap = new Map(dbEmployees.rows.map(e => [e.employee_code.toLowerCase().trim(), e.id]));

  const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const validStatuses = ['present', 'absent', 'half_day', 'on_leave'];

  // Validations per row — collect all field-level errors first
  const processedRows = [];
  const excelCombinations = new Set();

  rawData.forEach((row, index) => {
    const rowNumber = index + 2;
    const errors = [];
    const normalized = {};

    const getVal = (col) => (row[col] !== undefined && row[col] !== null ? String(row[col]).trim() : '');

    const empCode = getVal('Employee Code');
    const date = getVal('Attendance Date');
    const status = getVal('Status').toLowerCase();
    const checkIn = getVal('Check In');
    const checkOut = getVal('Check Out');
    const remarks = getVal('Remarks');

    // Skip completely empty rows
    if (!empCode && !date && !status && !checkIn && !checkOut && !remarks) {
        return;
    }

    // Employee Code validation
    if (!empCode) errors.push('Employee Code is required');
    let resolvedEmployeeId = null;
    if (empCode) {
      const lowerCode = empCode.toLowerCase().trim();
      if (!empCodeMap.has(lowerCode)) {
        errors.push(`Employee Code ${empCode} not found`);
      } else {
        resolvedEmployeeId = empCodeMap.get(lowerCode);
        normalized.employeeId = resolvedEmployeeId;
      }
    }

    // Date validation strictly using normalizeAttendanceDate
    const normalizedDate = exports.normalizeAttendanceDate(date);
    if (!normalizedDate) {
      errors.push('Attendance Date must be in YYYY-MM-DD format');
    } else {
      normalized.date = normalizedDate;
    }

    // Status validation
    if (!status) errors.push('Status is required');
    else if (!validStatuses.includes(status)) errors.push(`Invalid Status '${status}'`);
    else normalized.status = status;

    // Check in/out validation
    if (status === 'present' || status === 'half_day') {
      if (!checkIn) errors.push('Check In is required for present/half_day');
      else if (!timeRegex.test(checkIn)) errors.push('Check In must be HH:MM format');
      else normalized.checkIn = checkIn;

      if (!checkOut) errors.push('Check Out is required for present/half_day');
      else if (!timeRegex.test(checkOut)) errors.push('Check Out must be HH:MM format');
      else normalized.checkOut = checkOut;
      
      if (checkIn && checkOut && timeRegex.test(checkIn) && timeRegex.test(checkOut)) {
          if (checkOut <= checkIn) {
              errors.push('Check Out must be strictly after Check In');
          }
      }
    } else if (status === 'absent' || status === 'on_leave') {
      if (checkIn || checkOut) {
        errors.push(`Check In and Check Out must be blank for ${status}`);
      }
    }

    normalized.employeeCode = empCode;
    normalized.remarks = remarks || null;

    // Excel-internal duplicate checking (uses UUID:date key)
    if (resolvedEmployeeId && normalized.date) {
        const comboKey = `${String(resolvedEmployeeId).trim()}:${normalized.date}`;
        if (excelCombinations.has(comboKey)) {
            errors.push(`Duplicate Employee Code and Attendance Date in Excel file`);
        }
        excelCombinations.add(comboKey);
    }

    processedRows.push({
      rowNumber,
      employeeCode: empCode,
      date: normalized.date || '', // ensure canonical date is returned in preview
      status,
      errors,
      normalized
    });
  });

  // -------------------------------------------------------
  // DB duplicate checking in bulk.
  // Uses ANY($1::uuid[]) + date::text cast to avoid pg driver
  // timezone conversion that causes Set key mismatches.
  // -------------------------------------------------------
  const resolvedEmployeeIds = [...new Set(
    processedRows
      .filter(r => r.normalized.employeeId && r.normalized.date)
      .map(r => r.normalized.employeeId)
  )];

  const resolvedDates = processedRows
    .filter(r => r.normalized.date)
    .map(r => r.normalized.date)
    .sort();

  if (resolvedEmployeeIds.length > 0 && resolvedDates.length > 0) {
    const minDate = resolvedDates[0];
    const maxDate = resolvedDates[resolvedDates.length - 1];

    try {
      const existingAttendanceResult = await db.query(`
        SELECT
          employee_id,
          date::text AS attendance_date
        FROM attendance
        WHERE deleted_at IS NULL
          AND employee_id = ANY($1::uuid[])
          AND date BETWEEN $2::date AND $3::date
      `, [resolvedEmployeeIds, minDate, maxDate]);

      // Build Set using colon-separated key. date::text from PostgreSQL
      // returns 'YYYY-MM-DD' string directly — no timezone conversion.
      const existingAttendanceSet = new Set(
        existingAttendanceResult.rows.map(row =>
          `${String(row.employee_id).trim()}:${String(row.attendance_date).trim()}`
        )
      );

      // Remove rows that conflict with existing DB records so they are skipped by default
      for (let i = processedRows.length - 1; i >= 0; i--) {
        const row = processedRows[i];
        if (row.normalized.employeeId && row.normalized.date) {
          const attendanceKey = `${String(row.normalized.employeeId).trim()}:${row.normalized.date}`;
          if (existingAttendanceSet.has(attendanceKey)) {
            processedRows.splice(i, 1);
          }
        }
      }
    } catch (err) {
      throw new AppError('Failed to validate against existing database records', 500);
    }
  }

  // Finalize valid/invalid counts AFTER all error checks (including DB duplicates)
  let validCount = 0;
  let invalidCount = 0;
  processedRows.forEach(r => {
    r.valid = r.errors.length === 0;
    if (r.valid) validCount++;
    else invalidCount++;
  });

  // Persist session and rows
  const dbClient = await db.pool.connect();
  let importSessionId;
  try {
    await dbClient.query('BEGIN');
    
    const sessionRes = await dbClient.query(`
      INSERT INTO attendance_import_sessions 
      (uploaded_by, original_file_name, total_rows, valid_rows, invalid_rows, expires_at)
      VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '2 hours')
      RETURNING id
    `, [userId, originalName, processedRows.length, validCount, invalidCount]);
    
    importSessionId = sessionRes.rows[0].id;

    const rowInsertQuery = `
      INSERT INTO attendance_import_rows 
      (import_session_id, row_number, normalized_data, is_valid, validation_errors)
      VALUES ($1, $2, $3, $4, $5)
    `;

    for (const row of processedRows) {
      await dbClient.query(rowInsertQuery, [
        importSessionId,
        row.rowNumber,
        row.normalized,
        row.valid,
        JSON.stringify(row.errors)
      ]);
    }

    await dbClient.query('COMMIT');
  } catch (error) {
    await dbClient.query('ROLLBACK');
    throw error;
  } finally {
    dbClient.release();
  }

  return {
    totalRows: processedRows.length,
    validRows: validCount,
    invalidRows: invalidCount,
    rows: processedRows.map(r => ({
      rowNumber: r.rowNumber,
      employeeCode: r.employeeCode,
      date: r.date,
      status: r.status,
      valid: r.valid,
      errors: r.errors
    })),
    importSessionId
  };
};

exports.confirmImport = async (importSessionId, userId) => {
  const client = await db.pool.connect();
  
  try {
    await client.query('BEGIN');

    // Lock session
    const sessionRes = await client.query(`
      SELECT * FROM attendance_import_sessions 
      WHERE id = $1 FOR UPDATE
    `, [importSessionId]);

    if (sessionRes.rows.length === 0) {
      throw new AppError('Import session not found', 404);
    }

    const session = sessionRes.rows[0];

    if (session.status !== 'pending') {
      throw new AppError('Import session has already been processed', 400);
    }

    if (new Date() > new Date(session.expires_at)) {
      throw new AppError('Import session has expired', 400);
    }

    // Get valid rows
    const rowsRes = await client.query(`
      SELECT * FROM attendance_import_rows 
      WHERE import_session_id = $1 AND is_valid = true
      ORDER BY row_number ASC
    `, [importSessionId]);

    const validRows = rowsRes.rows;

    if (validRows.length === 0) {
      throw new AppError('No valid rows to import', 400);
    }

    // -------------------------------------------------------
    // Re-check existing DB records at confirm time.
    // Instead of aborting on duplicates, skip them row-by-row
    // so the remaining valid rows are still imported.
    // -------------------------------------------------------
    const conditions = validRows.map((_, i) => `(employee_id = $${i*2 + 1} AND date = $${i*2 + 2})`);
    const values = validRows.flatMap(r => [r.normalized_data.employeeId, r.normalized_data.date]);

    const existingCheckRes = await client.query(
      `SELECT employee_id::text, date::text AS attendance_date
       FROM attendance
       WHERE deleted_at IS NULL AND (${conditions.join(' OR ')})`,
      values
    );

    // Build a Set of 'employeeId:YYYY-MM-DD' keys for fast duplicate lookup
    const existingAtConfirmSet = new Set(
      existingCheckRes.rows.map(r =>
        `${String(r.employee_id).trim()}:${String(r.attendance_date).trim()}`
      )
    );

    let importedCount = 0;
    let skippedDuplicateCount = 0;

    const insertQuery = `
      INSERT INTO attendance (
        employee_id, date, status, check_in, check_out,
        work_hours, overtime_hours, remarks, created_by, updated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
      ON CONFLICT (employee_id, date) DO UPDATE SET
        status = EXCLUDED.status,
        check_in = EXCLUDED.check_in,
        check_out = EXCLUDED.check_out,
        work_hours = EXCLUDED.work_hours,
        remarks = EXCLUDED.remarks,
        updated_by = EXCLUDED.updated_by,
        updated_at = CURRENT_TIMESTAMP,
        deleted_at = NULL
    `;

    for (const row of validRows) {
      const data = row.normalized_data;
      const confirmKey = `${String(data.employeeId).trim()}:${String(data.date).trim()}`;

      // Skip rows that already exist in the DB — do NOT abort the entire import
      if (existingAtConfirmSet.has(confirmKey)) {
        skippedDuplicateCount++;
        continue;
      }

      // Track in the Set to catch duplicates within the same import file
      existingAtConfirmSet.add(confirmKey);

      let workHours = null;
      if (data.checkIn && data.checkOut) {
        const dIn = new Date(`1970-01-01T${data.checkIn}Z`);
        const dOut = new Date(`1970-01-01T${data.checkOut}Z`);
        workHours = (dOut - dIn) / (1000 * 60 * 60);
      }

      const insertRes = await client.query(insertQuery, [
        data.employeeId, data.date, data.status, data.checkIn || null, data.checkOut || null,
        workHours, 0, data.remarks || null, userId
      ]);

      if (insertRes.rowCount === 0) {
         // Fallback: if ON CONFLICT DO NOTHING triggered (e.g. date format mismatch in the Set check)
         skippedDuplicateCount++;
      } else {
         importedCount++;
      }
    }

    await client.query(`
      UPDATE attendance_import_sessions
      SET status = 'completed', confirmed_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [importSessionId]);

    await client.query('COMMIT');

    return {
      importSessionId,
      totalRows: session.total_rows,
      importedRows: importedCount,
      skippedRows: skippedDuplicateCount,
      failedRows: session.invalid_rows
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

exports.getImportErrors = async (importSessionId) => {
  const { rows } = await db.query(`
    SELECT r.row_number, r.normalized_data, r.validation_errors, s.original_file_name
    FROM attendance_import_rows r
    JOIN attendance_import_sessions s ON r.import_session_id = s.id
    WHERE r.import_session_id = $1 AND r.is_valid = false
    ORDER BY r.row_number ASC
  `, [importSessionId]);

  if (rows.length === 0) {
    throw new AppError('No errors found or session invalid', 404);
  }

  const wb = xlsx.utils.book_new();
  
  const headers = [
    'Row Number',
    'Employee Code',
    'Attendance Date',
    'Status',
    'Errors'
  ];

  const wsData = [headers];

  rows.forEach(r => {
    const data = r.normalized_data || {};
    wsData.push([
      r.row_number,
      data.employeeCode || '',
      data.date || '',
      data.status || '',
      Array.isArray(r.validation_errors) ? r.validation_errors.join(', ') : ''
    ]);
  });

  const ws = xlsx.utils.aoa_to_sheet(wsData);
  xlsx.utils.book_append_sheet(wb, ws, 'Errors');

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

exports.getImportHistory = async (query) => {
  const { page = 1, limit = 10, status } = query;
  const offset = (page - 1) * limit;

  const conditions = [];
  const values = [];
  let paramCount = 1;

  if (status) {
    conditions.push(`s.status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }

  const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

  const countQuery = `SELECT COUNT(*) as total FROM attendance_import_sessions s ${whereClause}`;
  const dataQuery = `
    SELECT s.*, u.email as uploaded_by_email 
    FROM attendance_import_sessions s
    LEFT JOIN users u ON s.uploaded_by = u.id
    ${whereClause}
    ORDER BY s.created_at DESC
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;

  values.push(limit, offset);

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values.slice(0, paramCount - 1)),
    db.query(dataQuery, values)
  ]);

  const total = parseInt(countResult.rows[0].total, 10);
  
  return {
    history: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};
