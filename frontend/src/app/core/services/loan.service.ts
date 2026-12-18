import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface LoanPolicy {
  id?: string;
  name: string;
  maxAmount: number;
  interestRate: number;
  maxTenureMonths: number;
}

export interface LoanApplication {
  id?: string;
  employeeId: string;
  employeeName?: string;
  policyId: string;
  amount: number;
  tenureMonths: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'DISBURSED' | 'CLOSED';
  appliedDate: string;
  approvedDate?: string;
  remainingBalance?: number;
  employeeCode?: string;
}

import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class LoanService {
  private apiUrl = `${environment.apiBaseUrl}/loans`;

  constructor(private http: HttpClient) {}

  getPolicies(): Observable<LoanPolicy[]> {
    const cb = new Date().getTime().toString();
    return this.http.get<any>(`${this.apiUrl}/types`, { params: { _cb: cb } }).pipe(
      map(res => (res.data || []).map((t: any) => ({
        id: t.id,
        name: t.name,
        maxAmount: t.max_amount,
        interestRate: t.interest_rate,
        maxTenureMonths: t.max_duration || 24
      })))
    );
  }

  createPolicy(policy: LoanPolicy): Observable<LoanPolicy> {
    const payload = {
      name: policy.name,
      interest_type: 'FLAT',
      interest_rate: policy.interestRate,
      max_amount: policy.maxAmount,
      max_duration: policy.maxTenureMonths
    };
    return this.http.post<any>(`${this.apiUrl}/types`, payload).pipe(
      map(res => res.data)
    );
  }

  getApplications(): Observable<LoanApplication[]> {
    const cb = new Date().getTime().toString();
    return this.http.get<any>(`${this.apiUrl}`, { params: { _cb: cb } }).pipe(
      map(res => (res.data || []).map((l: any) => ({
        id: l.id,
        employeeId: l.employee_id,
        employeeName: l.first_name ? `${l.first_name} ${l.last_name}` : 'Unknown Employee',
        policyId: l.loan_type_id,
        amount: l.principal_amount,
        tenureMonths: l.duration_months,
        reason: l.loan_type_name,
        status: l.status,
        appliedDate: l.applied_date,
        remainingBalance: l.remaining_balance,
        employeeCode: l.employee_code
      })))
    );
  }

  getMyApplications(employeeId: string): Observable<LoanApplication[]> {
    const cb = new Date().getTime().toString();
    return this.http.get<any>(`${this.apiUrl}/history`, { params: { _cb: cb } }).pipe(
      map(res => (res.data || []).map((l: any) => ({
        id: l.id,
        employeeId: l.employee_id,
        policyId: l.loan_type_id,
        amount: l.principal_amount,
        tenureMonths: l.duration_months,
        reason: l.loan_type_name,
        status: l.status,
        appliedDate: l.applied_date,
        remainingBalance: l.remaining_balance
      })))
    );
  }

  applyForLoan(application: any): Observable<LoanApplication> {
    const principal = Number(application.amount) || 0;
    const tenure = Math.max(1, Number(application.tenureMonths) || 1);
    const annualRate = Number(application.interestRate) || 0;
    // Flat interest: total interest = P * r * t / 100 (r annual %, t in years)
    const totalInterest = principal * (annualRate / 100) * (tenure / 12);
    const totalRepayment = principal + totalInterest;
    const emiAmount = totalRepayment / tenure;

    const payload = {
      loan_type_id: application.policyId,
      principal_amount: principal,
      interest_rate: annualRate,
      interest_type: 'FLAT',
      duration_months: tenure,
      emi_amount: Math.round(emiAmount * 100) / 100,
      total_repayment: Math.round(totalRepayment * 100) / 100,
      emi_start_date: new Date().toISOString().slice(0, 10)
    };

    return this.http.post<any>(`${this.apiUrl}/apply`, payload).pipe(
      map(res => res.data)
    );
  }

  approveLoan(id: string): Observable<LoanApplication> {
    return this.http.put<any>(`${this.apiUrl}/${id}/approve`, {}).pipe(
      map(res => res.data)
    );
  }

  rejectLoan(id: string): Observable<LoanApplication> {
    return this.http.put<any>(`${this.apiUrl}/${id}/reject`, {}).pipe(
      map(res => res.data)
    );
  }
}
