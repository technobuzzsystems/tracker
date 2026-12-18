import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  SalaryStructureResponse,
  AssignSalaryStructureRequest,
  UpdateSalaryStructureRequest
} from '../models/salary-structure.model';

@Injectable({
  providedIn: 'root'
})
export class SalaryStructureService {
  private http = inject(HttpClient);
  private apiUrl = typeof environment !== 'undefined' ? (environment as any).apiBaseUrl : '';

  get(employeeId: string): Observable<SalaryStructureResponse> {
    return this.http.get<SalaryStructureResponse>(`${this.apiUrl}/employees/${employeeId}/salary-structure`);
  }

  assign(employeeId: string, payload: AssignSalaryStructureRequest): Observable<SalaryStructureResponse> {
    return this.http.post<SalaryStructureResponse>(`${this.apiUrl}/employees/${employeeId}/salary-structure`, payload);
  }

  update(employeeId: string, payload: UpdateSalaryStructureRequest): Observable<SalaryStructureResponse> {
    return this.http.patch<SalaryStructureResponse>(`${this.apiUrl}/employees/${employeeId}/salary-structure`, payload);
  }
}
