import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ShiftListResponse,
  ShiftAssignmentListResponse,
  SingleShiftResponse,
  SingleAssignmentResponse,
  CreateShiftRequest,
  UpdateShiftRequest,
  AssignShiftRequest,
  BulkAssignShiftRequest,
} from '../models/shift.models';

@Injectable({ providedIn: 'root' })
export class ShiftService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/shifts`;

  // ─── Shift Templates ────────────────────────────────────────────────────────

  getAllShifts(filters?: {
    search?: string;
    branchId?: string;
    isActive?: boolean;
    page?: number;
    limit?: number;
  }): Observable<ShiftListResponse> {
    let params = new HttpParams();
    if (filters?.search) params = params.set('search', filters.search);
    if (filters?.branchId) params = params.set('branchId', filters.branchId);
    if (filters?.isActive !== undefined) params = params.set('isActive', String(filters.isActive));
    if (filters?.page) params = params.set('page', String(filters.page));
    if (filters?.limit) params = params.set('limit', String(filters.limit));
    return this.http.get<ShiftListResponse>(this.base, { params });
  }

  getShift(id: string): Observable<SingleShiftResponse> {
    return this.http.get<SingleShiftResponse>(`${this.base}/${id}`);
  }

  createShift(data: CreateShiftRequest): Observable<SingleShiftResponse> {
    return this.http.post<SingleShiftResponse>(this.base, data);
  }

  updateShift(id: string, data: UpdateShiftRequest): Observable<SingleShiftResponse> {
    return this.http.patch<SingleShiftResponse>(`${this.base}/${id}`, data);
  }

  deleteShift(id: string): Observable<any> {
    return this.http.delete(`${this.base}/${id}`);
  }

  // ─── Assignments ────────────────────────────────────────────────────────────

  getAllAssignments(filters?: {
    employeeId?: string;
    shiftId?: string;
    branchId?: string;
    isActive?: boolean;
    page?: number;
    limit?: number;
  }): Observable<ShiftAssignmentListResponse> {
    let params = new HttpParams();
    if (filters?.employeeId) params = params.set('employeeId', filters.employeeId);
    if (filters?.shiftId) params = params.set('shiftId', filters.shiftId);
    if (filters?.branchId) params = params.set('branchId', filters.branchId);
    if (filters?.isActive !== undefined) params = params.set('isActive', String(filters.isActive));
    if (filters?.page) params = params.set('page', String(filters.page));
    if (filters?.limit) params = params.set('limit', String(filters.limit));
    return this.http.get<ShiftAssignmentListResponse>(`${this.base}/assignments`, { params });
  }

  assignShift(data: AssignShiftRequest): Observable<SingleAssignmentResponse> {
    return this.http.post<SingleAssignmentResponse>(`${this.base}/assign`, data);
  }

  bulkAssignShift(data: BulkAssignShiftRequest): Observable<any> {
    return this.http.post<any>(`${this.base}/assign/bulk`, data);
  }

  getEmployeeShift(employeeId: string): Observable<SingleAssignmentResponse> {
    return this.http.get<SingleAssignmentResponse>(`${this.base}/assignments/employee/${employeeId}`);
  }

  removeAssignment(id: string): Observable<any> {
    return this.http.delete(`${this.base}/assignments/${id}`);
  }

  // ─── ESS ─────────────────────────────────────────────────────────────────────

  getMyShift(): Observable<any> {
    return this.http.get<any>(`${environment.apiBaseUrl}/ess/my-shift`);
  }
}
