import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface AttendancePolicy {
  id?: string;
  standard_hours_per_day: number;
  grace_period_minutes: number;
  half_day_threshold_hours: number;
  shift_start_time: string;
  shift_end_time: string;
  ot_rate_multiplier: number;
  weekly_off_days: number[];
  early_exit_grace_minutes: number;
  overtime_threshold_minutes: number;
  absent_threshold_hours: number;
  max_paid_leaves: number;
  salary_calculation_method: string;
  custom_divisor: number | null;
  holiday_work_compensation: string;
  comp_off_validity_days: number;
}

export interface Holiday {
  id?: string;
  name: string;
  holiday_date: string;
  holiday_year?: number;
  is_recurring: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class AttendancePolicyService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}`;

  getPolicy(): Observable<ApiResponse<AttendancePolicy>> {
    return this.http.get<ApiResponse<AttendancePolicy>>(`${this.apiUrl}/attendance/policy`);
  }

  updatePolicy(policy: Partial<AttendancePolicy>): Observable<ApiResponse<AttendancePolicy>> {
    return this.http.patch<ApiResponse<AttendancePolicy>>(`${this.apiUrl}/attendance/policy`, policy);
  }

  getHolidays(): Observable<ApiResponse<Holiday[]>> {
    return this.http.get<ApiResponse<Holiday[]>>(`${this.apiUrl}/holidays`);
  }

  createHoliday(holiday: Holiday): Observable<ApiResponse<Holiday>> {
    return this.http.post<ApiResponse<Holiday>>(`${this.apiUrl}/holidays`, holiday);
  }

  updateHoliday(id: string, holiday: Holiday): Observable<ApiResponse<Holiday>> {
    return this.http.patch<ApiResponse<Holiday>>(`${this.apiUrl}/holidays/${id}`, holiday);
  }

  deleteHoliday(id: string): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.apiUrl}/holidays/${id}`);
  }
}
