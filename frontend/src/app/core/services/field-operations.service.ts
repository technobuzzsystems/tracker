import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ReportDirectoryItem {
  code: string;
  name: string;
  category: string;
  sensitive: boolean;
}

export interface ReportResponse {
  directory: ReportDirectoryItem[];
  code: string;
  name: string;
  category: string;
  sensitive: boolean;
  period: { startDate: string; endDate: string };
  revision: number;
  privacyNotice: string;
  columns: string[];
  rows: Record<string, any>[];
}

@Injectable({ providedIn: 'root' })
export class FieldOperationsService {
  private http = inject(HttpClient);
  private base = `${environment.apiBaseUrl}/field-operations`;

  // Before / After Work Photos (with Live GPS) & Attendance Register
  uploadWorkPhoto(payload: { photoType: 'before_work' | 'after_work'; photoData: string; latitude?: number; longitude?: number; accuracy?: number; address?: string; notes?: string }): Observable<any> {
    return this.http.post(`${this.base}/work-photos`, payload);
  }
  listMyWorkPhotos(date?: string): Observable<any> {
    const params = date ? new HttpParams().set('date', date) : undefined;
    return this.http.get(`${this.base}/work-photos/my`, { params });
  }
  listWorkPhotos(date?: string, employeeId?: string): Observable<any> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    if (employeeId) params = params.set('employeeId', employeeId);
    return this.http.get(`${this.base}/work-photos`, { params });
  }
  getAttendanceRegister(date?: string, opts?: { page?: number; limit?: number; search?: string; status?: string }): Observable<any> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    if (opts?.page) params = params.set('page', String(opts.page));
    if (opts?.limit) params = params.set('limit', String(opts.limit));
    if (opts?.search?.trim()) params = params.set('search', opts.search.trim());
    if (opts?.status && opts.status !== 'all') params = params.set('status', opts.status);
    return this.http.get(`${this.base}/attendance`, { params });
  }
  manageAttendance(payload: { employeeId: string; date?: string; action: 'mark_present' | 'check_out' | 'mark_absent' | 'mark_leave'; remarks?: string }): Observable<any> {
    return this.http.post(`${this.base}/attendance/manage`, payload);
  }

  // Staff & Employee creation
  listSupervisors(): Observable<any> { return this.http.get(`${this.base}/supervisors`); }
  listStaff(opts?: { page?: number; limit?: number; search?: string; approvalStatus?: string }): Observable<any> {
    let params = new HttpParams();
    if (opts?.page) params = params.set('page', String(opts.page));
    if (opts?.limit) params = params.set('limit', String(opts.limit));
    if (opts?.search?.trim()) params = params.set('search', opts.search.trim());
    if (opts?.approvalStatus && opts.approvalStatus !== 'all') params = params.set('approvalStatus', opts.approvalStatus);
    return this.http.get(`${this.base}/staff`, { params });
  }
  getNextStaffCode(role: string): Observable<any> {
    return this.http.get(`${this.base}/staff/next-code`, { params: new HttpParams().set('role', role) });
  }
  createStaff(payload: any): Observable<any> { return this.http.post(`${this.base}/staff`, payload); }
  approveStaff(employeeId: string, decision: 'approved' | 'rejected' | 'pending_approval', note?: string): Observable<any> {
    return this.http.patch(`${this.base}/staff/${employeeId}/approval`, { decision, note });
  }

  // Language preference (en / mr / hi)
  getLanguage(): Observable<{ success: boolean; data: { language: string } }> {
    return this.http.get<any>(`${this.base}/preferences/language`);
  }
  setLanguage(language: 'en' | 'mr' | 'hi'): Observable<any> {
    return this.http.patch(`${this.base}/preferences/language`, { language });
  }

  // Zones, Wards, Streets
  listZones(): Observable<any> { return this.http.get(`${this.base}/zones`); }
  createZone(payload: { name: string; code?: string; description?: string }): Observable<any> {
    return this.http.post(`${this.base}/zones`, payload);
  }
  listWards(zoneId?: string): Observable<any> {
    const params = zoneId ? new HttpParams().set('zoneId', zoneId) : undefined;
    return this.http.get(`${this.base}/wards`, { params });
  }
  createWard(payload: { zoneId?: string; name: string; code?: string; description?: string }): Observable<any> {
    return this.http.post(`${this.base}/wards`, payload);
  }
  listStreets(filters?: { zoneId?: string; wardId?: string }): Observable<any> {
    let params = new HttpParams();
    if (filters?.zoneId) params = params.set('zoneId', filters.zoneId);
    if (filters?.wardId) params = params.set('wardId', filters.wardId);
    return this.http.get(`${this.base}/streets`, { params });
  }
  assignStreetMeta(id: string, payload: any): Observable<any> {
    return this.http.patch(`${this.base}/streets/${id}/meta`, payload);
  }

  // Roster
  listRosters(date?: string, employeeId?: string): Observable<any> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    if (employeeId) params = params.set('employeeId', employeeId);
    return this.http.get(`${this.base}/rosters`, { params });
  }
  createRoster(payload: any): Observable<any> {
    return this.http.post(`${this.base}/rosters`, payload);
  }
  publishRoster(date?: string): Observable<any> {
    return this.http.post(`${this.base}/rosters/publish`, { date });
  }
  listPreviousRoutes(employeeId?: string, opts?: { page?: number; limit?: number; search?: string }): Observable<any> {
    let params = new HttpParams();
    if (employeeId) params = params.set('employeeId', employeeId);
    if (opts?.page) params = params.set('page', String(opts.page));
    if (opts?.limit) params = params.set('limit', String(opts.limit));
    if (opts?.search?.trim()) params = params.set('search', opts.search.trim());
    return this.http.get(`${this.base}/rosters/previous`, { params });
  }
  reassignPreviousRoute(payload: { employeeId?: string; workAreaId?: string; targetDate?: string; copyFromDate?: string; copyAll?: boolean }): Observable<any> {
    return this.http.post(`${this.base}/rosters/reassign-previous`, payload);
  }

  // Devices
  getMyDevice(): Observable<any> { return this.http.get(`${this.base}/devices/my`); }
  registerDevice(payload: any): Observable<any> { return this.http.post(`${this.base}/devices/register`, payload); }
  listDevices(): Observable<any> { return this.http.get(`${this.base}/devices`); }
  approveDevice(employeeId: string, reason?: string): Observable<any> {
    return this.http.patch(`${this.base}/devices/${employeeId}/approve`, { reason });
  }
  revokeDevice(employeeId: string, reason?: string): Observable<any> {
    return this.http.patch(`${this.base}/devices/${employeeId}/revoke`, { reason });
  }

  // Face Enrollment (Eye-Blink single capture or multi-pose) + Admin direct register
  getMyFaceEnrollment(): Observable<any> { return this.http.get(`${this.base}/face-enrollments/my`); }
  submitFaceEnrollment(payload: any): Observable<any> { return this.http.post(`${this.base}/face-enrollments`, payload); }
  directEnrollFace(payload: { proof: import('./face-pose').LiveProof; employeeId: string; descriptor: number[]; photoDataUrl?: string | null; livenessVerified?: boolean }): Observable<any> {
    return this.http.post(`${this.base}/face-enrollments/direct`, payload);
  }
  listFaceEnrollments(status?: string): Observable<any> {
    const params = status ? new HttpParams().set('status', status) : undefined;
    return this.http.get(`${this.base}/face-enrollments`, { params });
  }
  reviewFaceEnrollment(id: string, decision: string, reason?: string): Observable<any> {
    return this.http.patch(`${this.base}/face-enrollments/${id}/review`, { decision, reason });
  }

  // Face Attendance Logs (Success + Failed attempts with Photo, Time & GPS Location)
  listFaceLogs(filters: { date?: string; status?: string; employeeId?: string; page?: number; limit?: number; search?: string } = {}): Observable<any> {
    let params = new HttpParams();
    if (filters.date) params = params.set('date', filters.date);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.employeeId) params = params.set('employeeId', filters.employeeId);
    if (filters.page) params = params.set('page', String(filters.page));
    if (filters.limit) params = params.set('limit', String(filters.limit));
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    return this.http.get(`${this.base}/face-logs`, { params });
  }
  resetEmployeeSession(employeeId: string): Observable<any> {
    return this.http.delete(`${this.base}/staff/${employeeId}/session`);
  }

  // Supervisor Team & Per-Employee Face Scan
  getMyTeam(date?: string): Observable<any> {
    const params = date ? new HttpParams().set('date', date) : undefined;
    return this.http.get(`${this.base}/supervisor/my-team`, { params });
  }
  supervisorScanMatch(descriptor: number[]): Observable<any> {
    return this.http.post(`${this.base}/supervisor/scan-match`, { descriptor });
  }
  supervisorScanVerifyEmployee(payload: {
    proof: import('./face-pose').LiveProof;
    employeeId: string;
    descriptor: number[];
    photoDataUrl?: string | null;
    livenessVerified?: boolean;
    latitude?: number | null;
    longitude?: number | null;
    address?: string | null;
    workAreaId?: string | null;
  }): Observable<any> {
    return this.http.post(`${this.base}/supervisor/scan-verify-employee`, payload);
  }
  getMyPendingHandoff(): Observable<any> { return this.http.get(`${this.base}/handoffs/my-pending`); }
  startTrackingFromHandoff(id: string, payload: any): Observable<any> {
    return this.http.post(`${this.base}/handoffs/${id}/start-tracking`, payload);
  }
  disputeHandoff(id: string, reason: string): Observable<any> {
    return this.http.post(`${this.base}/handoffs/${id}/dispute`, { reason });
  }

  // Control Room & Alert actions
  getControlRoom(date?: string): Observable<any> {
    const params = date ? new HttpParams().set('date', date) : undefined;
    return this.http.get(`${this.base}/control-room`, { params });
  }
  acknowledgeAlert(id: string, note: string): Observable<any> {
    return this.http.patch(`${this.base}/alerts/${id}/acknowledge`, { note });
  }
  escalateAlert(id: string, reason: string): Observable<any> {
    return this.http.patch(`${this.base}/alerts/${id}/escalate`, { reason });
  }
  closeAlert(id: string, reason: string): Observable<any> {
    return this.http.patch(`${this.base}/alerts/${id}/close`, { reason });
  }

  // Transfers
  listTransfers(): Observable<any> { return this.http.get(`${this.base}/transfers`); }
  createTransfer(payload: { employeeId: string; fromWorkAreaId?: string; toWorkAreaId: string; reason?: string }): Observable<any> {
    return this.http.post(`${this.base}/transfers`, payload);
  }
  endTransfer(id: string): Observable<any> { return this.http.patch(`${this.base}/transfers/${id}/end`, {}); }

  // Breaks
  getMyBreak(): Observable<any> { return this.http.get(`${this.base}/breaks/my`); }
  startBreak(breakType = 'authorized', notes?: string): Observable<any> {
    return this.http.post(`${this.base}/breaks/start`, { breakType, notes });
  }
  endBreak(): Observable<any> { return this.http.post(`${this.base}/breaks/end`, {}); }

  // Cleaning Inspections
  listInspections(): Observable<any> { return this.http.get(`${this.base}/inspections`); }
  createInspection(payload: any): Observable<any> { return this.http.post(`${this.base}/inspections`, payload); }

  // Shift Summary (5-Category Accounting)
  getShiftSummary(employeeId: string, date?: string): Observable<any> {
    const params = date ? new HttpParams().set('date', date) : undefined;
    return this.http.get(`${this.base}/shift-summary/${employeeId}`, { params });
  }
  reconcileDelayed(payload: { employeeId: string; workDate: string; verifiedMinutes: number; reason: string }): Observable<any> {
    return this.http.post(`${this.base}/shift-summary/reconcile`, payload);
  }

  // Disputes
  listDisputes(): Observable<any> { return this.http.get(`${this.base}/disputes`); }
  createDispute(payload: { attendanceDate?: string; eventType?: string; referenceId?: string; reason: string }): Observable<any> {
    return this.http.post(`${this.base}/disputes`, payload);
  }
  addSupervisorNote(id: string, supervisorNote: string): Observable<any> {
    return this.http.patch(`${this.base}/disputes/${id}/supervisor-note`, { supervisorNote });
  }
  reviewDispute(id: string, payload: { reviewerDecision: string; reviewerReason: string; supervisorNote?: string }): Observable<any> {
    return this.http.patch(`${this.base}/disputes/${id}/review`, payload);
  }
  appealDispute(id: string, appealReason: string): Observable<any> {
    return this.http.post(`${this.base}/disputes/${id}/appeal`, { appealReason });
  }

  // Report Schedules & Revisions
  getReportSchedules(): Observable<any> { return this.http.get(`${this.base}/report-schedules`); }
  runReportSchedule(scheduleSlot: string, workDate?: string): Observable<any> {
    return this.http.post(`${this.base}/report-schedules/run`, { scheduleSlot, workDate });
  }
  listReportRevisions(reportCode?: string): Observable<any> {
    const params = reportCode ? new HttpParams().set('reportCode', reportCode) : undefined;
    return this.http.get(`${this.base}/report-revisions`, { params });
  }

  // 18 Official Reports (R01-R18)
  getReport(filters: Record<string, any>): Observable<{ success: boolean; data: ReportResponse }> {
    let params = new HttpParams();
    Object.entries(filters || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get<{ success: boolean; data: ReportResponse }>(`${this.base}/reports`, { params });
  }

  fetchReportBlob(filters: Record<string, any>, format: 'excel' | 'pdf'): Observable<Blob> {
    let params = new HttpParams().set('format', format);
    Object.entries(filters || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        params = params.set(k, String(v));
      }
    });
    return this.http.get(`${this.base}/reports/export`, { params, responseType: 'blob' });
  }

  downloadReport(filters: Record<string, any>, format: 'excel' | 'pdf'): void {
    this.fetchReportBlob(filters, format).subscribe({
      next: (blob) => {
        const ext = format === 'pdf' ? 'pdf' : 'xlsx';
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Siddhivinayak_${filters['code'] || 'R01'}_${filters['startDate'] || 'today'}.${ext}`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
    });
  }
}
