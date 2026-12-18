import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { Observable } from 'rxjs';

export interface DocumentType {
  id?: number;
  name: string;
  category: string;
  is_mandatory: boolean;
  requires_expiry: boolean;
  max_size: number;
  allowed_types: string;
}

export interface EmployeeDocument {
  id?: number;
  document_type_id: number;
  file_name: string;
  file_path: string;
  status: string;
  remarks?: string;
  expiry_date?: string;
  type_name?: string;
  category?: string;
}

@Injectable({
  providedIn: 'root'
})
export class DmsService {
  private apiUrl = `${environment.apiBaseUrl}/dms`;

  constructor(private http: HttpClient) {}

  // Document Types
  getDocumentTypes(): Observable<any> {
    return this.http.get(`${this.apiUrl}/types`);
  }

  createDocumentType(data: DocumentType): Observable<any> {
    return this.http.post(`${this.apiUrl}/types`, data);
  }

  updateDocumentType(id: number, data: DocumentType): Observable<any> {
    return this.http.put(`${this.apiUrl}/types/${id}`, data);
  }

  // Employee Documents
  uploadEmployeeDocument(employeeId: string | number, documentTypeId: number, file: File): Observable<any> {
    const formData = new FormData();
    formData.append('employee_id', employeeId.toString());
    formData.append('document_type_id', documentTypeId.toString());
    formData.append('document', file);

    return this.http.post(`${this.apiUrl}/upload`, formData);
  }

  getEmployeeDocuments(employeeId: string | number): Observable<any> {
    return this.http.get(`${this.apiUrl}/employee/${employeeId}`);
  }

  getPendingVerifications(): Observable<any> {
    return this.http.get(`${this.apiUrl}/pending-verifications`);
  }

  verifyDocument(id: number, status: string, remarks: string): Observable<any> {
    return this.http.patch(`${this.apiUrl}/verify/${id}`, { status, remarks });
  }

  deleteDocument(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${id}`);
  }

  // MIS Reports
  getDashboardStats(): Observable<any> {
    return this.http.get(`${this.apiUrl}/reports/dashboard-stats`);
  }

  getMissingDocumentsReport(): Observable<any> {
    return this.http.get(`${this.apiUrl}/reports/missing`);
  }

  downloadDocument(id: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/download/${id}`, { responseType: 'blob' });
  }

  downloadSystemDocument(type: string, year?: string): Observable<Blob> {
    let url = '';
    if (type === 'payslip') {
      // Need a way to fetch latest payslip. 
      // For now we'll add an endpoint to ess to download latest payslip
      url = `${environment.apiBaseUrl}/ess/documents/payslip/download`;
    } else if (type === 'form16') {
      url = `${environment.apiBaseUrl}/tax/form16/official`;
      if (year) url += `?year=${year}`;
    } else if (type === 'tax-summary') {
      url = `${environment.apiBaseUrl}/tax/form16/summary`;
      if (year) url += `?year=${year}`;
    } else {
      url = `${environment.apiBaseUrl}/ess/documents/${type}/download`;
      if (year) url += `?year=${year}`;
    }
    return this.http.get(url, { responseType: 'blob' });
  }
}
