import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { shareReplay } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import {
  Role,
  Department,
  Designation,
  OrganizationLookupsResponse
} from '../models/organization.model';

@Injectable({
  providedIn: 'root'
})
export class OrganizationService {
  private http = inject(HttpClient);
  private apiUrl = typeof environment !== 'undefined' ? (environment as any).apiBaseUrl : '';

  private roles$?: Observable<OrganizationLookupsResponse<Role>>;
  private departments$?: Observable<OrganizationLookupsResponse<Department>>;
  private designations$?: Observable<OrganizationLookupsResponse<Designation>>;

  getRoles(): Observable<OrganizationLookupsResponse<Role>> {
    if (!this.roles$) {
      this.roles$ = this.http
        .get<OrganizationLookupsResponse<Role>>(`${this.apiUrl}/organization/roles`)
        .pipe(shareReplay(1));
    }
    return this.roles$;
  }

  getDepartments(): Observable<OrganizationLookupsResponse<Department>> {
    if (!this.departments$) {
      this.departments$ = this.http
        .get<OrganizationLookupsResponse<Department>>(`${this.apiUrl}/organization/departments`)
        .pipe(shareReplay(1));
    }
    return this.departments$;
  }

  getDesignations(): Observable<OrganizationLookupsResponse<Designation>> {
    if (!this.designations$) {
      this.designations$ = this.http
        .get<OrganizationLookupsResponse<Designation>>(`${this.apiUrl}/organization/designations`)
        .pipe(shareReplay(1));
    }
    return this.designations$;
  }
}
