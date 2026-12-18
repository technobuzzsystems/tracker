// ─── Status & Type Aliases ──────────────────────────────────────────────────

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'cancellation_requested';

// ─── Leave Type (from GET /api/v1/leave-types) ──────────────────────────────
// Backend returns: { id, leave_code, leave_name, max_days, description, status }

export interface LeaveTypeOption {
  id: string;
  leave_code: string;
  leave_name: string;
  max_days: number;
  description?: string;
  status?: string;
}

// ─── Employee Option (from GET /api/v1/employees) ────────────────────────────
// Backend returns employees array with these fields

export interface EmployeeOption {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_name?: string;
  designation_name?: string;
}

// ─── Leave Request (from GET /api/v1/leaves or GET /api/v1/leaves/:id) ───────
// Backend SQL returns: lr.*, lt.leave_code, lt.leave_name
// DB columns on leave_requests: id, employee_id, leave_type_id, from_date,
//   to_date, total_days, reason, status, created_by, updated_by,
//   created_at, updated_at, approved_by, approved_at, deleted_at

export interface LeaveRequest {
  id: string;
  employee_id: string;
  employee_name?: string;    // may be joined in some queries
  employee_code?: string;    // may be joined
  department_name?: string;  // may be joined
  leave_type_id: string;
  leave_name: string;        // from JOIN with leave_types (lt.leave_name)
  leave_code: string;        // from JOIN with leave_types (lt.leave_code)
  from_date: string;         // ISO date string YYYY-MM-DD
  to_date: string;           // ISO date string YYYY-MM-DD
  total_days: number;
  reason: string;
  is_emergency?: boolean;
  status: LeaveStatus;
  approved_by?: string;
  approver_name?: string;
  approved_by_role?: string;
  approved_at?: string;
  created_at: string;
  updated_at?: string;
  deleted_at?: string | null;
}

// ─── Statistics (from GET /api/v1/leaves/summary) ────────────────────────────
// Backend returns: { total, pending, approved, rejected }

export interface LeaveStatistics {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

// ─── Create Leave Payload (for POST /api/v1/leaves) ──────────────────────────
// Backend expects: { employeeId, fromDate, toDate, reason }

export interface CreateLeaveRequest {
  employeeId: string;
  fromDate: string;   // YYYY-MM-DD
  toDate: string;     // YYYY-MM-DD
  reason: string;
}

// ─── Update Leave Payload (for PUT /api/v1/leaves/:id) ───────────────────────
// Backend accepts optional: { fromDate, toDate, reason } — pending only

export interface UpdateLeaveRequest {
  fromDate?: string;
  toDate?: string;
  reason?: string;
}

// ─── Status Update Payload (for PATCH /api/v1/leaves/:id/status) ─────────────
// Backend expects: { status: 'approved' | 'rejected' | 'pending' }

export interface LeaveStatusUpdateRequest {
  status: 'approved' | 'rejected' | 'pending' | 'cancelled' | 'cancellation_requested';
}

// ─── Pagination ───────────────────────────────────────────────────────────────

export interface PaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ─── API Response Wrappers ────────────────────────────────────────────────────

export interface LeaveListResponse {
  success: boolean;
  message: string;
  data: {
    leaves: LeaveRequest[];
    pagination: PaginationData;
  };
}

export interface LeaveResponse {
  success: boolean;
  message: string;
  data: LeaveRequest;
}

// GET /api/v1/leaves/summary → { success, message, data: { total, pending, approved, rejected } }
export interface LeaveStatisticsResponse {
  success: boolean;
  message: string;
  data: LeaveStatistics;
}

// GET /api/v1/leave-types → { success, message, data: LeaveTypeOption[] }
export interface LeaveTypesResponse {
  success: boolean;
  message: string;
  data: LeaveTypeOption[];
}

// ─── Filter & Sort State ──────────────────────────────────────────────────────

export interface LeaveFilters {
  search?: string;
  employeeId?: string;
  leaveTypeId?: string;
  status?: LeaveStatus | '';
}

export interface LeaveSortState {
  active: string;
  direction: 'asc' | 'desc' | '';
}

export interface LeaveQueryParams {
  search?: string;
  employeeId?: string;
  status?: string;
  page?: number;
  limit?: number;
}
