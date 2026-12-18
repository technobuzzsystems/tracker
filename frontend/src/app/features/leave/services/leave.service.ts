import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  LeaveListResponse,
  LeaveResponse,
  LeaveStatisticsResponse,
  LeaveTypesResponse,
  CreateLeaveRequest,
  UpdateLeaveRequest,
  LeaveStatusUpdateRequest,
  LeaveQueryParams,
  EmployeeOption
} from '../models/leave.model';

@Injectable({
  providedIn: 'root'
})
export class LeaveService {
  private http = inject(HttpClient);
  private apiUrl = (environment as any).apiBaseUrl;

  cancelLeave(id: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/leaves/${id}/cancel`, {});
  }

  // ── GET /api/v1/leaves/summary ────────────────────────────────────────────
  /**
   * Fetch leave summary statistics.
   * Response shape: { success, message, data: { total, pending, approved, rejected } }
   */
  getSummary(): Observable<LeaveStatisticsResponse> {
    return this.http.get<LeaveStatisticsResponse>(`${this.apiUrl}/leaves/summary`);
  }

  // ── GET /api/v1/leaves ────────────────────────────────────────────────────
  /**
   * Fetch paginated list of leave requests.
   * Supported query params: page, limit, status, employeeId
   */
  getAll(queryParams?: LeaveQueryParams): Observable<LeaveListResponse> {
    let params = new HttpParams();
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, value.toString());
        }
      });
    }
    return this.http.get<LeaveListResponse>(`${this.apiUrl}/leaves`, { params });
  }

  // ── GET /api/v1/leaves/:id ────────────────────────────────────────────────
  /**
   * Fetch a single leave request by ID.
   */
  getById(id: string): Observable<LeaveResponse> {
    return this.http.get<LeaveResponse>(`${this.apiUrl}/leaves/${id}`);
  }

  // ── POST /api/v1/leaves ───────────────────────────────────────────────────
  /**
   * Create a new leave request.
  * Body: { employeeId, fromDate, toDate, reason }
   */
  create(payload: CreateLeaveRequest): Observable<LeaveResponse> {
    return this.http.post<LeaveResponse>(`${this.apiUrl}/leaves`, payload);
  }

  // ── PUT /api/v1/leaves/:id ────────────────────────────────────────────────
  /**
   * Update an existing leave request (only allowed while status = 'pending').
   * Body accepts: { fromDate?, toDate?, reason? }
   */
  update(id: string, payload: UpdateLeaveRequest): Observable<LeaveResponse> {
    return this.http.put<LeaveResponse>(`${this.apiUrl}/leaves/${id}`, payload);
  }

  // ── PATCH /api/v1/leaves/:id/status ──────────────────────────────────────
  /**
   * Approve or reject a leave request (Admin / HR role required).
   * Body: { status: 'approved' | 'rejected' | 'pending' }
   */
  updateStatus(id: string, payload: LeaveStatusUpdateRequest): Observable<LeaveResponse> {
    return this.http.patch<LeaveResponse>(`${this.apiUrl}/leaves/${id}/status`, payload);
  }

  /**
   * Convenience wrapper — approve a leave request.
   */
  approve(id: string): Observable<LeaveResponse> {
    return this.updateStatus(id, { status: 'approved' });
  }

  /**
   * Convenience wrapper — reject a leave request.
   */
  reject(id: string): Observable<LeaveResponse> {
    return this.updateStatus(id, { status: 'rejected' });
  }

  // ── NOTE: DELETE endpoint does NOT exist on backend ───────────────────────
  // No delete() method is exposed. The Delete action is hidden in the UI.

  // ── GET /api/v1/leave-types ───────────────────────────────────────────────
  /**
   * Fetch all available leave types.
   * Response shape: { success, message, data: [{ id, leave_code, leave_name, max_days }] }
   */
  getLeaveTypes(): Observable<LeaveTypesResponse> {
    return this.http.get<LeaveTypesResponse>(`${this.apiUrl}/leave-types`);
  }

  // ── GET /api/v1/employees ─────────────────────────────────────────────────
  /**
   * Fetch employees for the Apply Leave dropdown.
   * Response shape: { success, message, data: { employees: [...] } }
   */
  getEmployees(): Observable<{ success: boolean; message: string; data: { employees: EmployeeOption[] } }> {
    return this.http.get<{ success: boolean; message: string; data: { employees: EmployeeOption[] } }>(
      `${this.apiUrl}/employees?limit=1000`
    );
  }

  // ── GET /api/v1/leaves/balances ───────────────────────────────────────────
  /**
   * Fetch leave balances for the logged-in employee or a specific employee.
   */
  getBalances(employeeId?: string): Observable<any> {
    let params = new HttpParams();
    if (employeeId) {
      params = params.set('employee_id', employeeId);
    }
    return this.http.get<any>(`${this.apiUrl}/leaves/balances`, { params });
  }

  // ── GET /api/v1/leaves/balances/monthly ──────────────────────────────────
  /**
   * Fetch month-wise leave balances for the logged-in employee or a specific employee.
   */
  getMonthlyBalances(year?: number, employeeId?: string): Observable<any> {
    let params = new HttpParams();
    if (year) {
      params = params.set('year', year.toString());
    }
    if (employeeId) {
      params = params.set('employeeId', employeeId);
    }
    return this.http.get<any>(`${this.apiUrl}/leaves/balances/monthly`, { params });
  }
}
