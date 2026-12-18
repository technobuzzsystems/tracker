import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  PayrollRunResponse,
  PayrollRunListResponse,
  CreatePayrollRunRequest,
  UpdatePayrollRunRequest,
  ProcessPayrollResponse,
  PayrollResultsResponse,
  PayslipDetailsResponse
} from '../models/payroll.model';
import { ApiResponse } from '../../../core/models/api-response.model';

@Injectable({
  providedIn: 'root'
})
export class PayrollService {
  private http = inject(HttpClient);
  private apiUrl = typeof environment !== 'undefined' ? (environment as any).apiBaseUrl : '';

  getAll(): Observable<PayrollRunListResponse> {
    return this.http.get<PayrollRunListResponse>(`${this.apiUrl}/payroll/runs`);
  }

  getById(id: string): Observable<PayrollRunResponse> {
    return this.http.get<PayrollRunResponse>(`${this.apiUrl}/payroll/runs/${id}`);
  }

  create(payload: CreatePayrollRunRequest): Observable<PayrollRunResponse> {
    return this.http.post<PayrollRunResponse>(`${this.apiUrl}/payroll/runs`, payload);
  }

  update(id: string, payload: UpdatePayrollRunRequest): Observable<PayrollRunResponse> {
    return this.http.patch<PayrollRunResponse>(`${this.apiUrl}/payroll/runs/${id}`, payload);
  }

  delete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.apiUrl}/payroll/runs/${id}`);
  }

  process(id: string): Observable<ProcessPayrollResponse> {
    return this.http.post<ProcessPayrollResponse>(`${this.apiUrl}/payroll/runs/${id}/process`, {});
  }

  finalize(id: string): Observable<PayrollRunResponse> {
    return this.http.post<PayrollRunResponse>(`${this.apiUrl}/payroll/runs/${id}/finalize`, {});
  }

  getResults(id: string): Observable<PayrollResultsResponse> {
    return this.http.get<PayrollResultsResponse>(`${this.apiUrl}/payroll/runs/${id}/payslips`);
  }

  getPayslipDetails(payslipId: string): Observable<ApiResponse<PayslipDetailsResponse>> {
    return this.http.get<ApiResponse<PayslipDetailsResponse>>(`${this.apiUrl}/payroll/payslips/${payslipId}`);
  }

  downloadPayslipPDF(payslipId: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/payroll/payslips/${payslipId}/pdf`, {
      responseType: 'blob'
    });
  }

  sharePayslip(payslipId: string, action: 'share' | 'unshare'): Observable<any> {
    return this.http.put(`${this.apiUrl}/payroll/payslips/${payslipId}/${action}`, {});
  }
}
