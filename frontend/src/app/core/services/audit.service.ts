import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AuditLog {
  id: string;
  user_id: string;
  role: string;
  company_id: string;
  branch_id: string;
  module: string;
  action: string;
  record_id: string;
  old_value: string; // JSON string
  new_value: string; // JSON string
  status: string;
  ip_address: string;
  device: string;
  created_at: string;
  first_name: string;
  last_name: string;
  email: string;
}

export interface AuditMetrics {
  totalActivities: number;
  failedActions: number;
  todaysActivities: number;
}

export interface AuditResponse {
  status: string;
  data: {
    logs: AuditLog[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

@Injectable({
  providedIn: 'root'
})
export class AuditService {
  private apiUrl = `${environment.apiBaseUrl}/audit-logs`;

  constructor(private http: HttpClient) {}

  getAuditLogs(filters: any): Observable<AuditResponse> {
    let params = new HttpParams();
    Object.keys(filters).forEach(key => {
      if (filters[key] !== null && filters[key] !== undefined && filters[key] !== '') {
        params = params.set(key, filters[key]);
      }
    });

    return this.http.get<AuditResponse>(this.apiUrl, { params });
  }

  getAuditMetrics(): Observable<{ status: string; data: AuditMetrics }> {
    return this.http.get<{ status: string; data: AuditMetrics }>(`${this.apiUrl}/metrics`);
  }
}
