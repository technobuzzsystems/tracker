import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface TaxDeclaration {
  employeeId: string;
  financialYear: string;
  regime: 'old' | 'new';
  section80c?: any;
  section80d?: any;
  section80ccd?: any;
  hraDetails?: any;
  ltaDetails?: any;
  homeLoan?: any;
  otherIncome?: any;
  otherDeductions?: any;
  previousEmployment?: any;
  status?: string;
}

@Injectable({
  providedIn: 'root'
})
export class TaxService {
  private apiUrl = `${environment.apiBaseUrl}/tax`;

  constructor(private http: HttpClient) {}

  getDeclarations(employeeId: string, financialYear: string): Observable<any> {
    let params = new HttpParams()
      .set('employeeId', employeeId)
      .set('financialYear', financialYear);
    return this.http.get(`${this.apiUrl}/declarations`, { params });
  }

  saveDeclarations(data: TaxDeclaration): Observable<any> {
    return this.http.post(`${this.apiUrl}/declarations`, data);
  }

  downloadOfficialForm16(employeeId: string, financialYear: string): void {
    this.http.get<any>(`${environment.apiBaseUrl}/dms/employee/me`).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const form16Doc = res.data.find((d: any) => 
            (d.type_name === 'Form 16' || d.type_name === 'FORM_16') && 
            (d.file_name?.includes(financialYear) || d.metadata?.financialYear === financialYear)
          );
          if (form16Doc) {
            const url = `${this.apiUrl}/form16/official?employeeId=${employeeId}&financialYear=${financialYear}&dmsDocId=${form16Doc.id}`;
            this.http.get(url, { responseType: 'blob' }).subscribe({
              next: (blob) => {
                const downloadUrl = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = downloadUrl;
                link.download = `Form16_PartA_${financialYear}.pdf`;
                link.click();
                window.URL.revokeObjectURL(downloadUrl);
              },
              error: () => alert('Failed to download Official Form 16.')
            });
          } else {
            alert(`Your Official Form 16 Part A for ${financialYear} has not been uploaded by HR yet. Please download the Annual Tax Summary instead.`);
          }
        }
      },
      error: () => alert('Failed to check for Official Form 16 in Document Management System.')
    });
  }

  downloadTaxSummary(employeeId: string, financialYear: string): void {
    const url = `${this.apiUrl}/form16/summary?employeeId=${employeeId}&financialYear=${financialYear}`;
    this.http.get(url, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const downloadUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = `Tax_Summary_${financialYear}.pdf`;
        link.click();
        window.URL.revokeObjectURL(downloadUrl);
      },
      error: () => alert('Failed to download Tax Summary.')
    });
  }

  uploadProof(employeeId: string, documentTypeId: string, file: File): Observable<any> {
    const formData = new FormData();
    formData.append('document', file);
    formData.append('employee_id', employeeId);
    formData.append('document_type_id', documentTypeId);
    formData.append('allowMultiple', 'true');
    
    return this.http.post(`${environment.apiBaseUrl}/dms/upload`, formData);
  }

  updateDeclarationSections(id: string, data: Partial<TaxDeclaration>): Observable<any> {
    return this.http.patch(`${this.apiUrl}/declarations/${id}/sections`, data);
  }
}
