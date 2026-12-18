import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { DashboardSummaryResponse } from '../models/dashboard.models';
import { environment } from '../../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class DashboardService {
  private http = inject(HttpClient);
  // We assume an environment file has the apiUrl, if not we'll fallback to empty string
  private apiUrl = typeof environment !== 'undefined' ? (environment as any).apiBaseUrl : '';

  getSummary(): Observable<DashboardSummaryResponse> {
    return this.http.get<DashboardSummaryResponse>(`${this.apiUrl}/dashboard/summary`);
  }

  getActivities(): Observable<import('../models/dashboard.models').DashboardActivityResponse> {
    return this.http.get<import('../models/dashboard.models').DashboardActivityResponse>(`${this.apiUrl}/dashboard/activities`);
  }

  getChartsData(): Observable<import('../models/dashboard.models').DashboardChartsResponse> {
    return this.http.get<import('../models/dashboard.models').DashboardChartsResponse>(`${this.apiUrl}/dashboard/charts`);
  }
}
