import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Company {
  id?: string;
  name: string;
  email: string;
  status: string;
  gst_no?: string;
  pan_no?: string;
  phone?: string;
  address?: string;
}

@Injectable({
  providedIn: 'root'
})
export class CompanyService {
  private apiUrl = `${environment.apiBaseUrl}/companies`;

  constructor(private http: HttpClient) {}

  getCompanies(params?: any): Observable<any> {
    let httpParams = new HttpParams();
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key]) {
          httpParams = httpParams.set(key, params[key]);
        }
      });
    }
    return this.http.get<any>(this.apiUrl, { params: httpParams });
  }

  getCompany(id: string): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/${id}`);
  }

  createCompany(data: Company): Observable<any> {
    return this.http.post<any>(this.apiUrl, data);
  }

  updateCompany(id: string, data: Partial<Company>): Observable<any> {
    return this.http.patch<any>(`${this.apiUrl}/${id}`, data);
  }

  deleteCompany(id: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/${id}`);
  }

  onboardCustomer(data: {
    company_name: string;
    company_code: string;
    branch_name?: string;
    admin_email: string;
    admin_password: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/onboard`, data);
  }
}
