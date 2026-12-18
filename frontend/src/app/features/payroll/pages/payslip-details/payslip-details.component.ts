import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, CurrencyPipe, TitleCasePipe, DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { PayrollService } from '../../services/payroll.service';
import { PayslipDetailsResponse } from '../../models/payroll.model';
import { SalaryComponentService, SalaryComponent } from '../../../settings/services/salary-component.service';

import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-payslip-details',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
    MatProgressSpinnerModule,
    PageHeaderComponent,
    TitleCasePipe,
    DatePipe
  ],
  providers: [CurrencyPipe, DatePipe],
  templateUrl: './payslip-details.component.html',
  styleUrls: ['./payslip-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PayslipDetailsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private payrollService = inject(PayrollService);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);
  private currencyPipe = inject(CurrencyPipe);
  private salaryComponentService = inject(SalaryComponentService);
  private authService = inject(AuthService);

  details = signal<PayslipDetailsResponse | null>(null);
  isLoading = signal<boolean>(false);
  isDownloading = signal<boolean>(false);
  payslipId: string = '';
  today = new Date();
  
  resolvedEarnings = signal<{name: string, amount: number}[]>([]);
  resolvedDeductions = signal<{name: string, amount: number}[]>([]);

  ngOnInit(): void {
    this.payslipId = this.route.snapshot.paramMap.get('id') || '';
    if (this.payslipId) {
      this.loadDetails();
    } else {
      this.goBack();
    }
  }

  loadDetails(): void {
    this.isLoading.set(true);
    this.payrollService.getPayslipDetails(this.payslipId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.details.set(res.data);
          this.resolveComponentNames(res.data);
        },
        error: (err) => {
          this.snackBar.open(err.error?.message || 'Failed to load payslip details', 'OK', { duration: 5000, panelClass: ['snack-error'] });
          this.isLoading.set(false);
          this.goBack();
        }
      });
  }

  resolveComponentNames(data: PayslipDetailsResponse): void {
    if (data.earnings?.dynamicEarningsResolved) {
      this.resolvedEarnings.set(data.earnings.dynamicEarningsResolved);
    }
    if (data.deductions?.dynamicDeductionsResolved) {
      this.resolvedDeductions.set(data.deductions.dynamicDeductionsResolved);
    }
    this.isLoading.set(false);
  }

  goBack(): void {
    const role = this.authService.getCurrentUser()()?.role?.toLowerCase();
    if (role === 'employee') {
      this.router.navigate(['/my-payslips']);
      return;
    }

    // Attempt to go back to the specific run if we know it, otherwise fallback to payroll root
    const d = this.details();
    if (d?.period?.payrollRunId) {
      this.router.navigate(['/payroll', d.period.payrollRunId, 'results']);
    } else {
      this.router.navigate(['/payroll']);
    }
  }

  formatCurrency(value: number | null | undefined): string {
    return this.currencyPipe.transform(value || 0, 'INR', 'symbol', '1.0-2') || '₹0.00';
  }

  downloadPdf(): void {
    if (!this.payslipId) return;
    
    this.isDownloading.set(true);
    this.payrollService.downloadPayslipPDF(this.payslipId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob: Blob) => {
          // Create object URL and trigger download
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          // Set standard filename pattern
          const d = this.details();
          const filename = d ? `Payslip_${d.employee.employeeCode}_${this.getMonthName(d.period.payMonth)}_${d.period.payYear}.pdf` : 'Payslip.pdf';
          a.download = filename;
          
          document.body.appendChild(a);
          a.click();
          
          // Cleanup
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
          
          this.isDownloading.set(false);
          this.snackBar.open('Payslip PDF downloaded successfully', 'OK', { duration: 3000, panelClass: ['snack-success'] });
        },
        error: (err) => {
          this.isDownloading.set(false);
          this.snackBar.open('Failed to download Payslip PDF', 'OK', { duration: 5000, panelClass: ['snack-error'] });
        }
      });
  }

  getMonthName(month?: number): string {
    if (!month) return '';
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return months[month - 1] || month.toString();
  }
}
