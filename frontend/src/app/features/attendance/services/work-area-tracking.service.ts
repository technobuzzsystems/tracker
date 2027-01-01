import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface RouteWaypoint {
  name: string;
  latitude: number;
  longitude: number;
  radius_m: number;
}

export interface RoutePathPoint {
  breakBefore?: boolean;
  lat: number;
  lng: number;
}

export interface SupervisorTeam {
  supervisor_id: string | null;
  supervisor_name: string;
}

export interface AssignedWorkAreaRoute {
  working?: boolean;
  supervisor_id?: string | null;
  id: string;
  employee_id: string;
  employee_code?: string;
  employee_name?: string;
  department_name?: string;
  branch_name?: string;
  route_name: string;
  route_color?: string | null;
  description?: string;
  latitude: number;
  longitude: number;
  radius_m: number;
  route_type?: 'circle' | 'path';
  coverage_mode?: 'on_route' | 'inside_route';
  included_sub_routes?: Array<{ id: string; route_name: string; route_type?: string; radius_m?: number }>;
  included_sub_routes_count?: number;
  path_points?: RoutePathPoint[];
  waypoints: RouteWaypoint[];
  is_active: boolean;
  registered_device_id?: string;
  registered_device_name?: string;
  created_at?: string;
}

export interface RouteDefinition extends Omit<AssignedWorkAreaRoute, 'employee_id' | 'is_active'> {
  company_id: string;
  branch_id?: string;
  editable: boolean;
  assignmentIds: string[];
}

export interface RouteCatalog {
  definitions: RouteDefinition[];
  assignments: AssignedWorkAreaRoute[];
  companies: { id: string; name: string }[];
  admin: boolean;
  branchId: string | null;
}

export interface RouteInput {
  companyId: string;
  routeName: string;
  routeColor: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  routeType: 'path' | 'circle';
  pathPoints: RoutePathPoint[];
  coverageMode: 'on_route' | 'inside_route';
  waypoints: RouteWaypoint[];
}

export interface DeviceIdentity {
  deviceId: string;
  deviceName: string;
  devicePlatform: string;
  userAgent: string;
}

export const REASON_CATEGORIES: string[] = [
  'Route Shortcut / Alternate Path',
  'Client Visit / Meeting',
  'Site / Field Work',
  'Bank / Official Errand',
  'Lunch / Tea Break',
  'Medical / Personal Emergency',
  'Other'
];

export const SHORTCUT_REASONS: string[] = [
  'Shorter / Faster Path',
  'Heavy Traffic Jam on Main Route',
  'Road Block / Construction Work',
  'Client / Delivery Quick Stop',
  'Fuel / Vehicle Maintenance',
  'Other'
];

const DEVICE_STORAGE_KEY = 'payroll_work_area_device_id';

