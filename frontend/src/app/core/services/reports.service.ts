import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DashboardKPIs {
  hr: { totalEmployees: number; activeDepartments: number };
  payroll: { totalNetPaid: number; totalGrossPaid: number };
  attendance: { presentToday: number };
}

export interface ReportData {
  title: string;
  headers: string[];
  rows: any[][];
}

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/reports`;

  getDashboardKPIs(): Observable<{ status: string; data: DashboardKPIs }> {
    return this.http.get<{ status: string; data: DashboardKPIs }>(`${this.apiUrl}/kpis`);
  }

  generateReport(reportType: string, month?: number, year?: number, departmentId?: string): Observable<{ status: string; data: ReportData }> {
    let params = new HttpParams().set('reportType', reportType);
    if (month) params = params.set('month', month);
    if (year) params = params.set('year', year);
    if (departmentId) params = params.set('departmentId', departmentId);

    return this.http.get<{ status: string; data: ReportData }>(`${this.apiUrl}/generate`, { params });
  }

  exportToCSV(reportData: ReportData) {
    const csvRows = [];
    csvRows.push(reportData.headers.join(','));
    for (const row of reportData.rows) {
      const escapedRow = row.map(v => typeof v === 'string' ? `"${v.replace(/"/g, '""')}"` : v);
      csvRows.push(escapedRow.join(','));
    }
    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportData.title.replace(/ /g, '_')}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  }
}
