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
  TemplateRef,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Sort } from '@angular/material/sort';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatButtonModule } from '@angular/material/button';
import { forkJoin } from 'rxjs';

import { PageHeaderComponent, HeaderActionButton } from '../../../../shared/components/page-header/page-header.component';
import { LeaveFiltersComponent } from '../../components/leave-filters/leave-filters.component';
import { DataTableComponent, DataTableColumn, DataTableRowAction, DataTableActionEvent } from '../../../../shared/components/data-table/data-table.component';
import { PaginationComponent, PageChangeEvent } from '../../../../shared/components/pagination/pagination.component';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { LeaveStatusBadgeComponent } from '../../components/leave-status-badge/leave-status-badge.component';
import { ApplyLeaveDialogComponent } from '../../components/apply-leave-dialog/apply-leave-dialog.component';
import { ViewLeaveDialogComponent } from '../../components/view-leave-dialog/view-leave-dialog.component';

import { LeaveService } from '../../services/leave.service';
import { AuthService } from '../../../../core/services/auth.service';
import {
  LeaveRequest,
  LeaveFilters,
  LeaveQueryParams,
  LeaveSortState,
  LeaveTypeOption,
  EmployeeOption,
  LeaveStatistics
} from '../../models/leave.model';
import { LEAVE_CONSTANTS } from '../../leave.constants';

