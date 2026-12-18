import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface PfSummary {
  employeeCount: number;
  totalPfWages: number;
  employeePf: number;
  employerPf: number;
  epsContribution: number;
  totalRemittance: number;
}

export interface PfContribution {
  employeeCode: string;
  employeeName: string;
  uan: string;
  pfWages: number;
  employeePf: number;
  employerPf: number;
  epsContribution: number;
}

export interface ChallanHistory {
  id?: string;
  wage_month: string;
  trrn: string;
  amount: number;
  payment_date: string;
  status: string;
  created_at?: string;
}

@Injectable({
  providedIn: 'root'
})
export class ComplianceService {
  private readonly API_URL = `${environment.apiBaseUrl}/compliance`;

  constructor(private http: HttpClient) {}

  generateEcr(payMonth: number, payYear: number): Observable<Blob> {
    let params = new HttpParams()
      .set('payMonth', payMonth.toString())
      .set('payYear', payYear.toString());
    
    return this.http.get(`${this.API_URL}/epfo/ecr`, {
      params,
      responseType: 'blob'
    });
  }

  getPfSummary(payMonth: number, payYear: number): Observable<{status: string, data: PfSummary}> {
    let params = new HttpParams()
      .set('payMonth', payMonth.toString())
      .set('payYear', payYear.toString());
      
    return this.http.get<{status: string, data: PfSummary}>(`${this.API_URL}/epfo/summary`, { params });
  }

  getPfContributionReport(payMonth: number, payYear: number): Observable<{status: string, data: PfContribution[]}> {
    let params = new HttpParams()
      .set('payMonth', payMonth.toString())
      .set('payYear', payYear.toString());
      
    return this.http.get<{status: string, data: PfContribution[]}>(`${this.API_URL}/epfo/contribution-report`, { params });
  }

  getChallanHistory(): Observable<{status: string, data: ChallanHistory[]}> {
    return this.http.get<{status: string, data: ChallanHistory[]}>(`${this.API_URL}/epfo/challan`);
  }

  saveChallanHistory(data: Partial<ChallanHistory>): Observable<{status: string, data: ChallanHistory}> {
    return this.http.post<{status: string, data: ChallanHistory}>(`${this.API_URL}/epfo/challan`, data);
  }
}
