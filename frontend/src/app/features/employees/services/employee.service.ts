import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  EmployeeListResponse,
  EmployeeResponse,
  CreateEmployeeRequest,
  UpdateEmployeeRequest,
  EmployeeQueryParams
} from '../models/employee.model';
import { ApiResponse } from '../../../core/models/api-response.model';

@Injectable({
  providedIn: 'root'
})
export class EmployeeService {
  private http = inject(HttpClient);
  private apiUrl = typeof environment !== 'undefined' ? (environment as any).apiBaseUrl : '';

  getAll(queryParams?: EmployeeQueryParams): Observable<EmployeeListResponse> {
    let params = new HttpParams();
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, value.toString());
        }
      });
    }
    return this.http.get<EmployeeListResponse>(`${this.apiUrl}/employees`, { params });
  }

  getNextEmployeeCode(): Observable<ApiResponse<{ nextCode: string }>> {
    return this.http.get<ApiResponse<{ nextCode: string }>>(`${this.apiUrl}/employees/next-code`);
  }

  getById(id: string): Observable<EmployeeResponse> {
    return this.http.get<EmployeeResponse>(`${this.apiUrl}/employees/${id}`);
  }

  create(payload: CreateEmployeeRequest): Observable<EmployeeResponse> {
    return this.http.post<EmployeeResponse>(`${this.apiUrl}/employees`, payload);
  }

  update(id: string, payload: UpdateEmployeeRequest): Observable<EmployeeResponse> {
    return this.http.patch<EmployeeResponse>(`${this.apiUrl}/employees/${id}`, payload);
  }

  delete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.apiUrl}/employees/${id}`);
  }

  approve(id: string): Observable<EmployeeResponse> {
    return this.http.patch<EmployeeResponse>(`${this.apiUrl}/employees/${id}/approve`, {});
  }

  reject(id: string): Observable<EmployeeResponse> {
    return this.http.patch<EmployeeResponse>(`${this.apiUrl}/employees/${id}/reject`, {});
  }
}
