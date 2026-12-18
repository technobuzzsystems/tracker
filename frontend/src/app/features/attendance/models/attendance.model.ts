// ─── Attendance Status ──────────────────────────────────────────────────────

export type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'on_leave' | 'paid_leave' | 'unpaid_leave' | 'holiday' | 'weekly_off' | 'missing';

// ─── Core Attendance Record ─────────────────────────────────────────────────

export interface AttendanceRecord {
  id: string;
  employee_id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  /**
   * Preferred format: YYYY-MM-DD (date-only string from backend).
   *
   * KNOWN BACKEND ISSUE: PostgreSQL DATE columns may be serialized as ISO
   * timestamps (e.g. '2026-06-30T18:30:00.000Z') instead of '2026-07-01'.
   * Do NOT use toLocaleDateString() or split('T')[0] as a permanent fix, as
   * this would display the wrong calendar date depending on timezone.
   *
   * The preferred fix is: SELECT date::text AS date in the SQL query (backend).
   * Until the backend returns YYYY-MM-DD, use formatAttendanceDateDisplay()
   * which handles the workaround without any timezone conversion.
   */
  date: string;
  status: AttendanceStatus;
  check_in?: string | null;
  check_out?: string | null;
  work_hours?: number | null;
  overtime_hours?: number | null;
  remarks?: string | null;
}

// ─── Attendance Query Params ────────────────────────────────────────────────

export interface AttendanceQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: AttendanceStatus | '';
  employeeId?: string;
  employeeCode?: string;
  date?: string;        // Single date filter (YYYY-MM-DD) — takes priority over month/year
  month?: number;       // Month filter (1–12) — used together with year
  year?: number;        // Year filter — used together with month
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// ─── Attendance API Response shapes ────────────────────────────────────────

export interface PaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AttendanceListResponse {
  success: boolean;
  message: string;
  data: {
    attendance: AttendanceRecord[];
    pagination: PaginationData;
  };
}

export interface AttendanceResponse {
  success: boolean;
  message: string;
  data: AttendanceRecord;
}

export interface AttendanceSummaryData {
  totalPresent?: number;
  totalAbsent?: number;
  totalHalfDay?: number;
  totalOnLeave?: number;
  [key: string]: any;
}

export interface AttendanceSummaryResponse {
  success: boolean;
  message: string;
  data: AttendanceSummaryData;
}

// ─── Create / Update Payloads ───────────────────────────────────────────────

export interface CreateAttendanceRequest {
  employeeId: string;
  date: string;           // YYYY-MM-DD
  status: AttendanceStatus;
  checkIn?: string | null;
  checkOut?: string | null;
  remarks?: string | null;
}

export type UpdateAttendanceRequest = Partial<CreateAttendanceRequest>;

// ─── Excel Import — Preview ─────────────────────────────────────────────────

/**
 * Represents one row from the backend's import preview response.
 *
 * IMPORTANT — date field:
 *   The backend may return:
 *     - A valid YYYY-MM-DD string  (preferred — after backend fix)
 *     - An ISO timestamp string    (backend serialization bug — handle gracefully)
 *     - A numeric Excel serial     (e.g. 46205 — backend parsing bug)
 *
 *   When `date` is a numeric string (e.g. "46205"), it must be displayed as-is
 *   with a visual warning, and Confirm Import must be blocked.
 *   Do NOT silently convert numeric serials to calendar dates.
 */
export interface AttendanceImportRow {
  rowNumber: number;
  employeeCode?: string;
  date?: string | number;     // May be numeric serial — see doc above
  status?: string;
  checkIn?: string;
  checkOut?: string;
  remarks?: string;
  valid: boolean;
  errors: string[];
}

export interface AttendanceImportPreviewData {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: AttendanceImportRow[];
  importSessionId: string;
}

export interface AttendanceImportPreviewResponse {
  success: boolean;
  message: string;
  data: AttendanceImportPreviewData;
}

// ─── Excel Import — Confirm ─────────────────────────────────────────────────

export interface AttendanceImportConfirmData {
  importSessionId: string;
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  failedRows: number;
}

export interface AttendanceImportConfirmResponse {
  success: boolean;
  message: string;
  data: AttendanceImportConfirmData;
}

