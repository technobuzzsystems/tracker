import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  effect,
  DestroyRef,
  ChangeDetectionStrategy,
  ViewChild,
  TemplateRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatIconModule } from '@angular/material/icon';
import { Sort } from '@angular/material/sort';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSelectModule } from '@angular/material/select';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  PageHeaderComponent,
  HeaderActionButton
} from '../../../../shared/components/page-header/page-header.component';
import {
  DataTableComponent,
  DataTableColumn,
  DataTableRowAction,
  DataTableActionEvent
} from '../../../../shared/components/data-table/data-table.component';
import {
  
  PageChangeEvent
} from '../../../../shared/components/pagination/pagination.component';
import {
  ConfirmationDialogComponent,
  ConfirmationDialogData
} from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';

import { AttendanceService } from '../../services/attendance.service';
import { AuthService } from '../../../../core/services/auth.service';
import { AttendanceStatusBadgeComponent } from '../../components/attendance-status-badge/attendance-status-badge.component';
import { AttendanceImportModalComponent } from '../../components/attendance-import-modal/attendance-import-modal.component';
import { BiometricImportModalComponent } from '../../components/biometric-import-modal/biometric-import-modal.component';
import { AttendanceFormDialogComponent, AttendanceFormDialogData } from '../../components/attendance-form-dialog/attendance-form-dialog.component';
import {
  AttendanceRecord,
  AttendanceQueryParams,
  AttendanceStatus
} from '../../models/attendance.model';
import {
  formatAttendanceDateDisplay,
  isExcelSerialDate
} from '../../components/attendance-import-modal/attendance-import-modal.component';

const DEFAULT_PAGE_SIZE = 1000; // POC: load all records in one page; restore to 10 to re-enable pagination

