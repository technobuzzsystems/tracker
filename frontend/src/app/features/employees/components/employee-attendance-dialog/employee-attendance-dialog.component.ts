import {
  Component,
  inject,
  signal,
  OnInit,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatOptionModule } from '@angular/material/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { FormsModule } from '@angular/forms';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AttendanceService } from '../../../attendance/services/attendance.service';
import { 
  EmployeeDailyDetailResponse, 
  DailyAttendanceRecord,
  AttendanceStatus 
} from '../../../attendance/models/attendance.model';

export interface EmployeeAttendanceDialogData {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
}

@Component({
  selector: 'app-employee-attendance-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    MatOptionModule,
    MatFormFieldModule,
    MatInputModule,
    FormsModule,
    MatSnackBarModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './employee-attendance-dialog.component.html',
  styleUrls: ['./employee-attendance-dialog.component.scss']
})
export class EmployeeAttendanceDialogComponent implements OnInit {
  readonly dialogRef = inject(MatDialogRef<EmployeeAttendanceDialogComponent>);
  public data: EmployeeAttendanceDialogData = inject(MAT_DIALOG_DATA);
  private attendanceService = inject(AttendanceService);
  private snackBar = inject(MatSnackBar);

  readonly isLoading = signal<boolean>(true);
  readonly isSaving = signal<boolean>(false);
  readonly attendanceData = signal<EmployeeDailyDetailResponse['data'] | null>(null);
  readonly currentMonth = signal<number>(new Date().getMonth() + 1);
  readonly currentYear = signal<number>(new Date().getFullYear());
  readonly selectedMonth = signal<number>(new Date().getMonth() + 1);
  readonly selectedYear = signal<number>(new Date().getFullYear());

  readonly months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' }
  ];

  readonly years = signal<number[]>([]);

  readonly statusOptions: { value: AttendanceStatus; label: string }[] = [
    { value: 'present', label: 'Present' },
    { value: 'absent', label: 'Absent' },
    { value: 'half_day', label: 'Half Day' },
    { value: 'on_leave', label: 'On Leave' }
  ];

  ngOnInit(): void {
    this.generateYears();
    this.loadAttendance();
  }

  private generateYears(): void {
    const currentYear = new Date().getFullYear();
    const years = [];
    for (let i = currentYear - 2; i <= currentYear + 1; i++) {
      years.push(i);
    }
    this.years.set(years);
  }

  loadAttendance(): void {
    this.isLoading.set(true);
    this.attendanceService.getEmployeeDailyDetail(
      this.data.employeeId,
      this.selectedMonth(),
      this.selectedYear()
    ).subscribe({
      next: (res) => {
        this.attendanceData.set(res.data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.snackBar.open(
          err.error?.message || 'Failed to load attendance data',
          'Close',
          { duration: 5000 }
        );
        this.isLoading.set(false);
      }
    });
  }

  onMonthChange(month: number): void {
    this.selectedMonth.set(month);
    this.loadAttendance();
  }

  onYearChange(year: number): void {
    this.selectedYear.set(year);
    this.loadAttendance();
  }

  onStatusChange(record: DailyAttendanceRecord, newStatus: AttendanceStatus): void {
    if (record.status === newStatus) return;

    this.isSaving.set(true);

    // Find the attendance record ID by querying for this specific date
    this.attendanceService.getAttendance({
      employeeId: this.data.employeeId,
      date: record.date
    }).subscribe({
      next: (res) => {
        const attendanceRecord = res.data.attendance[0];
        
        if (attendanceRecord) {
          // Update existing record
          this.attendanceService.updateAttendance(attendanceRecord.id, {
            status: newStatus
          }).subscribe({
            next: () => {
              this.snackBar.open('Attendance updated successfully', 'Close', { duration: 3000 });
              this.loadAttendance();
              this.isSaving.set(false);
            },
            error: (err) => {
              this.snackBar.open(
                err.error?.message || 'Failed to update attendance',
                'Close',
                { duration: 5000 }
              );
              this.isSaving.set(false);
            }
          });
        } else {
          // Create new attendance record
          this.attendanceService.createAttendance({
            employeeId: this.data.employeeId,
            date: record.date,
            status: newStatus
          }).subscribe({
            next: () => {
              this.snackBar.open('Attendance created successfully', 'Close', { duration: 3000 });
              this.loadAttendance();
              this.isSaving.set(false);
            },
            error: (err) => {
              this.snackBar.open(
                err.error?.message || 'Failed to create attendance',
                'Close',
                { duration: 5000 }
              );
              this.isSaving.set(false);
            }
          });
        }
      },
      error: (err) => {
        this.snackBar.open(
          err.error?.message || 'Failed to fetch attendance record',
          'Close',
          { duration: 5000 }
        );
        this.isSaving.set(false);
      }
    });
  }

  canEditRecord(record: DailyAttendanceRecord): boolean {
    // Cannot edit weekly_off, holiday, or approved leave
    return !['weekly_off', 'holiday'].includes(record.status) && 
           !record.remarks?.includes('Approved Leave');
  }

  getStatusBadgeClass(status: AttendanceStatus): string {
    const classes: Record<AttendanceStatus, string> = {
      present: 'status-present',
      absent: 'status-absent',
      half_day: 'status-half-day',
      on_leave: 'status-on-leave',
      paid_leave: 'status-paid-leave',
      unpaid_leave: 'status-unpaid-leave',
      holiday: 'status-holiday',
      weekly_off: 'status-weekly-off',
      missing: 'status-missing'
    };
    return classes[status] || 'status-default';
  }

  formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  }

  getDayOfWeek(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  }

  closeDialog(): void {
    this.dialogRef.close();
  }
}