@Component({
  selector: 'app-leave-list',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    MatButtonModule,
    MatSnackBarModule,
    PageHeaderComponent,
    LeaveFiltersComponent,
    DataTableComponent,
    PaginationComponent,
    LeaveStatusBadgeComponent
  ],
  templateUrl: './leave-list.component.html',
  styleUrls: ['./leave-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LeaveListComponent implements OnInit {
  private leaveService = inject(LeaveService);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);
  private authService = inject(AuthService);

  @ViewChild('statusTemplate', { static: true }) statusTemplate!: TemplateRef<any>;

  // ── Data State ─────────────────────────────────────────────────────────────
  leaveRequests = signal<LeaveRequest[]>([]);
  totalRecords = signal<number>(0);
  isLoading = signal<boolean>(false);
  error = signal<string | null>(null);

  // ── Dropdown Data ──────────────────────────────────────────────────────────
  employees = signal<EmployeeOption[]>([]);
  leaveTypes = signal<LeaveTypeOption[]>([]);

  // ── Statistics (from GET /api/v1/leaves/summary) ───────────────────────────
  statistics = signal<LeaveStatistics | null>(null);
  statisticsLoading = signal<boolean>(false);

  // ── Balances (from GET /api/v1/leaves/balances) ───────────────────────────
  balances = signal<any[]>([]);
  balancesLoading = signal<boolean>(false);
  isEmployee = signal<boolean>(false);

  // ── UI State ───────────────────────────────────────────────────────────────
  filters = signal<LeaveFilters>({
    search: '',
    employeeId: '',
    status: ''
  });
  sortState = signal<LeaveSortState>({ active: '', direction: '' });
  pageIndex = signal<number>(0);
  pageSize = signal<number>(LEAVE_CONSTANTS.DEFAULT_PAGE_SIZE);

  readonly actionButtons: HeaderActionButton[] = [
    { id: 'apply', label: 'Apply Leave', icon: 'add', color: 'primary', variant: 'flat' }
  ];

  // Columns — populated in ngOnInit after ViewChild statusTemplate is resolved
  columns: DataTableColumn<LeaveRequest>[] = [];

  /**
   * Table row actions.
   * NOTE: Delete is hidden because the backend has no DELETE /leaves/:id endpoint.
   * Approve/Reject are conditionally visible for pending leaves only.
   * Edit is visible for pending leaves only.
   */
  readonly tableActions: DataTableRowAction<LeaveRequest>[] = [
    {
      id: 'view',
      icon: 'visibility',
      label: 'View',
      color: 'primary'
    },
    {
      id: 'edit',
      icon: 'edit',
      label: 'Edit',
      // Only show Edit for pending leaves (backend only allows updating pending)
      visible: (row: LeaveRequest) => row.status === 'pending'
    },
    {
      id: 'approve',
      icon: 'check_circle',
      label: 'Approve',
      color: 'primary',
      // Only show Approve for pending or cancellation_requested leaves for admins
      visible: (row: LeaveRequest) => (row.status === 'pending') && ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'].includes(this.authService.getCurrentUser()()?.role || '')
    },
    {
      id: 'reject',
      icon: 'cancel',
      label: 'Reject',
      color: 'warn',
      // Only show Reject for pending or cancellation_requested leaves for admins
      visible: (row: LeaveRequest) => (row.status === 'pending') && ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'].includes(this.authService.getCurrentUser()()?.role || '')
    },
    {
      id: 'cancel',
      icon: 'cancel_schedule_send',
      label: 'Cancel Leave',
      color: 'warn',
      visible: (row: LeaveRequest) => {
        const currentUser = this.authService.getCurrentUser()();
        const isOwnLeave = (currentUser?.employee_id === row.employee_id) || (currentUser?.id === row.employee_id);
        return this.canCancel(row) && isOwnLeave;
      }
    }
    // Delete action intentionally omitted — endpoint does not exist on backend
  ];

  // ── Computed Query Params ──────────────────────────────────────────────────
  queryParams = computed<LeaveQueryParams>(() => ({
    status: this.filters().status || undefined,
    employeeId: this.filters().employeeId || undefined,
    page: this.pageIndex() + 1,
    limit: this.pageSize()
  }));

  constructor() {
    // Re-fetch leave list whenever query params change
    effect(() => {
      this.loadLeaveRequests(this.queryParams());
    });
  }

  ngOnInit(): void {
    this.initializeTableColumns();
    this.loadInitialData();
  }

  // ── Private: Column Definitions ────────────────────────────────────────────

  private initializeTableColumns(): void {
    this.columns = [
      {
        key: 'employee_code',
        label: 'Emp ID',
        sortable: false,
        valueGetter: (row: LeaveRequest) => row.employee_code || '—'
      },
      {
        key: 'employee_name',
        label: 'Employee',
        sortable: false,
        valueGetter: (row: LeaveRequest) => row.employee_name || '—'
      },
      {
        key: 'leave_name',
        label: 'Leave Type',
        sortable: false,
        valueGetter: (row: LeaveRequest) => row.leave_name || '—'
      },
      {
        key: 'from_date',
        label: 'From Date',
        type: 'date',
        sortable: false
      },
      {
        key: 'to_date',
        label: 'To Date',
        type: 'date',
        sortable: false
      },
      {
        key: 'total_days',
        label: 'Days',
        sortable: false,
        valueGetter: (row: LeaveRequest) => this.formatDays(row.total_days)
      },
      {
        key: 'reason',
        label: 'Reason',
        sortable: false,
        valueGetter: (row: LeaveRequest) => {
          const r = row.reason || '';
          return r.length > 50 ? r.substring(0, 50) + '…' : r;
        }
      },
      {
        key: 'status',
        label: 'Status',
        sortable: false,
        // Custom template renders the LeaveStatusBadgeComponent
        template: this.statusTemplate
      },
      {
        key: 'created_at',
        label: 'Applied Date',
        type: 'date',
        sortable: false
      }
    ];
  }

  // ── Private: Data Loading ──────────────────────────────────────────────────

  /**
   * Load dropdown data (employees, leave types) and summary statistics.
   * Uses verified endpoints:
   *   GET /api/v1/leaves/summary
   *   GET /api/v1/leave-types
   *   GET /api/v1/employees?limit=1000
   */
  private loadInitialData(): void {
    this.statisticsLoading.set(true);
    this.balancesLoading.set(true);

    const currentUser = this.authService.getCurrentUser()();
    const role = currentUser?.role?.toLowerCase() || '';
    const isEmp = role === 'employee' || role === 'Employee';
    this.isEmployee.set(isEmp);

    const obs: any = {
      types: this.leaveService.getLeaveTypes(),
      employees: this.leaveService.getEmployees()
    };

    if (isEmp) {
      obs.balances = this.leaveService.getBalances();
    } else {
      obs.summary = this.leaveService.getSummary();
    }

    forkJoin(obs)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res: any) => {
          if (res.summary) {
            this.statistics.set(res.summary.data);
          }
          if (res.balances) {
            const b = res.balances.data;
            if (b && !Array.isArray(b)) {
              this.balances.set([
                { leave_type_name: 'Paid Leave', remaining_balance: b.paid_leave_balance ?? 0 },
                { leave_type_name: 'Comp-Off', remaining_balance: b.comp_off_balance ?? 0 }
              ]);
            } else {
              this.balances.set(b || []);
            }
          }

          this.leaveTypes.set(Array.isArray(res.types.data) ? res.types.data : []);

          const empArray = res.employees?.data?.employees;
          this.employees.set(Array.isArray(empArray) ? empArray : []);

          this.statisticsLoading.set(false);
          this.balancesLoading.set(false);
          this.cdr.markForCheck();
        },
        error: (err) => {
          console.error('[LeaveList] Failed to load initial data:', err?.message || err);
          this.statisticsLoading.set(false);
          this.balancesLoading.set(false);
          this.cdr.markForCheck();
        }
      });
  }

  /**
   * Fetch paginated leave requests.
   * Uses verified endpoint: GET /api/v1/leaves
   * Supports query params: page, limit, status, employeeId
   */
  private loadLeaveRequests(params: LeaveQueryParams): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.leaveService
      .getAll(params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.leaveRequests.set(res.data?.leaves ?? []);
          this.totalRecords.set(res.data?.pagination?.total ?? 0);
          this.isLoading.set(false);
          this.cdr.markForCheck();
        },
        error: (err) => {
          const msg = this.extractErrorMessage(err);
          this.error.set(msg);
          this.leaveRequests.set([]);
          this.isLoading.set(false);
          this.cdr.markForCheck();
        }
      });
  }

  // ── Template Helpers ───────────────────────────────────────────────────────

  private formatDays(days: number): string {
    return days.toString();
  }

  getStatisticValue(key: keyof { total: number; pending: number; approved: number; rejected: number }): number {
    return (this.statistics() as any)?.[key] ?? 0;
  }

  hasLeaveRequests(): boolean {
    return this.leaveRequests().length > 0;
  }

  private extractErrorMessage(err: any): string {
    if (err?.error?.message) return err.error.message;
    if (err?.message) return err.message;
    return 'An unexpected error occurred. Please try again.';
  }

  // ── Event Handlers ─────────────────────────────────────────────────────────

  onHeaderAction(actionId: string): void {
    if (actionId === 'apply') {
      this.openApplyLeaveDialog();
    }
  }

  onFiltersChange(newFilters: LeaveFilters): void {
    this.filters.set(newFilters);
    this.pageIndex.set(0);
  }

  onSortChange(sort: Sort): void {
    this.sortState.set({ active: sort.active, direction: sort.direction });
  }

  onPageChange(event: PageChangeEvent): void {
    this.pageIndex.set(event.pageIndex);
  }

  onPageSizeChange(event: PageChangeEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(0);
  }

  onRefresh(): void {
    this.loadLeaveRequests(this.queryParams());
    this.loadInitialData();
  }

  onTableAction(event: DataTableActionEvent<LeaveRequest>): void {
    const leave = event.row;
    switch (event.actionId) {
      case 'view':
        this.openViewLeaveDialog(leave);
        break;
      case 'edit':
        this.openEditLeaveDialog(leave);
        break;
      case 'approve':
        this.confirmApprove(leave);
        break;
      case 'reject':
        this.confirmReject(leave);
        break;
      case 'cancel':
        this.onCancel(leave);
        break;
    }
  }

  onApplyLeaveFromEmpty(): void {
    this.openApplyLeaveDialog();
  }

  // ── Action Handlers ────────────────────────────────────────────────────────

  canCancel(leave: LeaveRequest): boolean {
    if (leave.is_emergency) return false;
    if (leave.status === 'cancelled' || leave.status === 'rejected' || leave.status === 'cancellation_requested') return false;
    
    // Cannot cancel if it's in the past
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fromDate = new Date(leave.from_date);
    fromDate.setHours(0, 0, 0, 0);
    
    return today.getTime() < fromDate.getTime();
  }

  onCancel(leave: LeaveRequest): void {
    if (confirm(`Are you sure you want to cancel this leave request?`)) {
      this.leaveService.cancelLeave(leave.id).subscribe({
        next: (res: any) => {
          this.showSuccess(res.message || 'Leave cancelled successfully');
          this.refresh();
        },
        error: (err) => {
          this.error.set(this.extractErrorMessage(err));
          this.cdr.markForCheck();
        }
      });
    }
  }

  // ── Dialog Openers ─────────────────────────────────────────────────────────

  private openApplyLeaveDialog(): void {
    const dialogRef = this.dialog.open(ApplyLeaveDialogComponent, {
      width: '540px',
      disableClose: true,
      data: {
        mode: 'create',
        employees: this.employees()
      }
    });

    dialogRef.afterClosed().subscribe((payload) => {
      if (payload) {
        this.isLoading.set(true);
        this.leaveService
          .create(payload)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.showSuccess('Leave request submitted successfully.');
              this.refresh();
            },
            error: (err) => {
              this.error.set(this.extractErrorMessage(err));
              this.isLoading.set(false);
              this.cdr.markForCheck();
            }
          });
      }
    });
  }

  private openViewLeaveDialog(leave: LeaveRequest): void {
    this.dialog.open(ViewLeaveDialogComponent, {
      width: '620px',
      data: leave
    });
  }

  private openEditLeaveDialog(leave: LeaveRequest): void {
    const dialogRef = this.dialog.open(ApplyLeaveDialogComponent, {
      width: '540px',
      disableClose: true,
      data: {
        mode: 'edit',
        leave,
        employees: this.employees()
      }
    });

    dialogRef.afterClosed().subscribe((payload) => {
      if (payload) {
        this.isLoading.set(true);
        this.leaveService
          .update(leave.id, payload)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.showSuccess('Leave request updated successfully.');
              this.refresh();
            },
            error: (err) => {
              this.error.set(this.extractErrorMessage(err));
              this.isLoading.set(false);
              this.cdr.markForCheck();
            }
          });
      }
    });
  }

  private confirmApprove(leave: LeaveRequest): void {
    const isCancelRequest = leave.status === 'cancellation_requested';
    const title = isCancelRequest ? 'Approve Cancellation' : 'Approve Leave Request';
    const msg = isCancelRequest ? `Approve the cancellation request? This will cancel the approved leave.` : `Approve the leave request for ${leave.employee_name || 'this employee'}?`;
    
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: title,
        message: msg,
        icon: 'check_circle',
        type: 'success',
        confirmButtonLabel: 'Yes, Approve',
        confirmButtonColor: 'primary'
      }
    });

    dialogRef.afterClosed().subscribe((confirmed: boolean) => {
      if (confirmed) {
        this.isLoading.set(true);
        const targetStatus = isCancelRequest ? 'cancelled' : 'approved';
        this.leaveService
          .updateStatus(leave.id, { status: targetStatus as any })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.showSuccess(isCancelRequest ? 'Leave cancellation approved.' : 'Leave request approved.');
              this.refresh();
            },
            error: (err) => {
              this.error.set(this.extractErrorMessage(err));
              this.isLoading.set(false);
              this.cdr.markForCheck();
            }
          });
      }
    });
  }

  private confirmReject(leave: LeaveRequest): void {
    const isCancelRequest = leave.status === 'cancellation_requested';
    const title = isCancelRequest ? 'Reject Cancellation' : 'Reject Leave Request';
    const msg = isCancelRequest ? `Reject the cancellation request? The leave will remain approved.` : `Reject the leave request for ${leave.employee_name || 'this employee'}?`;

    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: title,
        message: msg,
        icon: 'cancel',
        type: 'danger',
        confirmButtonLabel: 'Yes, Reject',
        confirmButtonColor: 'warn'
      }
    });

    dialogRef.afterClosed().subscribe((confirmed: boolean) => {
      if (confirmed) {
        this.isLoading.set(true);
        const targetStatus = isCancelRequest ? 'approved' : 'rejected';
        this.leaveService
          .updateStatus(leave.id, { status: targetStatus as any })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.showSuccess(isCancelRequest ? 'Leave cancellation rejected.' : 'Leave request rejected.');
              this.refresh();
            },
            error: (err) => {
              this.error.set(this.extractErrorMessage(err));
              this.isLoading.set(false);
              this.cdr.markForCheck();
            }
          });
      }
    });
  }

  // ── Utilities ──────────────────────────────────────────────────────────────

  private refresh(): void {
    this.loadLeaveRequests(this.queryParams());
    this.loadInitialData();
  }

  private showSuccess(message: string): void {
    this.snackBar.open(message, 'Close', {
      duration: 3500,
      horizontalPosition: 'right',
      verticalPosition: 'top',
      panelClass: ['snack-success']
    });
  }
}


