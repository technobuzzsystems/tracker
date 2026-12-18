import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CompanySettings {
  company_name?: string;
  company_email?: string;
  company_phone?: string;
  currency?: string;
  timezone?: string;
  payroll_cycle?: string;
  [key: string]: any;
}

@Injectable({
  providedIn: 'root'
})
export class SettingsService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/settings/company`;

  getCompanySettings(): Observable<{ success: boolean; data: CompanySettings }> {
    return this.http.get<{ success: boolean; data: CompanySettings }>(this.apiUrl);
  }

  updateCompanySettings(settings: CompanySettings): Observable<{ success: boolean; data: CompanySettings }> {
    return this.http.put<{ success: boolean; data: CompanySettings }>(this.apiUrl, settings);
  }

  uploadCompanyLogo(file: File): Observable<{ success: boolean; message: string; logo_url: string }> {
    const formData = new FormData();
    formData.append('logo', file);
    return this.http.post<{ success: boolean; message: string; logo_url: string }>(`${this.apiUrl}/logo`, formData);
  }
}
