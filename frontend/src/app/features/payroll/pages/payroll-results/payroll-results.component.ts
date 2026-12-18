import { Component, OnInit, inject, signal, computed, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, CurrencyPipe, TitleCasePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { FormsModule } from '@angular/forms';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { DataTableComponent, DataTableColumn, DataTableRowAction, DataTableActionEvent } from '../../../../shared/components/data-table/data-table.component';

import { PayrollService } from '../../services/payroll.service';
import { PayrollRun, Payslip } from '../../models/payroll.model';

@Component({
  selector: 'app-payroll-results',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    PageHeaderComponent,
    DataTableComponent,
    TitleCasePipe,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    FormsModule
  ],
  providers: [CurrencyPipe],
  templateUrl: './payroll-results.component.html',
  styleUrls: ['./payroll-results.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PayrollResultsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private payrollService = inject(PayrollService);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);
  private currencyPipe = inject(CurrencyPipe);
  private dialog = inject(MatDialog);

  run = signal<PayrollRun | null>(null);
  payslips = signal<Payslip[]>([]);
  isLoading = signal<boolean>(false);
  runId: string = '';
  sendingPayslipId = signal<string | null>(null);

  searchQuery = signal<string>('');
  departmentFilter = signal<string>('');

  filteredPayslips = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const dept = this.departmentFilter();
    
    return this.payslips().filter(p => {
      const matchesSearch = !query || 
        p.employeeName.toLowerCase().includes(query) || 
        p.employeeCode.toLowerCase().includes(query);
      const matchesDept = !dept || p.department === dept;
      return matchesSearch && matchesDept;
    });
  });

  departments = computed(() => {
    const depts = new Set<string>();
    this.payslips().forEach(p => {
      if (p.department) depts.add(p.department);
    });
    return Array.from(depts).sort();
  });

  readonly columns: DataTableColumn<Payslip>[] = [
    { key: 'employeeCode', label: 'Emp Code' },
    { key: 'employeeName', label: 'Employee Name' },
    { key: 'department', label: 'Department', valueGetter: (row) => row.department || '-' },
    { key: 'workingDays', label: 'Working Days' },
    { key: 'lopDays', label: 'LOP Days' },
    { 
      key: 'grossSalary', 
      label: 'Gross Salary',
      valueGetter: (row) => this.currencyPipe.transform(row.grossSalary, 'INR', 'symbol', '1.0-2')
    },
    { 
      key: 'totalDeductions', 
      label: 'Total Deductions',
      valueGetter: (row) => this.currencyPipe.transform(row.totalDeductions, 'INR', 'symbol', '1.0-2')
    },
    { 
      key: 'netSalary', 
      label: 'Net Salary',
      valueGetter: (row) => this.currencyPipe.transform(row.netSalary, 'INR', 'symbol', '1.0-2')
    },
    { 
      key: 'status', 
      label: 'Status',
      valueGetter: (row) => row.status.charAt(0).toUpperCase() + row.status.slice(1)
    }
  ];

  readonly tableActions: DataTableRowAction<Payslip>[] = [
    {
      id: 'view',
      icon: 'receipt',
      label: 'View Payslip',
      color: 'primary'
    },
    {
      id: 'share',
      icon: 'send',
      label: 'Send to Employee',
      color: 'accent'
    },
    {
      id: 'unshare',
      icon: 'visibility_off',
      label: 'Revoke from Employee',
      color: 'warn'
    }
  ];

  ngOnInit(): void {
    this.runId = this.route.snapshot.paramMap.get('id') || '';
    if (this.runId) {
      this.loadResults();
    } else {
      this.goBack();
    }
  }

  loadResults(): void {
    this.isLoading.set(true);
    this.payrollService.getResults(this.runId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.run.set(res.data.run);
          this.payslips.set(res.data.payslips);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.snackBar.open(err.error?.message || 'Failed to load payroll results', 'OK', { duration: 5000, panelClass: ['snack-error'] });
          this.isLoading.set(false);
          this.goBack();
        }
      });
  }

  onTableAction(event: DataTableActionEvent<Payslip>): void {
    const { actionId, row } = event;
    if (actionId === 'view') {
      this.router.navigate(['/payroll/payslips', row.payslipId]);
    } else if (actionId === 'share') {
      this.sharePayslip(row.payslipId, true);
    } else if (actionId === 'unshare') {
      this.sharePayslip(row.payslipId, false);
    }
  }

  sharePayslip(payslipId: string, share: boolean): void {
    this.sendingPayslipId.set(payslipId);
    const endpoint = share ? 'share' : 'unshare';
    this.payrollService.sharePayslip(payslipId, endpoint)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const msg = share ? 'Payslip sent to employee ✅' : 'Payslip revoked from employee';
          this.snackBar.open(msg, 'Close', { duration: 3000 });
          this.sendingPayslipId.set(null);
          // Update shared state locally
          this.payslips.update(list => list.map(p =>
            p.payslipId === payslipId ? { ...p, isShared: share } : p
          ));
        },
        error: (err) => {
          this.snackBar.open(err.error?.message || 'Action failed', 'Close', { duration: 3000 });
          this.sendingPayslipId.set(null);
        }
      });
  }

  goBack(): void {
    this.router.navigate(['/payroll']);
  }

  getMonthName(month: number): string {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return months[month - 1] || month.toString();
  }

  finalizeRun(): void {
    if (!this.run() || this.run()?.status !== 'processed') return;
    
    // We are generating the dialog dynamically using a template string approach 
    // or we can just use the built-in window.confirm since it's a simple POC
    const confirmed = window.confirm('Are you sure you want to finalize this payroll run? This action cannot be undone and payslips will be locked.');
    
    if (confirmed) {
      this.isLoading.set(true);
      this.payrollService.finalize(this.runId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (res) => {
            this.snackBar.open('Payroll run finalized successfully', 'OK', { duration: 3000, panelClass: ['snack-success'] });
            // Update the local run state instantly
            if (this.run()) {
              this.run.set({
                ...this.run()!,
                status: 'finalized'
              });
            }
            // Update payslip statuses instantly
            const updatedPayslips = this.payslips().map(p => ({ ...p, status: 'generated' }));
            this.payslips.set(updatedPayslips);
            
            this.isLoading.set(false);
          },
          error: (err) => {
            this.snackBar.open(err.error?.message || 'Failed to finalize payroll run', 'OK', { duration: 5000, panelClass: ['snack-error'] });
            this.isLoading.set(false);
          }
        });
    }
  }
}
