import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface CompOffRequest {
  id: string;
  employee_id: string;
  first_name: string;
  last_name: string;
  employee_code: string;
  department_name: string;
  worked_date: string;
  days_earned: number;
  reason: string;
  status: string;
  manager_remarks: string;
  expires_at: string;
  created_at: string;
}

export interface CompOffListResponse {
  success: boolean;
  message: string;
  data: {
    requests: CompOffRequest[];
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
export class CompOffService {
  private http = inject(HttpClient);
  private apiUrl = `${(environment as any).apiBaseUrl}/comp-off`;

  getAll(params?: { page?: number, limit?: number, status?: string, employeeId?: string, month?: number, year?: number }): Observable<CompOffListResponse> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<CompOffListResponse>(this.apiUrl, { params: httpParams });
  }

  create(payload: { employeeId: string, workedDate: string, workType: string, daysEarned: number, reason: string }): Observable<any> {
    return this.http.post(this.apiUrl, payload);
  }

  updateStatus(id: string, payload: { status: string, days_earned?: number, manager_remarks?: string }): Observable<any> {
    return this.http.put(`${this.apiUrl}/${id}/status`, payload);
  }
}
