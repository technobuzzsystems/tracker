import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface OvertimeRequest {
  id: string;
  employee_id: string;
  first_name: string;
  last_name: string;
  employee_code: string;
  department_name: string;
  overtime_date: string;
  requested_hours: number;
  approved_hours: number | null;
  reason: string;
  status: string;
  manager_remarks: string;
  created_at: string;
}

export interface OvertimeListResponse {
  success: boolean;
  message: string;
  data: {
    requests: OvertimeRequest[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    }
  };
}

@Injectable({
  providedIn: 'root'
})
export class OvertimeService {
  private http = inject(HttpClient);
  private apiUrl = `${(environment as any).apiBaseUrl}/overtime`;

  getAll(params?: { page?: number, limit?: number, status?: string, employeeId?: string, month?: number, year?: number }): Observable<OvertimeListResponse> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<OvertimeListResponse>(this.apiUrl, { params: httpParams });
  }

  create(payload: { employeeId: string, date: string, expectedOtUntil: string, reason: string }): Observable<any> {
    return this.http.post(this.apiUrl, payload);
  }

  updateStatus(id: string, payload: { status: string, approved_hours?: number, manager_remarks?: string }): Observable<any> {
    return this.http.put(`${this.apiUrl}/${id}/status`, payload);
  }
}
