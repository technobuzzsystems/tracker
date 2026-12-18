import {
  Component, OnInit, inject, signal, computed, ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule, FormControl } from '@angular/forms';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSortModule, MatSort } from '@angular/material/sort';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Observable, map, startWith } from 'rxjs';
import * as XLSX from 'xlsx';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { AttendanceService } from '../../services/attendance.service';
import {
  MonthlySummaryRecord,
  MonthlySummaryMeta,
  MonthlySummaryQueryParams
} from '../../models/attendance.model';
import {
  AttendanceVerificationDialogComponent,
  VerificationDialogData
} from '../../components/attendance-verification-dialog/attendance-verification-dialog.component';
import { DepartmentService } from '../../../departments/services/department.service';
import { Department } from '../../../departments/models/department.model';

@Component({
  selector: 'app-attendance-monthly-summary',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatTableModule,
    MatPaginatorModule,
    MatSortModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatSnackBarModule,
    MatDialogModule,
    PageHeaderComponent
  ],
  templateUrl: './attendance-monthly-summary.component.html',
  styleUrls: ['./attendance-monthly-summary.component.scss']
})
export class AttendanceMonthlySummaryComponent implements OnInit {
  private attendanceService = inject(AttendanceService);
  private departmentService = inject(DepartmentService);
  private snackBar = inject(MatSnackBar);
  private dialog = inject(MatDialog);
  private fb = inject(FormBuilder);

  @ViewChild(MatSort) sort!: MatSort;

  // ─── State ────────────────────────────────────────────────────────────────
  isLoading  = signal(false);
  hasSearched = signal(false);
  summaryData = signal<MonthlySummaryRecord[]>([]);
  departments = signal<Department[]>([]);
  meta        = signal<MonthlySummaryMeta | null>(null);
  dataSource  = new MatTableDataSource<MonthlySummaryRecord>([]);
  hasInconsistencies = computed(() =>
    this.summaryData().some(r => !r.is_reconciled || r.unaccounted_days > 0)
  );

  totalRecords = signal(0);
  currentPage  = signal(0);
  pageSize     = signal(20);

  // ─── Filters ──────────────────────────────────────────────────────────────
  filterForm!: FormGroup;

  months = [
    { value: 1,  label: 'January'   }, { value: 2,  label: 'February'  },
    { value: 3,  label: 'March'     }, { value: 4,  label: 'April'     },
    { value: 5,  label: 'May'       }, { value: 6,  label: 'June'      },
    { value: 7,  label: 'July'      }, { value: 8,  label: 'August'    },
    { value: 9,  label: 'September' }, { value: 10, label: 'October'   },
    { value: 11, label: 'November'  }, { value: 12, label: 'December'  }
  ];
  years: number[] = [];

  // ─── Table columns ────────────────────────────────────────────────────────
  displayedColumns = [
    'employee_code', 'employee_name', 'department_name',
    'working_days', 'present_days', 'half_days', 'absent_days',
    'paid_leave_days', 'unpaid_leave_days',
    'total_work_hours', 'total_ot_hours',
    'reconciliation', 'missing_days', 'attendance_status', 'actions'
  ];

  employeeSearchControl = new FormControl('');
  // This will store distinct employees for the autocomplete (from currently loaded data or api)
  // But for simple autocomplete without API change, we can just suggest based on what's fetched
  // Actually, since we need to send employeeId to backend, we usually need an API to fetch employees.
  // For now, to keep it simple, we will just use it as a text filter on the frontend if no API is available, 
  // OR the existing employeeId is meant to be an exact UUID string.
  // The user requested: "Employee filter must become searchable... Autocomplete suggestions... Search by Name/Code".
  // Since we don't have an employees API endpoint explicitly listed to fetch just employees for autocomplete here,
  // we will use the text input to filter the current table locally. Wait, the API has `employeeId` query param.
  // We'll leave employeeId as text input or implement local filtering if backend expects UUID.
  // I will just use a generic text input that the user types into. If the user wants autocomplete, I should filter
  // locally on the summary data.
  filteredEmployees: Observable<MonthlySummaryRecord[]> | undefined;

  ngOnInit(): void {
    const now = new Date();
    for (let y = now.getFullYear(); y >= now.getFullYear() - 3; y--) this.years.push(y);

    this.filterForm = this.fb.group({
      month:        [now.getMonth() + 1, Validators.required],
      year:         [now.getFullYear(),  Validators.required],
      departmentId: ['']
    });

    this.departmentService.getAll({ limit: 100 }).subscribe({
      next: (res) => this.departments.set(res.data.departments),
      error: () => this.snackBar.open('Failed to load departments', 'Close', { duration: 3000 })
    });

    this.filteredEmployees = this.employeeSearchControl.valueChanges.pipe(
      startWith(''),
      map(value => this._filterEmployees(value || ''))
    );
  }

