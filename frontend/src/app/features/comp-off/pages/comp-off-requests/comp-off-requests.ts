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
import { CompOffService, CompOffRequest } from '../../services/comp-off.service';
import { LeaveService } from '../../../leave/services/leave.service';
import { AuthService } from '../../../../core/services/auth.service';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-comp-off-requests',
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
  templateUrl: './comp-off-requests.html',
  styleUrls: ['./comp-off-requests.scss']
})
export class CompOffRequestsComponent implements OnInit {
  private service = inject(CompOffService);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);
  private authService = inject(AuthService);

  isApprover(): boolean {
    const role = this.authService.getCurrentUser()()?.role?.toLowerCase() || '';
    return ['company_admin', 'super_admin'].includes(role);
  }

  displayedColumns: string[] = ['employee', 'date', 'days', 'expires', 'status', 'actions'];
  dataSource = new MatTableDataSource<CompOffRequest>([]);
  
  isLoading = signal<boolean>(true);
  totalItems = signal<number>(0);
  pageSize = signal<number>(10);
  pageIndex = signal<number>(0);

  statusFilter = new FormControl('');

  @ViewChild('actionDialogTpl') actionDialogTpl!: TemplateRef<any>;
  private dialogRef?: MatDialogRef<any>;
  
  approvedDaysCtrl = new FormControl(1, [Validators.required]);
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
        this.snackBar.open('Failed to load comp-off requests', 'Close', { duration: 3000 });
      }
    });
  }

  onPageChange(event: PageEvent) {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadData();
  }

  openDialog(row: CompOffRequest) {
    if (row.status === 'pending') {
      this.approvedDaysCtrl.setValue(row.days_earned);
      this.remarksCtrl.setValue('');
    }
    
    this.dialogRef = this.dialog.open(this.actionDialogTpl, {
      width: '400px',
      data: row
    });
  }

  updateStatus(data: CompOffRequest, status: string) {
    const payload: any = { status };
    if (status === 'approved') {
      payload.days_earned = this.approvedDaysCtrl.value;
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
    workedDate: ['', Validators.required],
    workType: ['weekly_off', Validators.required],
    daysEarned: [1.0, Validators.required],
    reason: ['', Validators.required]
  });

  openCreateDialog() {
    this.createForm.reset({ workType: 'weekly_off', daysEarned: 1.0 });
    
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
    const dateObj = new Date(val.workedDate as any);
    const dateStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;

    const payload = {
      ...val,
      workedDate: dateStr
    };
    
    this.service.create(payload as any).subscribe({
      next: () => {
        this.snackBar.open('Comp-Off request created successfully', 'Close', { duration: 3000 });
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

