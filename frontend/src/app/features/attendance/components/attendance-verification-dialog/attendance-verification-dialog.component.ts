import { Component, Inject, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { SelectionModel } from '@angular/cdk/collections';
import { MatSnackBar } from '@angular/material/snack-bar';
import { forkJoin } from 'rxjs';

import { AttendanceService } from '../../services/attendance.service';
import { DailyAttendanceRecord, DailyDetailTotals } from '../../models/attendance.model';

export interface VerificationDialogData {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  month: number;
  year: number;
  attendanceStatus: 'Verified' | 'Attendance Needs Review' | 'Missing Attendance';
  missingDays: number;
  accountedWorkingDays: number;
  workingDays: number;
}

const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

@Component({
  selector: 'app-attendance-verification-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatChipsModule,
    MatCheckboxModule
  ],
  templateUrl: './attendance-verification-dialog.component.html',
  styleUrls: ['./attendance-verification-dialog.component.scss']
})
export class AttendanceVerificationDialogComponent implements OnInit {
  private attendanceService = inject(AttendanceService);
  private dialogRef = inject(MatDialogRef<AttendanceVerificationDialogComponent>);
  private snackBar = inject(MatSnackBar);
  readonly data: VerificationDialogData = inject(MAT_DIALOG_DATA);

  isLoading = signal(true);
  isResolving = signal(false);
  isVerifying = signal(false);
  records = signal<DailyAttendanceRecord[]>([]);
  totals = signal<DailyDetailTotals | null>(null);
  dataSource = new MatTableDataSource<DailyAttendanceRecord>([]);
  selection = new SelectionModel<DailyAttendanceRecord>(true, []);

  displayedColumns = ['select', 'date', 'day', 'status', 'check_in', 'check_out', 'work_hours', 'overtime_hours', 'remarks'];

  ngOnInit(): void {
    this.attendanceService.getEmployeeDailyDetail(
      this.data.employeeId,
      this.data.month,
      this.data.year
    ).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res.success) {
          this.records.set(res.data.records);
          this.totals.set(res.data.totals);
          this.dataSource.data = res.data.records;
        }
      },
      error: () => this.isLoading.set(false)
    });
  }

  get monthLabel(): string { return MONTH_NAMES[this.data.month]; }

  getDayName(dateStr: string): string {
    return DAY_NAMES[new Date(dateStr + 'T00:00:00').getDay()];
  }

  getStatusClass(status: string): string {
    const map: Record<string, string> = {
      present: 'status--present',
      absent: 'status--absent',
      half_day: 'status--half',
      on_leave: 'status--leave',
      weekly_off: 'status--off',
      holiday: 'status--holiday',
      missing: 'status--missing'
    };
    return map[status] ?? 'status--off';
  }

  getStatusLabel(status: string): string {
    const map: Record<string, string> = {
      present: 'Present',
      absent: 'Absent',
      half_day: 'Half Day',
      on_leave: 'On Leave',
      weekly_off: 'Weekly Off',
      holiday: 'Holiday',
      missing: 'Missing'
    };
    return map[status] ?? status;
  }

  getVerificationIcon(): string {
    switch (this.data.attendanceStatus) {
      case 'Verified':                return 'check_circle';
      case 'Attendance Needs Review': return 'warning';
      case 'Missing Attendance':      return 'cancel';
      default:                        return 'help';
    }
  }

  getVerificationClass(): string {
    switch (this.data.attendanceStatus) {
      case 'Verified':                return 'chip--verified';
      case 'Attendance Needs Review': return 'chip--review';
      case 'Missing Attendance':      return 'chip--incomplete';
      default:                        return '';
    }
  }

  getVerificationLabel(): string {
    return this.data.attendanceStatus;
  }

  formatHours(h: number | null): string {
    if (h === null || h === undefined) return '—';
    return `${h}h`;
  }

  isMissing(row: DailyAttendanceRecord): boolean {
    return row.status === 'missing';
  }

  isAllMissingSelected(): boolean {
    const missingRows = this.dataSource.data.filter(r => this.isMissing(r));
    if (missingRows.length === 0) return false;
    const numSelected = this.selection.selected.filter(r => this.isMissing(r)).length;
    return numSelected === missingRows.length;
  }

  masterToggle(): void {
    const missingRows = this.dataSource.data.filter(r => this.isMissing(r));
    if (this.isAllMissingSelected()) {
      this.selection.clear();
    } else {
      missingRows.forEach(row => this.selection.select(row));
    }
  }

  verifyMonth(): void {
    this.isVerifying.set(true);
    this.attendanceService.verifyMonth(this.data.employeeId, this.data.month, this.data.year).subscribe({
      next: () => {
        this.isVerifying.set(false);
        this.snackBar.open('Month marked as verified successfully.', 'OK', { duration: 3000, panelClass: ['snack-success'] });
        this.dialogRef.close({ action: 'resolved' });
      },
      error: () => {
        this.isVerifying.set(false);
        this.snackBar.open('Error verifying month.', 'Close', { duration: 3000 });
      }
    });
  }

  resolveMissing(): void {
    const selected = this.selection.selected.filter(r => this.isMissing(r));
    if (selected.length === 0) return;

    this.isResolving.set(true);

    const requests = selected.map(record => {
      return this.attendanceService.createAttendance({
        employeeId: this.data.employeeId,
        date: record.date,
        status: 'absent',
        remarks: 'Automatically marked absent from verification dialog.'
      });
    });

    forkJoin(requests).subscribe({
      next: () => {
        this.isResolving.set(false);
        this.snackBar.open(`${selected.length} missing days resolved successfully.`, 'OK', { duration: 3000, panelClass: ['snack-success'] });
        this.dialogRef.close({ action: 'resolved' });
      },
      error: () => {
        this.isResolving.set(false);
        this.snackBar.open('Failed to resolve some missing days.', 'OK', { duration: 3000, panelClass: ['snack-error'] });
      }
    });
  }

  close(): void { this.dialogRef.close(); }
}
