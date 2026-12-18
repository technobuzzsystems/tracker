import { Component, OnInit, inject, signal, ViewChild, TemplateRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { FormControl, ReactiveFormsModule, Validators, FormBuilder } from '@angular/forms';
import { OvertimeService, OvertimeRequest } from '../../services/overtime.service';
import { LeaveService } from '../../../leave/services/leave.service';
import { AuthService } from '../../../../core/services/auth.service';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-overtime-requests',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatTableModule,
    MatPaginatorModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatDialogModule,
    MatSnackBarModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatNativeDateModule,
    ReactiveFormsModule,
    PageHeaderComponent
  ],
  templateUrl: './overtime-requests.html',
  styleUrls: ['./overtime-requests.scss']
})
export class OvertimeRequestsComponent implements OnInit {
  private service = inject(OvertimeService);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);
  private authService = inject(AuthService);

  isApprover(): boolean {
    const role = this.authService.getCurrentUser()()?.role?.toLowerCase() || '';
    return ['company_admin', 'super_admin'].includes(role);
  }

  displayedColumns: string[] = ['employee', 'date', 'hours', 'approved_hours', 'status', 'actions'];
  dataSource = new MatTableDataSource<OvertimeRequest>([]);
  
  isLoading = signal<boolean>(true);
  totalItems = signal<number>(0);
  pageSize = signal<number>(10);
  pageIndex = signal<number>(0);

  statusFilter = new FormControl('');

  @ViewChild('actionDialogTpl') actionDialogTpl!: TemplateRef<any>;
  private dialogRef?: MatDialogRef<any>;
  
  approvedHoursCtrl = new FormControl(0, [Validators.required, Validators.min(0.1)]);
  remarksCtrl = new FormControl('');

  getInitials(first: string, last: string): string {
    return ((first?.charAt(0) || '') + (last?.charAt(0) || '')).toUpperCase();
  }

  getAvatarColor(index: number): string {
    const colors = ['bg-purple', 'bg-green', 'bg-orange', 'bg-blue'];
    return colors[index % colors.length];
  }

  ngOnInit() {
    this.loadData();
    this.statusFilter.valueChanges.subscribe(() => {
      this.pageIndex.set(0);
      this.loadData();
    });
  }

  loadData() {
    this.isLoading.set(true);
    this.service.getAll({
      page: this.pageIndex() + 1,
      limit: this.pageSize(),
      status: this.statusFilter.value || undefined
    }).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.dataSource.data = res.data.requests;
          this.totalItems.set(res.data.pagination.total);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.snackBar.open('Failed to load overtime requests', 'Close', { duration: 3000 });
      }
    });
  }

  onPageChange(event: PageEvent) {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadData();
  }

  openDialog(row: OvertimeRequest) {
    if (row.status === 'pending') {
      this.approvedHoursCtrl.setValue(row.requested_hours);
      this.remarksCtrl.setValue('');
    }
    
    this.dialogRef = this.dialog.open(this.actionDialogTpl, {
      width: '400px',
      data: row
    });
  }

  updateStatus(data: OvertimeRequest, status: string) {
    const payload: any = { status };
    if (status === 'approved') {
      payload.approved_hours = this.approvedHoursCtrl.value;
    }
    payload.manager_remarks = this.remarksCtrl.value;

    this.service.updateStatus(data.id, payload).subscribe({
      next: (res) => {
        this.snackBar.open(`Request ${status} successfully`, 'Close', { duration: 3000 });
        this.dialogRef?.close();
        this.loadData();
      },
      error: (err) => {
        this.snackBar.open(err.error?.message || 'Update failed', 'Close', { duration: 3000 });
      }
    });
  }

  // --- CREATE REQUEST LOGIC ---
  @ViewChild('createDialogTpl') createDialogTpl!: TemplateRef<any>;
  private leaveService = inject(LeaveService);
  employees = signal<any[]>([]);
  isSaving = signal<boolean>(false);
  private fb = inject(FormBuilder);
  
  createForm = this.fb.group({
    employeeId: ['', Validators.required],
    date: ['', Validators.required],
    expectedOtUntil: ['', Validators.required],
    reason: ['', Validators.required]
  });

  openCreateDialog() {
    this.createForm.reset();
    
    // Fetch employees if not already fetched
    if (this.employees().length === 0) {
      this.leaveService.getEmployees().subscribe({
        next: (res) => {
          if (res.success && res.data) {
            this.employees.set(res.data.employees);
          }
        }
      });
    }

    this.dialogRef = this.dialog.open(this.createDialogTpl, {
      width: '500px'
    });
  }

  onCreate() {
    if (this.createForm.invalid) return;
    this.isSaving.set(true);
    
    const val = this.createForm.value;
    const dateObj = new Date(val.date as any);
    const dateStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;

    const payload = {
      ...val,
      date: dateStr
    };
    
    this.service.create(payload as any).subscribe({
      next: () => {
        this.snackBar.open('Overtime request created successfully', 'Close', { duration: 3000 });
        this.dialogRef?.close();
        this.isSaving.set(false);
        this.loadData();
      },
      error: (err) => {
        this.snackBar.open(err.error?.message || 'Failed to create request', 'Close', { duration: 3000 });
        this.isSaving.set(false);
      }
    });
  }
}

