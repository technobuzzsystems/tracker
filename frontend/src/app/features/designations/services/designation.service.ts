import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  DesignationListResponse,
  DesignationResponse,
  CreateDesignationRequest,
  UpdateDesignationRequest,
  DesignationQueryParams
} from '../models/designation.model';
import { ApiResponse } from '../../../core/models/api-response.model';

@Injectable({
  providedIn: 'root'
})
export class DesignationService {
  private http = inject(HttpClient);
  private apiUrl = typeof environment !== 'undefined' ? (environment as any).apiBaseUrl : '';

  getAll(queryParams?: DesignationQueryParams): Observable<DesignationListResponse> {
    let params = new HttpParams();
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, value.toString());
        }
      });
    }
    return this.http.get<DesignationListResponse>(`${this.apiUrl}/designations`, { params });
  }

  getById(id: string): Observable<DesignationResponse> {
    return this.http.get<DesignationResponse>(`${this.apiUrl}/designations/${id}`);
  }

  create(payload: CreateDesignationRequest): Observable<DesignationResponse> {
    return this.http.post<DesignationResponse>(`${this.apiUrl}/designations`, payload);
  }

  update(id: string, payload: UpdateDesignationRequest): Observable<DesignationResponse> {
    return this.http.patch<DesignationResponse>(`${this.apiUrl}/designations/${id}`, payload);
  }

  delete(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.apiUrl}/designations/${id}`);
  }
}
