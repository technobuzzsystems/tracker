import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';

export interface SalaryComponent {
  id: string;
  name: string;
  type: 'earning' | 'deduction' | 'tracking';
  is_active: boolean;
  company_id?: string;
  branch_id?: string;
  created_at?: string;
}

export interface SalaryComponentResponse {
  success: boolean;
  data: SalaryComponent[];
}

export interface SingleSalaryComponentResponse {
  success: boolean;
  data: SalaryComponent;
}

@Injectable({
  providedIn: 'root'
})
export class SalaryComponentService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/salary-components`;

  getComponents(type?: 'earning' | 'deduction', isActive?: boolean): Observable<SalaryComponentResponse> {
    let params: any = {};
    if (type) params.type = type;
    if (isActive !== undefined) params.is_active = isActive;
    return this.http.get<SalaryComponentResponse>(this.apiUrl, { params });
  }

  createComponent(data: { name: string; type: 'earning' | 'deduction' | 'tracking'; is_active?: boolean }): Observable<SingleSalaryComponentResponse> {
    return this.http.post<SingleSalaryComponentResponse>(this.apiUrl, data);
  }

  updateComponent(id: string, data: { name?: string; is_active?: boolean }): Observable<SingleSalaryComponentResponse> {
    return this.http.put<SingleSalaryComponentResponse>(`${this.apiUrl}/${id}`, data);
  }

  deleteComponent(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }

  getPayslipSettings(): Observable<any> {
    return this.http.get(`${environment.apiBaseUrl}/companies/payslip-settings`);
  }

  updatePayslipSettings(data: any): Observable<any> {
    return this.http.put(`${environment.apiBaseUrl}/companies/payslip-settings`, data);
  }
}
