import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class PerformanceService {
  private apiUrl = `${environment.apiBaseUrl}/performance`;

  constructor(private http: HttpClient) {}

  // Cycles
  getCycles(): Observable<any> { return this.http.get(`${this.apiUrl}/cycles`); }
  createCycle(data: any): Observable<any> { return this.http.post(`${this.apiUrl}/cycles`, data); }
  
  // KPIs
  getKPIs(): Observable<any> { return this.http.get(`${this.apiUrl}/kpis`); }
  createKPI(data: any): Observable<any> { return this.http.post(`${this.apiUrl}/kpis`, data); }
  assignKPIs(data: any): Observable<any> { return this.http.post(`${this.apiUrl}/assign`, data); }
  
  // Dashboards
  getCompanyDashboard(cycleId?: string): Observable<any> { return this.http.get(`${this.apiUrl}/company/dashboard`, { params: cycleId ? {cycleId} : {} }); }
  getBranchDashboard(cycleId?: string): Observable<any> { return this.http.get(`${this.apiUrl}/branch/dashboard`, { params: cycleId ? {cycleId} : {} }); }
  
  // Employee Reviews
  getMyGoals(cycleId?: string): Observable<any> { return this.http.get(`${this.apiUrl}/my-goals`, { params: cycleId ? {cycleId} : {} }); }
  submitSelfReview(data: any): Observable<any> { return this.http.post(`${this.apiUrl}/reviews/self`, data); }
  getMyHistory(): Observable<any> { return this.http.get(`${this.apiUrl}/my-history`); }
  
  // Admin actions
  getCompanyPendingReviews(cycleId?: string): Observable<any> { return this.http.get(`${this.apiUrl}/company/pending-reviews`, { params: cycleId ? {cycleId} : {} }); }
  getBranchEmployees(cycleId?: string): Observable<any> { return this.http.get(`${this.apiUrl}/branch/employees`, { params: cycleId ? {cycleId} : {} }); }
  getEmployeePerformance(performanceId: string): Observable<any> { return this.http.get(`${this.apiUrl}/branch/employees/${performanceId}`); }
  submitBranchReview(data: any): Observable<any> { return this.http.post(`${this.apiUrl}/reviews/branch`, data); }
  submitFinalReview(data: any): Observable<any> { return this.http.post(`${this.apiUrl}/reviews/final`, data); }
}
