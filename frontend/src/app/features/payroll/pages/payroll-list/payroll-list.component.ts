import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe, CurrencyPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import { PageHeaderComponent, HeaderActionButton } from '../../../../shared/components/page-header/page-header.component';
import { DataTableComponent, DataTableColumn, DataTableRowAction, DataTableActionEvent } from '../../../../shared/components/data-table/data-table.component';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';

import { PayrollService } from '../../services/payroll.service';
import { PayrollRun } from '../../models/payroll.model';
import { PayrollRunFormDialogComponent } from '../../components/payroll-run-form-dialog/payroll-run-form-dialog.component';
import { PayrollSkippedDialogComponent } from '../../components/payroll-skipped-dialog/payroll-skipped-dialog.component';
import { PayrollRunViewDialogComponent } from '../../components/payroll-run-view-dialog/payroll-run-view-dialog.component';

@Component({
  selector: 'app-payroll-list',
  standalone: true,
  imports: [
    CommonModule,
    PageHeaderComponent,
    DataTableComponent
  ],
  providers: [DatePipe, CurrencyPipe],
  templateUrl: './payroll-list.component.html',
  styleUrls: ['./payroll-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PayrollListComponent implements OnInit {
  private payrollService = inject(PayrollService);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);
  private datePipe = inject(DatePipe);
  private currencyPipe = inject(CurrencyPipe);
  private router = inject(Router);

  runs = signal<PayrollRun[]>([]);
  isLoading = signal<boolean>(false);

  readonly actionButtons: HeaderActionButton[] = [
    { id: 'create', label: 'Create Payroll Run', icon: 'add', color: 'primary', variant: 'flat' }
  ];

  readonly columns: DataTableColumn<PayrollRun>[] = [
    { 
      key: 'payMonth', 
      label: 'Period',
      valueGetter: (row) => `${this.getMonthName(row.payMonth || row.pay_month || 1)} ${row.payYear || row.pay_year}`
    },
    { 
      key: 'status', 
      label: 'Status',
      valueGetter: (row) => row.status.charAt(0).toUpperCase() + row.status.slice(1)
    },
    { 
      key: 'totalEmployees', 
      label: 'Total Employees',
      valueGetter: (row) => (row.totalEmployees || row.total_employees || 0).toString()
    },
    { 
      key: 'totalGross', 
      label: 'Total Gross',
      valueGetter: (row) => this.currencyPipe.transform(row.totalGross || row.total_gross || 0, 'INR', 'symbol', '1.0-2')
    },
    { 
      key: 'totalDeductions', 
      label: 'Total Deductions',
      valueGetter: (row) => this.currencyPipe.transform(row.totalDeductions || row.total_deductions || 0, 'INR', 'symbol', '1.0-2')
    },
    { 
      key: 'totalNet', 
      label: 'Total Net',
      valueGetter: (row) => this.currencyPipe.transform(row.totalNet || row.total_net || 0, 'INR', 'symbol', '1.0-2')
    },
    { 
      key: 'createdAt', 
      label: 'Created At',
      valueGetter: (row) => this.datePipe.transform(row.createdAt || row.created_at, 'mediumDate')
    }
  ];

  readonly tableActions: DataTableRowAction<PayrollRun>[] = [
    {
      id: 'view',
      icon: 'visibility',
      label: 'View Details',
      color: 'primary',
      visible: () => true
    },
    {
      id: 'results',
      icon: 'receipt_long',
      label: 'View Results',
      color: 'accent',
      visible: (row) => row.status === 'processed' || row.status === 'finalized'
    },
    {
      id: 'process',
      icon: 'play_circle',
      label: 'Process Payroll',
      color: 'primary',
      visible: (row) => row.status === 'draft'
    },
    {
      id: 'finalize',
      icon: 'lock',
      label: 'Finalize Payroll',
      color: 'warn',
      visible: (row) => row.status === 'processed'
    },
    {
      id: 'delete',
      icon: 'delete',
      label: 'Delete Run',
      color: 'warn',
      visible: (row) => row.status === 'draft' || row.status === 'processed'
    }
  ];

  ngOnInit(): void {
    this.loadRuns();
  }

  loadRuns(): void {
    this.isLoading.set(true);
    this.payrollService.getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.runs.set(res.data.payroll_runs || []);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.snackBar.open(err.error?.message || 'Failed to load payroll runs', 'OK', { duration: 5000, panelClass: ['snack-error'] });
          this.isLoading.set(false);
        }
      });
  }

  onAction(actionId: string): void {
    if (actionId === 'create') {
      const dialogRef = this.dialog.open(PayrollRunFormDialogComponent, {
        width: '500px',
        disableClose: true
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result?.changed) {
          this.loadRuns();
        }
      });
    }
  }

  onTableAction(event: DataTableActionEvent<PayrollRun>): void {
    const { actionId, row } = event;

    if (actionId === 'results') {
      this.router.navigate(['/payroll', row.id, 'results']);
    } else if (actionId === 'view') {
      this.dialog.open(PayrollRunViewDialogComponent, {
        width: '600px',
        data: { payrollRun: row }
      });
    } else if (actionId === 'delete') {
      const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
        width: '400px',
        data: {
          title: 'Delete Payroll Run',
          message: `Are you sure you want to delete the payroll run for ${this.getMonthName(row.payMonth || row.pay_month || 1)} ${row.payYear || row.pay_year}? This action cannot be undone.`,
          confirmText: 'Delete',
          cancelText: 'Cancel',
          color: 'warn'
        }
      });

      dialogRef.afterClosed().subscribe(confirmed => {
        if (confirmed) {
          this.deleteRun(row.id);
        }
      });
    } else if (actionId === 'process') {
      const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
        width: '400px',
        data: {
          title: 'Process Payroll',
          message: `Are you sure you want to process the payroll for ${this.getMonthName(row.payMonth || row.pay_month || 1)} ${row.payYear || row.pay_year}? This action cannot be undone.`,
          confirmText: 'Process',
          cancelText: 'Cancel',
          color: 'primary'
        }
      });

      dialogRef.afterClosed().subscribe(confirmed => {
        if (confirmed) {
          this.processRun(row.id);
        }
      });
    } else if (actionId === 'finalize') {
      const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
        width: '400px',
        data: {
          title: 'Finalize Payroll',
          message: `Are you sure you want to finalize the payroll for ${this.getMonthName(row.payMonth || row.pay_month || 1)} ${row.payYear || row.pay_year}? This action permanently locks the payroll and cannot be undone.`,
          confirmText: 'Finalize',
          cancelText: 'Cancel',
          color: 'warn'
        }
      });

      dialogRef.afterClosed().subscribe(confirmed => {
        if (confirmed) {
          this.finalizeRun(row.id);
        }
      });
    }
  }

  private processRun(id: string): void {
    this.isLoading.set(true);
    this.payrollService.process(id).subscribe({
      next: (res) => {
        this.snackBar.open('Payroll processed successfully', 'OK', { duration: 3000, panelClass: ['snack-success'] });
        this.loadRuns();
        
        if (res.data.skippedEmployees && res.data.skippedEmployees.length > 0) {
          this.dialog.open(PayrollSkippedDialogComponent, {
            width: '600px',
            data: { skippedEmployees: res.data.skippedEmployees }
          });
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        this.snackBar.open(err.error?.message || 'Failed to process payroll', 'OK', { duration: 5000, panelClass: ['snack-error'] });
      }
    });
  }

  private deleteRun(id: string): void {
    this.isLoading.set(true);
    this.payrollService.delete(id).subscribe({
      next: () => {
        this.snackBar.open('Payroll run deleted successfully', 'OK', { duration: 3000, panelClass: ['snack-success'] });
        this.loadRuns();
      },
      error: (err) => {
        this.isLoading.set(false);
        this.snackBar.open(err.error?.message || 'Failed to delete payroll run', 'OK', { duration: 5000, panelClass: ['snack-error'] });
      }
    });
  }

  private finalizeRun(id: string): void {
    this.isLoading.set(true);
    this.payrollService.finalize(id).subscribe({
      next: () => {
        this.snackBar.open('Payroll run finalized successfully', 'OK', { duration: 3000, panelClass: ['snack-success'] });
        this.loadRuns();
      },
      error: (err) => {
        this.isLoading.set(false);
        this.snackBar.open(err.error?.message || 'Failed to finalize payroll run', 'OK', { duration: 5000, panelClass: ['snack-error'] });
      }
    });
  }

  private getMonthName(month: number): string {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return months[month - 1] || month.toString();
  }
}