// ─── Excel Import — History ─────────────────────────────────────────────────

export interface AttendanceImportHistoryItem {
  importSessionId: string;
  status: string;
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  importedAt: string;
  importedBy?: string;
}

export interface AttendanceImportHistoryResponse {
  success: boolean;
  message: string;
  data: {
    history: AttendanceImportHistoryItem[];
    pagination?: PaginationData;
  };
}

// ─── Import Modal State ─────────────────────────────────────────────────────

export type ImportModalState =
  | 'INITIAL'
  | 'FILE_SELECTED'
  | 'UPLOADING'
  | 'PREVIEW_READY'
  | 'CONFIRMING'
  | 'COMPLETED'
  | 'ERROR';

// ─── Biometric Import ───────────────────────────────────────────────────────

export interface BiometricPunchLog {
  id: string;
  employeeId: string;
  employeeCode: string;
  punchDate: string;       // YYYY-MM-DD
  punchTime: string;       // HH:MM:SS
  punchType: 'IN' | 'OUT';
  deviceId?: string;
  source: string;
}

export interface BiometricPunchImportRow {
  rowNumber: number;
  employeeCode?: string;
  employeeName?: string;
  punchDate?: string;
  punchTime?: string;
  punchType?: string;
  deviceId?: string;
  valid: boolean;
  errors: string[];
}

export interface BiometricImportPreviewData {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: BiometricPunchImportRow[];
  importSessionId: string;
}

export interface BiometricImportPreviewResponse {
  success: boolean;
  message: string;
  data: BiometricImportPreviewData;
}

export interface BiometricImportConfirmData {
  importSessionId: string;
  totalRows: number;
  importedRows: number;
  failedRows: number;
}

export interface BiometricImportConfirmResponse {
  success: boolean;
  message: string;
  data: BiometricImportConfirmData;
}

export interface BiometricProcessingResult {
  employeesProcessed: number;
  attendanceRecordsCreated: number;
  attendanceRecordsUpdated: number;
  warnings: string[];
}

export interface BiometricProcessResponse {
  success: boolean;
  message: string;
  data: BiometricProcessingResult;
}

// ─── Monthly Attendance Summary ─────────────────────────────────────────────

export interface MonthlySummaryRecord {
  employee_id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_name: string;
  month: number;
  year: number;
  working_days: number;
  present_days: number;
  absent_days: number;
  half_days: number;
  paid_leave_days: number;
  unpaid_leave_days: number;
  weekly_off_days: number;
  holiday_days: number;
  total_work_hours: number;
  total_ot_hours: number;
  late_count: number;
  early_exit_count: number;
  attendance_status: 'Verified' | 'Attendance Needs Review' | 'Missing Attendance';
  is_reconciled: boolean;
  unaccounted_days: number;
  accounted_working_days: number;
  missing_days: number;
}

export interface MonthlySummaryMeta {
  totalWorkingDays: number;
  totalWeeklyOffDays: number;
  totalHolidayDays: number;
  totalCalendarDays: number;
  lastProcessingTime: string | null;
}

export interface MonthlySummaryResponse {
  success: boolean;
  message: string;
  data: {
    summary: MonthlySummaryRecord[];
    meta: MonthlySummaryMeta;
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface MonthlySummaryQueryParams {
  month: number;
  year: number;
  employeeId?: string;
  departmentId?: string;
  page?: number;
  limit?: number;
}

// ─── Employee Daily Detail ────────────────────────────────────────────────────

export interface DailyAttendanceRecord {
  date: string;
  status: AttendanceStatus;
  check_in: string | null;
  check_out: string | null;
  work_hours: number | null;
  overtime_hours: number | null;
  remarks: string | null;
}

export interface DailyDetailTotals {
  present_days: number;
  absent_days: number;
  half_days: number;
  on_leave_days: number;
  total_work_hours: number;
  total_ot_hours: number;
  late_count: number;
  early_exit_count: number;
}

export interface EmployeeDailyDetailResponse {
  success: boolean;
  message: string;
  data: {
    employee: {
      id: string;
      employee_code: string;
      first_name: string;
      last_name: string;
      department_name: string;
    };
    month: number;
    year: number;
    records: DailyAttendanceRecord[];
    totals: DailyDetailTotals;
  };
}
