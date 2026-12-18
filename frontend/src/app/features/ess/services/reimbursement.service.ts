import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface ExpenseClaim {
  id: string;
  employee_id: string;
  company_id: string;
  category_id: string;
  expense_date: string;
  amount_claimed: string;
  description: string;
  status: string;
  submitted_date?: string;
  category_name?: string;
  documents?: any[];
  approvals?: any[];
  first_name?: string;
  last_name?: string;
  employee_code?: string;
}

@Injectable({
  providedIn: 'root'
})
export class ReimbursementService {
  private http = inject(HttpClient);
  private apiBaseUrl = `${environment.apiBaseUrl}/reimbursement`;

  getCategories(): Observable<any> {
    return this.http.get(`${this.apiBaseUrl}/categories`);
  }

  createCategory(data: any): Observable<any> {
    return this.http.post(`${this.apiBaseUrl}/categories`, data);
  }

  updateCategory(id: string, data: any): Observable<any> {
    return this.http.put(`${this.apiBaseUrl}/categories/${id}`, data);
  }

  deleteCategory(id: string): Observable<any> {
    return this.http.delete(`${this.apiBaseUrl}/categories/${id}`);
  }

  getPolicies(): Observable<any> {
    return this.http.get(`${this.apiBaseUrl}/policies`);
  }

  getMyClaims(): Observable<any> {
    return this.http.get(`${this.apiBaseUrl}/my-claims`);
  }

  getClaimDetails(id: string): Observable<any> {
    return this.http.get(`${this.apiBaseUrl}/my-claims/${id}`);
  }

  submitClaim(formData: FormData): Observable<any> {
    return this.http.post(`${this.apiBaseUrl}/my-claims`, formData);
  }

  getPendingClaims(): Observable<any> {
    return this.http.get(`${this.apiBaseUrl}/pending-claims`);
  }

  approveClaim(id: string, payload: any): Observable<any> {
    return this.http.patch(`${this.apiBaseUrl}/claims/${id}/approve`, payload);
  }
}
