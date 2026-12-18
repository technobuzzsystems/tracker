import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AttendanceListResponse,
  AttendanceResponse,
  AttendanceSummaryResponse,
  CreateAttendanceRequest,
  UpdateAttendanceRequest,
  AttendanceQueryParams,
  AttendanceImportPreviewResponse,
  AttendanceImportConfirmResponse,
  AttendanceImportHistoryResponse,
  BiometricImportPreviewResponse,
  BiometricImportConfirmResponse,
  BiometricProcessResponse,
  MonthlySummaryResponse,
  MonthlySummaryQueryParams,
  EmployeeDailyDetailResponse
} from '../models/attendance.model';

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private http = inject(HttpClient);
  private apiUrl = (environment as any).apiBaseUrl as string;

  // ─── CRUD ────────────────────────────────────────────────────────────────

  getAttendance(queryParams?: AttendanceQueryParams): Observable<AttendanceListResponse> {
    let params = new HttpParams();
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, value.toString());
        }
      });
    }
    return this.http.get<AttendanceListResponse>(`${this.apiUrl}/attendance`, { params });
  }

  getMyAttendance(queryParams?: AttendanceQueryParams): Observable<AttendanceListResponse> {
    let params = new HttpParams();
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, value.toString());
        }
      });
    }
    return this.http.get<AttendanceListResponse>(`${this.apiUrl}/ess/attendance`, { params });
  }

  getAttendanceSummary(queryParams?: Record<string, string>): Observable<AttendanceSummaryResponse> {
    let params = new HttpParams();
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, value);
        }
      });
    }
    return this.http.get<AttendanceSummaryResponse>(`${this.apiUrl}/attendance/summary`, { params });
  }

  createAttendance(payload: CreateAttendanceRequest): Observable<AttendanceResponse> {
    return this.http.post<AttendanceResponse>(`${this.apiUrl}/attendance`, payload);
  }

  updateAttendance(id: string, payload: UpdateAttendanceRequest): Observable<AttendanceResponse> {
    return this.http.patch<AttendanceResponse>(`${this.apiUrl}/attendance/${id}`, payload);
  }

  deleteAttendance(id: string): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.apiUrl}/attendance/${id}`);
  }

  bulkApprove(ids: string[]): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(`${this.apiUrl}/attendance/bulk-approve`, { ids });
  }

  // ─── Excel Import ─────────────────────────────────────────────────────────

  /**
   * Downloads the blank Excel import template as a Blob.
   * The caller is responsible for creating/revoking the object URL.
   */
  downloadImportTemplate(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/attendance/import/template`, {
      responseType: 'blob'
    });
  }

  /**
   * Sends the selected Excel file to the backend for validation.
   *
   * Uses FormData — do NOT manually set Content-Type.
   * The browser generates the correct multipart/form-data boundary automatically.
   */
  previewAttendanceImport(file: File): Observable<AttendanceImportPreviewResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<AttendanceImportPreviewResponse>(
      `${this.apiUrl}/attendance/import/preview`,
      formData
    );
  }

  /**
   * Confirms the import session identified by importSessionId.
   * Always use the importSessionId returned from the LATEST preview response.
   * Never use a hardcoded or stored session ID.
   */
  confirmAttendanceImport(importSessionId: string): Observable<AttendanceImportConfirmResponse> {
    return this.http.post<AttendanceImportConfirmResponse>(
      `${this.apiUrl}/attendance/import/confirm`,
      { importSessionId }
    );
  }

  /**
   * Downloads the error report for a completed preview session as a Blob.
   * The caller is responsible for creating/revoking the object URL.
   */
  downloadAttendanceImportErrors(importSessionId: string): Observable<Blob> {
    return this.http.get(
      `${this.apiUrl}/attendance/import/${importSessionId}/errors`,
      { responseType: 'blob' }
    );
  }

  getAttendanceImportHistory(queryParams?: Record<string, string>): Observable<AttendanceImportHistoryResponse> {
    let params = new HttpParams();
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, value);
        }
      });
    }
    return this.http.get<AttendanceImportHistoryResponse>(
      `${this.apiUrl}/attendance/import/history`,
      { params }
    );
  }

  // ─── Biometric Punch Log Import ───────────────────────────────────────────

  downloadBiometricTemplate(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/biometric/import/template`, {
      responseType: 'blob'
    });
  }

  previewBiometricImport(file: File): Observable<BiometricImportPreviewResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<BiometricImportPreviewResponse>(
      `${this.apiUrl}/biometric/import/preview`,
      formData
    );
  }

  confirmBiometricImport(importSessionId: string): Observable<BiometricImportConfirmResponse> {
    return this.http.post<BiometricImportConfirmResponse>(
      `${this.apiUrl}/biometric/import/confirm`,
      { importSessionId }
    );
  }

  processBiometricImport(importSessionId: string): Observable<BiometricProcessResponse> {
    return this.http.post<BiometricProcessResponse>(
      `${this.apiUrl}/biometric/import/process`,
      { importSessionId }
    );
  }

  downloadBiometricImportErrors(importSessionId: string): Observable<Blob> {
    return this.http.get(
      `${this.apiUrl}/biometric/import/${importSessionId}/errors`,
      { responseType: 'blob' }
    );
  }

  // ─── Monthly Attendance Summary ───────────────────────────────────────────

  getMonthlySummary(params: MonthlySummaryQueryParams): Observable<MonthlySummaryResponse> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, value.toString());
      }
    });
    return this.http.get<MonthlySummaryResponse>(
      `${this.apiUrl}/attendance/monthly-summary`,
      { params: httpParams }
    );
  }

  getEmployeeDailyDetail(employeeId: string, month: number, year: number): Observable<EmployeeDailyDetailResponse> {
    const params = new HttpParams()
      .set('month', month.toString())
      .set('year', year.toString());
    return this.http.get<EmployeeDailyDetailResponse>(
      `${this.apiUrl}/attendance/monthly-summary/${employeeId}/daily`,
      { params }
    );
  }

  verifyMonth(employeeId: string, month: number, year: number): Observable<any> {
    return this.http.put(`${this.apiUrl}/attendance/monthly-summary/${employeeId}/verify`, { month, year });
  }

  // --- CRUD API Methods ---
}