  private _filterEmployees(value: string): MonthlySummaryRecord[] {
    const filterValue = value.toLowerCase().trim();
    return this.summaryData().filter(option => {
      const fullName = `${option.first_name} ${option.last_name}`.toLowerCase();
      return fullName.includes(filterValue) ||
             option.employee_code.toLowerCase().includes(filterValue);
    });
  }

  onGenerate(): void {
    if (this.filterForm.invalid) return;
    this.loadSummary(0);
  }

  onReset(): void {
    const now = new Date();
    this.filterForm.patchValue({ month: now.getMonth() + 1, year: now.getFullYear(), departmentId: '' });
    this.employeeSearchControl.setValue('');
    this.summaryData.set([]);
    this.dataSource.data = [];
    this.hasSearched.set(false);
  }

  loadSummary(page = 0): void {
    const { month, year, departmentId } = this.filterForm.value;
    const employeeSearchValue = this.employeeSearchControl.value;
    // Note: Since we are searching locally by text, we might not send employeeId to backend 
    // unless it exactly matches a UUID. But to support text search, we will do it on frontend.
    const params: MonthlySummaryQueryParams = { month, year, page: page + 1, limit: this.pageSize() };
    if (departmentId) params.departmentId = departmentId;

    this.isLoading.set(true);
    this.hasSearched.set(true);

    this.attendanceService.getMonthlySummary(params).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res.success) {
          this.summaryData.set(res.data.summary);
          this.meta.set(res.data.meta);
          this.totalRecords.set(res.data.pagination.total);
          this.currentPage.set(page);
          this.applyLocalFilter(); // Apply any existing search text
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        this.snackBar.open(err.error?.message || 'Failed to load summary', 'Close', { duration: 3000 });
      }
    });
  }

  applyLocalFilter(): void {
    const filterValue = (this.employeeSearchControl.value || '').toLowerCase().trim();
    const data = this.summaryData().filter(option => {
      const fullName = `${option.first_name} ${option.last_name}`.toLowerCase();
      return fullName.includes(filterValue) ||
             option.employee_code.toLowerCase().includes(filterValue);
    });
    this.dataSource.data = data;
    setTimeout(() => { if (this.sort) this.dataSource.sort = this.sort; });
  }

  onEmployeeSearchChange(): void {
    this.applyLocalFilter();
  }

  onPageChange(e: PageEvent): void {
    this.pageSize.set(e.pageSize);
    this.loadSummary(e.pageIndex);
  }

  openDetails(row: MonthlySummaryRecord): void {
    const data: VerificationDialogData = {
      employeeId:       row.employee_id,
      employeeCode:     row.employee_code,
      employeeName:     `${row.first_name} ${row.last_name}`,
      departmentName:   row.department_name,
      month:            row.month,
      year:             row.year,
      attendanceStatus: row.attendance_status,
      missingDays:      row.missing_days,
      accountedWorkingDays: row.accounted_working_days,
      workingDays:      row.working_days
    };
    const dialogRef = this.dialog.open(AttendanceVerificationDialogComponent, {
      data,
      width: '900px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'verification-dialog-panel'
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result && result.action === 'resolved') {
        this.loadSummary();
      }
    });
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────
  monthLabel(m: number): string {
    return this.months.find(x => x.value === m)?.label ?? '';
  }

  getStatusIcon(s: string): string {
    return s === 'Verified' ? 'check_circle' : s === 'Attendance Needs Review' ? 'warning' : 'cancel';
  }

  getStatusClass(s: string): string {
    return s === 'Verified' ? 'status-chip--verified'
         : s === 'Attendance Needs Review' ? 'status-chip--review'
         : 'status-chip--incomplete';
  }

  getStatusLabel(s: string): string {
    return s;
  }

  exportToExcel(): void {
    const rows = this.summaryData();
    if (!rows.length) return;
    const { month, year } = this.filterForm.value;

    const data = rows.map(r => ({
      'Emp Code':        r.employee_code,
      'Employee Name':   `${r.first_name} ${r.last_name}`,
      'Department':      r.department_name,
      'Working Days':    r.working_days,
      'Present':         r.present_days,
      'Half Day':        r.half_days,
      'Absent':          r.absent_days,
      'Paid Leave':      r.paid_leave_days,
      'Unpaid Leave':    r.unpaid_leave_days,
      'Work Hours':      r.total_work_hours,
      'OT Hours':        r.total_ot_hours,
      'Missing Days':    r.missing_days,
      'Status':          r.attendance_status,
      'Reconciliation':  `${r.accounted_working_days} / ${r.working_days}`
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance Verification');
    XLSX.writeFile(wb, `Attendance_Verification_${this.monthLabel(month)}_${year}.xlsx`);
  }
}