@Component({
  selector: 'app-attendance-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatSnackBarModule,
    MatIconModule,
    DataTableComponent,
    
    AttendanceStatusBadgeComponent,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatTooltipModule,
    MatSelectModule,
    FormsModule
  ],
  templateUrl: './attendance-list.component.html',
  styleUrls: ['./attendance-list.component.scss']
})
export class AttendanceListComponent implements OnInit {
  private attendanceService = inject(AttendanceService);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);
  private authService = inject(AuthService);
  private router = inject(Router);

  @ViewChild('statusTemplate', { static: true }) statusTemplate!: TemplateRef<any>;
  @ViewChild('dateTemplate', { static: true }) dateTemplate!: TemplateRef<any>;
  @ViewChild('locationTemplate', { static: true }) locationTemplate!: TemplateRef<any>;

  // ─── Signals ──────────────────────────────────────────────────────────────
  readonly attendanceRecords = signal<AttendanceRecord[]>([]);
  readonly totalRecords = signal<number>(0);
  readonly isLoading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  readonly isDeleting = signal<boolean>(false);
  readonly isEmployee = signal<boolean>(false);

  readonly pageIndex = signal<number>(0);
  readonly pageSize = signal<number>(DEFAULT_PAGE_SIZE);
  readonly sortState = signal<{ active: string; direction: 'asc' | 'desc' | '' }>({
    active: '',
    direction: ''
  });

  // Date Filter State
  readonly selectedDateString = signal<string | null>(null);
  readonly refreshTrigger = signal<number>(0);

  // Computed Real-Time Stats
  readonly attendanceStats = computed(() => {
    const records = this.attendanceRecords();
    const total = records.length;
    let present = 0;
    let absent = 0;
    let leave = 0;

    records.forEach(r => {
      if (r.status === 'present' || r.status === 'half_day') present++;
      else if (r.status === 'absent') absent++;
      else if (r.status === 'on_leave' || r.status === 'paid_leave' || r.status === 'unpaid_leave') leave++;
    });

    return {
      total,
      present,
      absent,
      leave,
      presentPercent: total ? ((present / total) * 100).toFixed(2) : '0',
      absentPercent: total ? ((absent / total) * 100).toFixed(2) : '0',
      leavePercent: total ? ((leave / total) * 100).toFixed(2) : '0'
    };
  });

  // Month/Year Filter State
  readonly selectedMonth = signal<number | null>(null);
  readonly selectedYear  = signal<number | null>(null);

  // Employee Code Filter State
  readonly searchEmployeeCode = signal<string>('');
  readonly appliedEmployeeCode = signal<string>('');

  // Selection
  readonly selectedRecordIds = signal<string[]>([]);
  readonly hasSelection = computed(() => this.selectedRecordIds().length > 0);

  // Constants
  readonly MONTHS = [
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

  // Populate dynamically for recent years
  readonly YEARS = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  // --- Bulk Approve Action ---
  onSelectionChange(event: any) {
    this.selectedRecordIds.set(event.selectedIds);
  }

  bulkApprove() {
    const ids = this.selectedRecordIds();
    if (ids.length === 0) return;

    this.isLoading.set(true);
    this.attendanceService.bulkApprove(ids).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res: any) => {
        this.snackBar.open(res.message, 'Close', { duration: 3000 });
        this.refreshTrigger.update(v => v + 1);
        this.selectedRecordIds.set([]); // clear selection
      },
      error: (err: any) => {
        this.snackBar.open(err.error?.message || 'Failed to approve records', 'Close', { duration: 3000 });
        this.isLoading.set(false);
      }
    });
  }

  // Computed Date object for the MatDatepicker
  readonly selectedDateObj = computed(() => {
    const ds = this.selectedDateString();
    if (!ds) return null;
    const [y, m, d] = ds.split('-').map(Number);
    return new Date(y, m - 1, d);
  });

  // ─── Page header action buttons ──────────────────────────────────────────
  actionButtons: HeaderActionButton[] = [];

  // ─── Table columns ───────────────────────────────────────────────────────
  columns: DataTableColumn<AttendanceRecord>[] = [];

  tableActions: DataTableRowAction<AttendanceRecord>[] = [];

  // ─── Computed query params ────────────────────────────────────────────────
  readonly queryParams = computed<AttendanceQueryParams>(() => {
    this.refreshTrigger(); // Dependency to force reload
    const date  = this.selectedDateString();
    const month = this.selectedMonth();
    const year  = this.selectedYear();
    return {
      page: this.pageIndex() + 1,
      limit: this.pageSize(),
      // date takes priority; month+year only sent when both selected and no date
      date:  date  || undefined,
      month: (!date && month) ? month : undefined,
      year:  (!date && month && year) ? year : undefined,
      employeeCode: this.appliedEmployeeCode() || undefined,
      sortBy: this.sortState().active || undefined,
      sortOrder: (this.sortState().direction as 'asc' | 'desc') || undefined
    };
  });

  constructor() {
    // Reload whenever query params change (page, page size, sort)
    effect(() => {
      this.loadAttendance(this.queryParams());
    });
  }

  ngOnInit(): void {
    const isEmployee = this.authService.getCurrentUser()()?.role?.toLowerCase() === 'employee';
    this.isEmployee.set(isEmployee);

    if (!isEmployee) {
      this.actionButtons = [
        { id: 'mark', label: 'Mark Attendance', icon: 'event_available', color: 'primary', variant: 'flat' },
        { id: 'upload-biometric', label: 'Upload Biometric', icon: 'fingerprint', color: 'accent', variant: 'flat' }
      ];
      this.tableActions = [
        { id: 'view-location', icon: 'location_on', label: 'View Location & Face', color: 'accent' },
        { id: 'edit', icon: 'edit', label: 'Edit', color: 'primary' },
        { id: 'delete', icon: 'delete', label: 'Delete', color: 'warn' }
      ];
    } else {
      this.tableActions = [
        { id: 'view-location', icon: 'location_on', label: 'View Location & Face', color: 'accent' }
      ];
    }

    this.setToday(); // Default to 'Today' on page load
    
    this.columns = [
      {
        key: 'employee_code',
        label: 'Emp Code',
        sortable: true
      },
      {
        key: 'first_name',
        label: 'Employee',
        sortable: true,
        valueGetter: (row: AttendanceRecord) => `${row.first_name} ${row.last_name}`
      },
      {
        key: 'date',
        label: 'Date',
        sortable: true,
        type: 'custom',
        template: this.dateTemplate
      },
      {
        key: 'status',
        label: 'Status',
        sortable: true,
        type: 'custom',
        template: this.statusTemplate
      },
      {
        key: 'check_in',
        label: 'Check In',
        sortable: false,
        valueGetter: (row: AttendanceRecord) => this.formatTime12Hour(row.check_in)
      },
      {
        key: 'check_out',
        label: 'Check Out',
        sortable: false,
        valueGetter: (row: AttendanceRecord) => this.formatTime12Hour(row.check_out)
      },
      {
        key: 'work_hours',
        label: 'Work Hours',
        sortable: false,
        valueGetter: (row: AttendanceRecord) =>
          row.work_hours != null ? `${row.work_hours}h` : '—'
      },
      {
        key: 'overtime_hours',
        label: 'Overtime',
        sortable: false,
        valueGetter: (row: AttendanceRecord) =>
          row.overtime_hours && row.overtime_hours > 0 ? `${row.overtime_hours}h` : '—'
      },
      {
        key: 'remarks',
        label: 'GPS Location & Face',
        sortable: false,
        type: 'custom',
        template: this.locationTemplate
      }
    ];
  }

  // ─── Data loading ─────────────────────────────────────────────────────────

  private loadAttendance(params: AttendanceQueryParams): void {
    this.isLoading.set(true);
    this.error.set(null);

    const isEmployee = this.authService.getCurrentUser()()?.role?.toLowerCase() === 'employee';
    const request$ = isEmployee 
      ? this.attendanceService.getMyAttendance(params)
      : this.attendanceService.getAttendance(params);

    request$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.attendanceRecords.set(res.data.attendance ?? []);
            this.totalRecords.set(res.data.pagination?.total ?? 0);
          } else {
            this.error.set(res.message || 'Failed to load attendance records.');
          }
          this.isLoading.set(false);
        },
        error: (err) => {
          this.error.set(
            err?.error?.message || err?.message || 'An error occurred while fetching attendance records.'
          );
          this.isLoading.set(false);
        }
      });
  }

  // ─── Header actions ───────────────────────────────────────────────────────

  onHeaderAction(actionId: string): void {
    if (actionId === 'face-kiosk') {
      this.router.navigate(['/attendance/face-kiosk']);
    } else if (actionId === 'upload') {
      this.openImportModal();
    } else if (actionId === 'upload-biometric') {
      this.openBiometricImportModal();
    } else if (actionId === 'mark') {
      this.openCreateDialog();
    }
  }

  onRefresh(): void {
    this.refreshTrigger.update(v => v + 1);
  }

  // ─── Create attendance ────────────────────────────────────────────────────

  private openCreateDialog(): void {
    const data: AttendanceFormDialogData = {};
    const dialogRef = this.dialog.open(AttendanceFormDialogComponent, {
      width: '600px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      disableClose: false,
      autoFocus: false,
      data
    });

    dialogRef.afterClosed().subscribe((result: { action: string; changed: boolean } | null) => {
      if (result?.changed) {
        this.refreshTrigger.update(v => v + 1);
      }
    });
  }

  // ─── Edit attendance ──────────────────────────────────────────────────────

  private openEditDialog(record: AttendanceRecord): void {
    const data: AttendanceFormDialogData = { attendance: record };
    const dialogRef = this.dialog.open(AttendanceFormDialogComponent, {
      width: '600px',
      maxWidth: '96vw',
      maxHeight: '92vh',
      disableClose: false,
      autoFocus: false,
      data
    });

    dialogRef.afterClosed().subscribe((result: { action: string; changed: boolean } | null) => {
      if (result?.changed) {
        this.refreshTrigger.update(v => v + 1);
      }
    });
  }

  // ─── Delete attendance ────────────────────────────────────────────────────

  private openDeleteDialog(record: AttendanceRecord): void {
    const employeeName = `${record.first_name} ${record.last_name}`;
    const attendanceDate = this.formatDate(record.date);

    const confirmData: ConfirmationDialogData = {
      title: 'Delete Attendance Record',
      message: `Delete attendance record for ${employeeName} on ${attendanceDate}?`,
      details: 'This action cannot be undone.',
      icon: 'delete_forever',
      type: 'danger',
      confirmButtonLabel: 'Yes, Delete',
      confirmButtonColor: 'warn',
      dialogSize: 'medium'
    };

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: confirmData,
      width: '440px',
      maxWidth: '96vw',
      autoFocus: false
    });

    dialogRef.afterClosed().subscribe((confirmed: boolean) => {
      if (!confirmed) return;

      this.isDeleting.set(true);

      this.attendanceService.deleteAttendance(record.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.isDeleting.set(false);
            this.snackBar.open(
              `Attendance record for ${employeeName} deleted successfully.`,
              'OK',
              { duration: 3500, horizontalPosition: 'end', verticalPosition: 'top', panelClass: ['snack-success'] }
            );
            this.reloadAfterDelete();
          },
          error: (err) => {
            this.isDeleting.set(false);
            const msg = err?.error?.message || err?.message || 'Failed to delete attendance record.';
            this.snackBar.open(msg, 'OK', {
              duration: 5000,
              horizontalPosition: 'end',
              verticalPosition: 'top',
              panelClass: ['snack-error']
            });
          }
        });
    });
  }

  /**
   * After a delete, if we're on a page > 1 and we just deleted the LAST record
   * on the current page, navigate to the previous page. Otherwise reload in place.
   */
  private reloadAfterDelete(): void {
    const currentPage = this.pageIndex();
    const currentRecords = this.attendanceRecords().length;

    // If this was the last record on a page that is not page 0
    if (currentRecords <= 1 && currentPage > 0) {
      this.pageIndex.set(currentPage - 1);
      // Effect will re-trigger loadAttendance automatically
    } else {
      this.loadAttendance(this.queryParams());
    }
  }

  // ─── Import modal ─────────────────────────────────────────────────────────

  private openImportModal(): void {
    const dialogRef = this.dialog.open(AttendanceImportModalComponent, {
      width: '860px',
      maxWidth: '98vw',
      maxHeight: '92vh',
      disableClose: false,
      autoFocus: false,
      panelClass: 'att-import-dialog'
    });

    dialogRef.afterClosed().subscribe((didImport: boolean) => {
      if (didImport) {
        this.clearDate(); 
        this.refreshTrigger.update(v => v + 1); // Force effect to run even if clearDate didn't change anything
        this.snackBar.open('Attendance records refreshed.', 'OK', {
          duration: 3000,
          horizontalPosition: 'end',
          verticalPosition: 'top',
          panelClass: ['snack-success']
        });
      }
    });
  }

  // ─── Biometric Import Modal ───────────────────────────────────────────────

  private openBiometricImportModal(): void {
    const dialogRef = this.dialog.open(BiometricImportModalComponent, {
      width: '960px', // slightly wider for biometric
      maxWidth: '98vw',
      maxHeight: '92vh',
      disableClose: false,
      autoFocus: false,
      panelClass: 'att-import-dialog'
    });

    dialogRef.afterClosed().subscribe((result: any) => {
      if (result === true || result?.didImport) {
        if (result?.importedDate) {
          this.selectedDateString.set(result.importedDate);
        } else {
          this.clearDate(); 
        }
        this.refreshTrigger.update(v => v + 1);
        this.snackBar.open('Biometric attendance records processed successfully.', 'OK', {
          duration: 3000,
          horizontalPosition: 'end',
          verticalPosition: 'top',
          panelClass: ['snack-success']
        });
      }
    });
  }

  // ─── Table events ─────────────────────────────────────────────────────────

  onSortChange(sort: Sort): void {
    this.sortState.set({ active: sort.active, direction: sort.direction });
  }

  // ─── Date Filter events ───────────────────────────────────────────────────

  onDateChange(event: any): void {
    const date: Date = event.value;
    if (date) {
      // Clear month/year when a specific date is selected
      this.selectedMonth.set(null);
      this.selectedYear.set(null);
      this.selectedDateString.set(this.getLocalDateString(date));
    } else {
      this.selectedDateString.set(null);
    }
    this.pageIndex.set(0);
  }

  setToday(): void {
    this.selectedMonth.set(null);
    this.selectedYear.set(null);
    this.selectedDateString.set(this.getLocalDateString(new Date()));
    this.pageIndex.set(0);
  }

  clearDate(): void {
    this.selectedDateString.set(null);
    this.pageIndex.set(0);
  }

  // ─── Month/Year Filter events ─────────────────────────────────────────────

  onMonthChange(month: number): void {
    // Clear date filter when month is selected
    this.selectedDateString.set(null);
    this.selectedMonth.set(month);
    // Auto-default year to current year so backend always receives both month+year
    if (!this.selectedYear()) {
      this.selectedYear.set(new Date().getFullYear());
    }
    this.pageIndex.set(0);
  }

  onYearChange(year: number): void {
    // Clear date filter when year is selected
    this.selectedDateString.set(null);
    this.selectedYear.set(year);
    // Auto-default month to current month so backend always receives both month+year
    if (!this.selectedMonth()) {
      this.selectedMonth.set(new Date().getMonth() + 1);
    }
    this.pageIndex.set(0);
  }

  clearMonthYear(): void {
    this.selectedMonth.set(null);
    this.selectedYear.set(null);
    this.pageIndex.set(0);
  }

  // ─── Employee Code Filter events ──────────────────────────────────────────

  onSearchEmployeeCode(): void {
    this.appliedEmployeeCode.set(this.searchEmployeeCode().trim());
    this.pageIndex.set(0);
  }

  clearEmployeeCode(): void {
    this.searchEmployeeCode.set('');
    this.appliedEmployeeCode.set('');
    this.pageIndex.set(0);
  }

  resetAllFilters(): void {
    this.selectedDateString.set(null);
    this.selectedMonth.set(null);
    this.selectedYear.set(null);
    this.searchEmployeeCode.set('');
    this.appliedEmployeeCode.set('');
    this.pageIndex.set(0);
  }

  private getLocalDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  onPageChange(event: PageChangeEvent): void {
    this.pageIndex.set(event.pageIndex);
  }

  onPageSizeChange(event: PageChangeEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(0);
  }

  readonly selectedLocationRecord = signal<any | null>(null);

  closeLocationModal(): void {
    this.selectedLocationRecord.set(null);
  }

  onTableAction(event: DataTableActionEvent<AttendanceRecord>): void {
    if (event.actionId === 'view-location') {
      this.selectedLocationRecord.set(event.row);
    } else if (event.actionId === 'edit') {
      this.openEditDialog(event.row);
    } else if (event.actionId === 'delete') {
      this.openDeleteDialog(event.row);
    }
  }

  // ─── Date display helper ──────────────────────────────────────────────────
  /**
   * Backend now returns canonical YYYY-MM-DD strings after the backend fix.
   * The workaround helpers (isExcelSerialDate, formatAttendanceDateDisplay)
   * are preserved here for defensive display in case of any unexpected values.
   * They are still needed by the import modal and will not be removed
   * until Excel Import regression is confirmed clear.
   */
  formatDate(value: string | number | undefined | null): string {
    if (isExcelSerialDate(value)) return `⚠ ${value} (serial)`;
    return formatAttendanceDateDisplay(value) ?? '—';
  }

  formatTime12Hour(timeStr: string | null | undefined): string {
    if (!timeStr || typeof timeStr !== 'string') return '—';
    const parts = timeStr.trim().split(':');
    if (parts.length < 2) return timeStr;
    const h24 = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(h24) || isNaN(m)) return timeStr;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  }
}