@Injectable({
  providedIn: 'root'
})
export class WorkAreaTrackingService {
  private http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/work-area-tracking`;

  /**
   * Returns a persistent unique Device ID & human-readable Device Name for this phone/browser.
   * If an employee opens the app on a DIFFERENT phone or clears/switches device,
   * a new deviceId is generated and the backend immediately alerts the Admin!
   */
  getDeviceIdentity(): DeviceIdentity {
    let deviceId = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (!deviceId) {
      const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
      deviceId = `DEV-${rand}`;
      localStorage.setItem(DEVICE_STORAGE_KEY, deviceId);
    }

    const ua = navigator.userAgent || '';
    const platform = (navigator as any).userAgentData?.platform || navigator.platform || 'Unknown OS';

    let osLabel = 'Desktop';
    if (/Android/i.test(ua)) {
      const modelMatch = ua.match(/Android\s[\d.]+;\s([^;)]+)/i);
      osLabel = modelMatch ? `Android (${modelMatch[1].trim()})` : 'Android Mobile';
    } else if (/iPhone/i.test(ua)) {
      osLabel = 'iPhone';
    } else if (/iPad/i.test(ua)) {
      osLabel = 'iPad';
    } else if (/Windows/i.test(ua)) {
      osLabel = 'Windows PC';
    } else if (/Macintosh|Mac OS/i.test(ua)) {
      osLabel = 'MacBook';
    } else if (/Linux/i.test(ua)) {
      osLabel = 'Linux';
    }

    let browserLabel = 'App/WebView';
    if (/Edg\//i.test(ua)) browserLabel = 'Edge';
    else if (/Chrome\//i.test(ua) && !/wv/i.test(ua)) browserLabel = 'Chrome';
    else if (/wv/i.test(ua)) browserLabel = 'Android App';
    else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browserLabel = 'Safari';
    else if (/Firefox\//i.test(ua)) browserLabel = 'Firefox';

    const shortId = deviceId.slice(-6).toUpperCase();
    return {
      deviceId,
      deviceName: `${osLabel} • ${browserLabel} (#${shortId})`,
      devicePlatform: String(platform),
      userAgent: ua
    };
  }

  // ─── ESS (Employee) APIs ───────────────────────────────────────────────────

  getMyStatus(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/my-status`);
  }

  startTracking(payload: {
    workAreaId: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    deviceId: string;
    deviceName: string;
    devicePlatform?: string;
    userAgent?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/start`, payload);
  }

  recordPing(payload: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    deviceId: string;
    deviceName: string;
    devicePlatform?: string;
    userAgent?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/ping`, payload);
  }

  submitReason(payload: {
    exitId?: string;
    reasonCategory: string;
    reasonRemarks?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/reason`, payload);
  }

  stopTracking(payload?: {
    latitude?: number;
    longitude?: number;
    address?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/stop`, payload || {});
  }

  // ─── Admin Route Assignment APIs ───────────────────────────────────────────

  routeCatalog() {
    return this.http.get<{ data: RouteCatalog }>(`${this.baseUrl}/route-catalog`);
  }

  saveDefinition(id: string | undefined, route: RouteInput) {
    const url = `${this.baseUrl}/route-catalog`;
    return id ? this.http.patch<{ data: { id: string } }>(`${url}/${id}`, route)
      : this.http.post<{ data: { id: string } }>(url, route);
  }

  importDefinitions(companyId: string, radiusM: number, routes: Pick<RouteInput, 'routeName' | 'routeColor' | 'pathPoints'>[]) {
    return this.http.post<{ data: { routeIds: string[] } }>(
      `${this.baseUrl}/route-catalog/import`, { companyId, radiusM, routes });
  }

  assignDefinitions(routeIds: string[], employeeIds: string[]) {
    return this.http.post<{ data: { added: number; routeIds: string[] } }>(
      `${this.baseUrl}/route-catalog/assign`, { routeIds, employeeIds });
  }

  unassignRoute(routeId: string, assignmentId: string) {
    return this.http.delete<{ data: { id: string } }>(`${this.baseUrl}/route-catalog/${routeId}/assignments/${assignmentId}`);
  }

  deleteDefinition(routeId: string, password: string) {
    return this.http.delete(`${this.baseUrl}/route-catalog/${routeId}`, { body: { password } });
  }

  listRoutes(employeeId?: string): Observable<any> {
    let params = new HttpParams();
    if (employeeId) params = params.set('employeeId', employeeId);
    return this.http.get<any>(`${this.baseUrl}/routes`, { params });
  }

  createRoute(payload: {
    employeeId: string;
    routeName?: string;
    description?: string;
    latitude?: number;
    longitude?: number;
    radiusM?: number;
    waypoints?: RouteWaypoint[];
    routes?: Array<{
      routeName: string;
      routeColor?: string;
      routeType?: 'circle' | 'path';
      pathPoints?: RoutePathPoint[];
      coverageMode?: 'inside_route' | 'on_route';
      description?: string;
      latitude: number;
      longitude: number;
      radiusM: number;
      waypoints?: RouteWaypoint[];
    }>;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/routes`, payload);
  }

  updateRoute(id: string, payload: any): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/routes/${id}`, payload);
  }

  deleteRoute(id: string, password: string): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/routes/${id}`, { body: { password } });
  }

  // ─── Admin Live Monitor, Reports & Device Alerts ───────────────────────────

  getLiveMonitor(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/live-monitor`);
  }

  getHistoryTrail(employeeId: string, date: string, movementOnly = false): Observable<any> {
    let params = new HttpParams().set('employeeId', employeeId).set('date', date);
    if (movementOnly) params = params.set('view', 'movement');
    return this.http.get<any>(`${this.baseUrl}/history-trail`, { params });
  }

  uploadWorkPhoto(
    photoType: 'face_punch_in' | 'before_work' | 'after_work',
    photoData: string,
    location?: { latitude?: number; longitude?: number; address?: string }
  ): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/work-photo`, { photoType, photoData, ...(location || {}) });
  }

  getReport(filters: {
    startDate?: string;
    endDate?: string;
    employeeId?: string;
    status?: string;
    onlyDeviceChanged?: boolean;
  }): Observable<any> {
    let params = new HttpParams();
    if (filters.startDate) params = params.set('startDate', filters.startDate);
    if (filters.endDate) params = params.set('endDate', filters.endDate);
    if (filters.employeeId) params = params.set('employeeId', filters.employeeId);
    if (filters.status && filters.status !== 'all') params = params.set('status', filters.status);
    if (filters.onlyDeviceChanged) params = params.set('onlyDeviceChanged', 'true');
    return this.http.get<any>(`${this.baseUrl}/report`, { params });
  }

  getExitTrail(exitId: string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/exits/${exitId}/trail`);
  }

  reviewExit(exitId: string, adminStatus: 'approved' | 'flagged' | 'pending', adminRemarks?: string): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/exits/${exitId}/review`, { adminStatus, adminRemarks });
  }

  listDeviceAlerts(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/device-alerts`);
  }

  resolveDeviceAlert(alertId: string, action: 'approved_new_device' | 'flagged', adminRemarks?: string): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/device-alerts/${alertId}/resolve`, { action, adminRemarks });
  }

  resetEmployeeDevice(employeeId: string): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/employees/${employeeId}/device`);
  }

  assignCurrentPathAsRoute(sessionId: string, payload: { routeName?: string; radiusM?: number } = {}): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/sessions/${sessionId}/assign-current-path`, payload);
  }

  getEmployeeOverview(employeeId: string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/employees/${employeeId}/overview`);
  }

  assignEmployeeSupervisor(employeeId: string, supervisorId: string | null): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/employees/${employeeId}/supervisor`, { supervisorId });
  }

  // ─── Tracker Portal: Dashboard, Safe Employees, Rides & Reports ────────────

  getDashboard(date?: string): Observable<any> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    return this.http.get<any>(`${this.baseUrl}/dashboard`, { params });
  }

  listTrackingEmployees(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/employees`);
  }

  listRideSchedules(filters?: { startDate?: string; endDate?: string; employeeId?: string; routeName?: string }): Observable<any> {
    let params = new HttpParams();
    if (filters?.startDate) params = params.set('startDate', filters.startDate);
    if (filters?.endDate) params = params.set('endDate', filters.endDate);
    if (filters?.employeeId) params = params.set('employeeId', filters.employeeId);
    if (filters?.routeName) params = params.set('routeName', filters.routeName);
    return this.http.get<any>(`${this.baseUrl}/rides`, { params });
  }

  createRideSchedule(payload: {
    employeeId: string;
    workAreaId?: string;
    routeName?: string;
    scheduleDate: string;
    endDate?: string;
    targetRides: number;
    allowedStartTime: string;
    allowedEndTime: string;
    maxMinutesPerRide?: number | null;
    notes?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/rides`, payload);
  }

  updateRideSchedule(id: string, payload: any): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/rides/${id}`, payload);
  }

  deleteRideSchedule(id: string): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/rides/${id}`);
  }

  startRide(payload: {
    scheduleId: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    deviceId: string;
    deviceName: string;
    devicePlatform?: string;
    userAgent?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/rides/start`, payload);
  }

  completeRide(payload: {
    rideId?: string;
    scheduleId?: string;
    latitude?: number;
    longitude?: number;
    address?: string;
    remarks?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/rides/complete`, payload);
  }

  getRidesReport(filters: {
    startDate?: string;
    endDate?: string;
    employeeId?: string;
    routeName?: string;
    completionStatus?: string;
  }): Observable<any> {
    let params = new HttpParams();
    if (filters.startDate) params = params.set('startDate', filters.startDate);
    if (filters.endDate) params = params.set('endDate', filters.endDate);
    if (filters.employeeId) params = params.set('employeeId', filters.employeeId);
    if (filters.routeName) params = params.set('routeName', filters.routeName);
    if (filters.completionStatus && filters.completionStatus !== 'all') {
      params = params.set('completionStatus', filters.completionStatus);
    }
    return this.http.get<any>(`${this.baseUrl}/rides-report`, { params });
  }

  // ─── Tracker Admin Accounts (Company-Scoped) ───────────────────────────────

  listCompanyBranches(companyId?: string): Observable<any> {
    let params = new HttpParams();
    if (companyId) params = params.set('companyId', companyId);
    return this.http.get<any>(`${this.baseUrl}/branches`, { params });
  }

  listTrackerAdmins(companyId?: string): Observable<any> {
    let params = new HttpParams();
    if (companyId) params = params.set('companyId', companyId);
    return this.http.get<any>(`${this.baseUrl}/tracker-admins`, { params });
  }

  createTrackerAdmin(payload: {
    firstName: string;
    lastName?: string;
    email: string;
    password: string;
    companyId?: string;
    branchId?: string | null;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/tracker-admins`, payload);
  }

  toggleTrackerAdminStatus(id: string, isActive: boolean): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/tracker-admins/${id}/status`, { isActive });
  }

  resetTrackerAdminPassword(id: string, newPassword: string): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/tracker-admins/${id}/password`, { newPassword });
  }

  // ─── Field Employee Punch-In Auto-Tracking & Shortcuts ────────────────────

  punchInAndStartTracking(payload: {
    proof: import('../../../core/services/face-pose').LiveProof;
    facePhoto: string;
    workAreaId?: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    deviceId: string;
    deviceName: string;
    devicePlatform?: string;
    userAgent?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/punch-in-track`, payload);
  }

  stopTrackingAndPunchOut(payload: {
    proof: import('../../../core/services/face-pose').LiveProof;
    facePhoto: string;
    latitude?: number;
    longitude?: number;
    address?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/punch-out-stop`, payload);
  }

  submitShortcut(payload: {
    workAreaId?: string | null;
    routeName?: string;
    shortcutTitle: string;
    shortcutReason: string;
    description?: string;
    estimatedTimeSavedMin?: number;
    latitude?: number;
    longitude?: number;
    address?: string;
    shortcutPath?: RoutePathPoint[];
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shortcuts`, payload);
  }

  listMyShortcuts(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/my-shortcuts`);
  }

  listShortcuts(filters?: { status?: string; employeeId?: string }): Observable<any> {
    let params = new HttpParams();
    if (filters?.status && filters.status !== 'all') params = params.set('status', filters.status);
    if (filters?.employeeId) params = params.set('employeeId', filters.employeeId);
    return this.http.get<any>(`${this.baseUrl}/shortcuts`, { params });
  }

  reviewShortcut(id: string, adminStatus: 'approved' | 'rejected' | 'pending', adminRemarks?: string): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/shortcuts/${id}/review`, { adminStatus, adminRemarks });
  }

  // ─── Employee Field Credentials & Today's Punch In/Out List ───────────────

  listEmployeeFieldLogins(date?: string): Observable<any> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    return this.http.get<any>(`${this.baseUrl}/field-logins`, { params });
  }

  upsertEmployeeFieldLogin(
    employeeId: string,
    payload: { username: string; password?: string; isActive?: boolean }
  ): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/field-logins/${employeeId}`, payload);
  }

  toggleEmployeeFieldLoginStatus(employeeId: string, isActive: boolean): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/field-logins/${employeeId}/status`, { isActive });
  }

  // ─── Delegated Tracker Admin Access Control ───────────────────────────────

  listAccessCandidates(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/access-candidates`);
  }

  grantTrackerAccess(payload: { userId: string; scopeBranchId?: string | null }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/access-grants`, payload);
  }

  revokeTrackerAccess(userId: string): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/access-grants/${userId}`);
  }

  // ─── Monthly Attendance & Exact Inside-Route Hours Report ─────────────────

  getMonthlyAttendanceReport(month: string, employeeId?: string | null): Observable<any> {
    let params = new HttpParams().set('month', month);
    if (employeeId && employeeId !== 'ALL') {
      params = params.set('employeeId', employeeId);
    }
    return this.http.get<any>(`${this.baseUrl}/reports/monthly-attendance`, { params });
  }

  downloadMonthlyAttendanceReport(month: string, format: 'xlsx' | 'csv', employeeId?: string | null): Observable<Blob> {
    let params = new HttpParams().set('month', month).set('format', format);
    if (employeeId && employeeId !== 'ALL') {
      params = params.set('employeeId', employeeId);
    }
    return this.http.get(`${this.baseUrl}/reports/monthly-attendance`, {
      params,
      responseType: 'blob'
    });
  }
}
