import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, TitleCasePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterModule, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { PayrollService } from '../../../payroll/services/payroll.service';

@Component({
  selector: 'app-ess-payslips',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatIconModule, MatButtonModule, MatProgressSpinnerModule, RouterModule, CurrencyPipe, TitleCasePipe],
  template: `
    <div class="page-wrap">
      <!-- Header -->
      <div class="page-header">
        <div class="header-left">
          <div class="icon-box">
            <mat-icon>receipt_long</mat-icon>
          </div>
          <div>
            <h1 class="page-title">My Payslips</h1>
            <p class="page-sub">View and download your monthly salary statements.</p>
          </div>
        </div>
        <a mat-stroked-button routerLink="/dashboard" class="back-btn">
          <mat-icon>arrow_back</mat-icon> Back to Dashboard
        </a>
      </div>

      @if (isLoading()) {
        <div class="loading-state">
          <mat-spinner diameter="48"></mat-spinner>
          <p>Loading your payslips...</p>
        </div>
      } @else if (payslips().length === 0) {
        <div class="empty-state">
          <mat-icon>inbox</mat-icon>
          <h3>No Payslips Available</h3>
          <p>Your admin hasn't shared any payslips with you yet.</p>
        </div>
      } @else {
        <div class="payslips-list">
          @for (p of payslips(); track p.id) {
            <mat-card class="payslip-row-card">
              <div class="card-content">
                
                <!-- Month/Year Badge -->
                <div class="month-box">
                  <mat-icon>calendar_today</mat-icon>
                  <div class="month-text">
                    <span class="month-name">{{ getMonthName(p.pay_month) | uppercase | slice:0:3 }}</span>
                    <span class="year">{{ p.pay_year }}</span>
                  </div>
                </div>

                <!-- Salary Details -->
                <div class="salary-details">
                  <div class="detail-column">
                    <span class="detail-label">Gross Salary</span>
                    <span class="detail-value fw-bold">{{ p.gross_salary | currency:'INR':'symbol':'1.2-2' }}</span>
                  </div>
                  <div class="detail-column">
                    <span class="detail-label">Total Deductions</span>
                    <span class="detail-value text-danger">- {{ p.total_deductions | currency:'INR':'symbol':'1.2-2' }}</span>
                  </div>
                  <div class="detail-column">
                    <span class="detail-label">Net Pay</span>
                    <span class="detail-value text-success net-pay-val">{{ p.net_salary | currency:'INR':'symbol':'1.2-2' }}</span>
                  </div>
                </div>

                <!-- Actions and Status -->
                <div class="actions-section">
                  <div class="status-badge">
                    <mat-icon class="status-icon">check</mat-icon>
                    <span>{{ p.status | titlecase }}</span>
                  </div>
                  <div class="buttons-row">
                    <button class="btn-view" (click)="viewPayslip(p.id)">
                      <mat-icon>visibility</mat-icon> View
                    </button>
                    <button class="btn-download" (click)="downloadPDF(p.id)">
                      <mat-icon>download</mat-icon> Download
                    </button>
                  </div>
                </div>

              </div>
            </mat-card>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

    .page-wrap { 
      padding: 40px 20px; 
      width: 100%;
      min-height: 100vh;
      background: #f8f9fe;
      font-family: 'Inter', sans-serif;
      display: flex; 
      flex-direction: column; 
      gap: 24px; 
      align-items: center;
    }

    .page-header { 
      display: flex; 
      justify-content: space-between; 
      align-items: center; 
      width: 100%;
      max-width: 1000px;
      margin-bottom: 20px;
    }

    .header-left {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .icon-box {
      width: 52px;
      height: 52px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 6px rgba(0,0,0,0.02);
    }
    .icon-box mat-icon {
      color: #6366f1;
      font-size: 24px;
      width: 24px;
      height: 24px;
    }

    .page-title { 
      font-size: 24px; 
      font-weight: 800; 
      color: #0f172a; 
      margin: 0 0 4px 0; 
    }
    .page-sub { 
      color: #64748b; 
      margin: 0; 
      font-size: 14px;
      font-weight: 500;
    }

    .back-btn {
      border: 1px solid #cbd5e1;
      color: #1e293b;
      font-weight: 600;
      border-radius: 8px;
    }
    .back-btn mat-icon {
      margin-right: 4px;
    }

    .loading-state, .empty-state { 
      display: flex; 
      flex-direction: column; 
      align-items: center; 
      justify-content: center; 
      min-height: 300px; 
      gap: 16px; 
      color: #64748b; 
    }
    .empty-state mat-icon { font-size: 72px; width: 72px; height: 72px; color: #cbd5e1; }
    .empty-state h3 { font-size: 18px; color: #475569; margin: 0; font-weight: 600; }

    /* Payslip Rows */
    .payslips-list { 
      display: flex;
      flex-direction: column;
      gap: 20px;
      width: 100%;
      max-width: 1000px;
    }

    .payslip-row-card { 
      border-radius: 16px; 
      padding: 24px; 
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.03); 
      background: #ffffff; 
      transition: all 0.2s;
    }
    .payslip-row-card:hover { 
      transform: translateY(-2px); 
      box-shadow: 0 15px 35px rgba(0, 0, 0, 0.05); 
    }

    .card-content {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 24px;
    }

    .month-box { 
      background: #f5f3ff; 
      border-radius: 12px; 
      padding: 16px 24px; 
      display: flex; 
      align-items: center; 
      gap: 16px;
      min-width: 160px;
    }
    .month-box mat-icon { 
      color: #6366f1; 
      font-size: 24px; 
      width: 24px; 
      height: 24px; 
    }
    .month-text {
      display: flex;
      flex-direction: column;
    }
    .month-name { 
      font-size: 22px; 
      font-weight: 800; 
      color: #1e3a8a; 
      line-height: 1; 
    }
    .year { 
      font-size: 14px; 
      color: #64748b; 
      margin-top: 4px; 
      font-weight: 500;
    }

    .salary-details { 
      display: flex; 
      gap: 40px; 
      flex: 1;
    }
    .detail-column { 
      display: flex; 
      flex-direction: column; 
      gap: 6px; 
    }
    .detail-label { 
      font-size: 13px; 
      color: #64748b; 
      font-weight: 500;
    }
    .detail-value { 
      font-size: 18px; 
      color: #1e293b; 
    }
    .fw-bold { font-weight: 700; }
    .text-danger { color: #ef4444; font-weight: 600; }
    .text-success { color: #10b981; font-weight: 700; }
    .net-pay-val {
      background: rgba(16, 185, 129, 0.1);
      padding: 4px 12px;
      border-radius: 6px;
    }

    .actions-section { 
      display: flex; 
      flex-direction: column; 
      align-items: flex-end; 
      gap: 16px; 
    }
    
    .status-badge { 
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 6px 12px; 
      border-radius: 20px; 
      font-size: 12px; 
      font-weight: 600; 
      background: rgba(16, 185, 129, 0.1); 
      color: #10b981; 
    }
    .status-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }

    .buttons-row {
      display: flex;
      gap: 12px;
    }

    .btn-view {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 40px;
      padding: 0 16px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      color: #6366f1;
      cursor: pointer;
      transition: all 0.2s;
    }
    .btn-view:hover {
      background: #f8fafc;
      border-color: #6366f1;
    }
    .btn-view mat-icon { font-size: 18px; width: 18px; height: 18px; }

    .btn-download {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 40px;
      padding: 0 16px;
      background: #6366f1;
      border: none;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      color: #ffffff;
      cursor: pointer;
      transition: all 0.2s;
      box-shadow: 0 4px 10px rgba(99, 102, 241, 0.2);
    }
    .btn-download:hover {
      background: #4f46e5;
      box-shadow: 0 6px 15px rgba(99, 102, 241, 0.3);
    }
    .btn-download mat-icon { font-size: 18px; width: 18px; height: 18px; }

    @media (max-width: 900px) {
      .page-wrap {
        padding: 24px 16px;
        box-sizing: border-box;
      }
      .page-header {
        flex-wrap: wrap;
        gap: 14px;
        margin-bottom: 8px;
      }
      .payslip-row-card {
        padding: 20px;
      }
      .card-content {
        flex-direction: column;
        align-items: stretch;
        gap: 18px;
      }
      .month-box {
        width: 100%;
        box-sizing: border-box;
        padding: 14px 18px;
      }
      .salary-details {
        width: 100%;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 16px;
        padding: 14px 16px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        box-sizing: border-box;
      }
      .actions-section {
        width: 100%;
        flex-direction: row;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
      }
    }

    @media (max-width: 600px) {
      .page-wrap {
        padding: 16px 12px 28px;
        gap: 16px;
      }
      .page-header {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
        margin-bottom: 4px;
      }
      .header-left {
        gap: 12px;
      }
      .icon-box {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        flex-shrink: 0;
      }
      .icon-box mat-icon {
        font-size: 22px;
        width: 22px;
        height: 22px;
      }
      .page-title {
        font-size: 20px;
      }
      .page-sub {
        font-size: 13px;
      }
      .back-btn {
        width: 100%;
        justify-content: center;
      }
      .payslips-list {
        gap: 14px;
      }
      .payslip-row-card {
        padding: 16px 14px;
        border-radius: 14px;
      }
      .card-content {
        gap: 14px;
      }
      .month-box {
        padding: 12px 14px;
        gap: 12px;
        min-width: unset;
      }
      .month-name {
        font-size: 18px;
      }
      .year {
        font-size: 13px;
        margin-top: 2px;
      }
      .salary-details {
        grid-template-columns: repeat(2, 1fr);
        gap: 14px 12px;
        padding: 12px;
      }
      .salary-details .detail-column:last-child {
        grid-column: 1 / -1;
        padding-top: 10px;
        border-top: 1px dashed #cbd5e1;
        flex-direction: row;
        justify-content: space-between;
        align-items: center;
      }
      .detail-label {
        font-size: 12px;
      }
      .detail-value {
        font-size: 15px;
      }
      .net-pay-val {
        font-size: 16px;
        padding: 4px 10px;
      }
      .actions-section {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
      }
      .status-badge {
        align-self: flex-start;
      }
      .buttons-row {
        width: 100%;
        gap: 10px;
      }
      .btn-view,
      .btn-download {
        flex: 1;
        justify-content: center;
        padding: 0 12px;
        font-size: 13.5px;
        height: 42px;
      }
    }

    @media (max-width: 360px) {
      .salary-details {
        grid-template-columns: 1fr;
        gap: 10px;
      }
      .salary-details .detail-column {
        flex-direction: row;
        justify-content: space-between;
        align-items: center;
      }
      .buttons-row {
        flex-direction: column;
      }
    }
  `]
})
export class EssPayslipsComponent implements OnInit {
  private http = inject(HttpClient);
  private router = inject(Router);
  private snackBar = inject(MatSnackBar);
  private payrollService = inject(PayrollService);

  payslips = signal<any[]>([]);
  isLoading = signal<boolean>(true);

  ngOnInit() {
    this.http.get<any>(`${environment.apiBaseUrl}/ess/payslips`).subscribe({
      next: (res) => {
        if (res.success) this.payslips.set(res.data);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }

  getMonthName(month: number): string {
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    return months[month - 1] || month.toString();
  }

  viewPayslip(id: string) {
    this.router.navigate(['/my-payslips', id]);
  }

  downloadPDF(id: string) {
    this.snackBar.open('Downloading payslip PDF...', '', { duration: 1500 });
    this.payrollService.downloadPayslipPDF(id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `payslip-${id}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => window.URL.revokeObjectURL(url), 5000);
      },
      error: () => this.snackBar.open('Failed to download PDF', 'Close', { duration: 3000 })
    });
  }
}
