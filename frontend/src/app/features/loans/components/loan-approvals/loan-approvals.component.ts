import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { LoanService, LoanApplication } from '../../../../core/services/loan.service';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-loan-approvals',
  standalone: true,
  imports: [
    CommonModule, 
    MatTableModule, 
    MatButtonModule, 
    MatCardModule, 
    MatChipsModule, 
    MatIconModule,
    MatSnackBarModule,
    PageHeaderComponent
  ],
  template: `
    <div class="loan-approvals-container animated-fade-in">
      <app-page-header
        title="Loan Approvals"
        subtitle="Review, approve, or reject employee loan requests and monitor outstanding balances"
        icon="rate_review"
        [breadcrumbs]="[{ label: 'Home', route: '/', icon: 'home' }, { label: 'Loans & Advances' }, { label: 'Loan Approvals' }]">
      </app-page-header>
      
      <!-- Modern Data Table Card -->
      <mat-card class="table-card">
        <div class="table-header">
          <div class="table-header-indicator"></div>
          <span class="table-title">Pending & Active Loan Requests</span>
        </div>
        
        <div class="table-responsive-container desktop-only-table">
          <mat-table [dataSource]="dataSource" class="premium-table">
            <ng-container matColumnDef="employee">
              <mat-header-cell *matHeaderCellDef class="col-header"> Employee </mat-header-cell>
              <mat-cell *matCellDef="let app" class="col-cell employee-cell"> 
                <div class="employee-wrapper">
                  <div class="avatar-wrapper">
                    <mat-icon>person</mat-icon>
                  </div>
                  <div class="employee-details">
                    <span class="employee-name-text">{{app.employeeName || 'Unknown Employee'}}</span>
                    <span class="employee-id-text">Code: {{app.employeeCode || app.employeeId}}</span>
                  </div>
                </div>
              </mat-cell>
            </ng-container>

            <ng-container matColumnDef="amount">
              <mat-header-cell *matHeaderCellDef class="col-header"> Requested Amount </mat-header-cell>
              <mat-cell *matCellDef="let app" class="col-cell">
                <span class="amount-badge">
                  {{app.amount | currency:'INR':'symbol':'1.0-0'}}
                </span>
              </mat-cell>
            </ng-container>

            <ng-container matColumnDef="remainingBalance">
              <mat-header-cell *matHeaderCellDef class="col-header"> Remaining Balance </mat-header-cell>
              <mat-cell *matCellDef="let app" class="col-cell">
                <span class="balance-text" [class.balance-zero]="app.remainingBalance === 0">
                  {{app.remainingBalance | currency:'INR':'symbol':'1.2-2'}}
                </span>
              </mat-cell>
            </ng-container>

            <ng-container matColumnDef="status">
              <mat-header-cell *matHeaderCellDef class="col-header"> Request Status </mat-header-cell>
              <mat-cell *matCellDef="let app" class="col-cell"> 
                <span class="status-badge" [ngClass]="app.status.toLowerCase()">
                  <span class="status-dot"></span>
                  {{app.status}}
                </span>
              </mat-cell>
            </ng-container>

            <ng-container matColumnDef="actions">
              <mat-header-cell *matHeaderCellDef class="col-header"> Decisions & Actions </mat-header-cell>
              <mat-cell *matCellDef="let app" class="col-cell actions-cell">
                <ng-container *ngIf="app.status === 'PENDING'">
                  <button mat-raised-button class="btn-approve" (click)="approve(app.id!)">
                    <mat-icon>check_circle</mat-icon> Approve
                  </button>
                  <button mat-stroked-button class="btn-reject" (click)="reject(app.id!)">
                    <mat-icon>cancel</mat-icon> Reject
                  </button>
                </ng-container>
                <ng-container *ngIf="app.status !== 'PENDING'">
                  <span class="action-completed-text">No pending actions</span>
                </ng-container>
              </mat-cell>
            </ng-container>

            <mat-header-row *matHeaderRowDef="displayedColumns" class="table-header-row"></mat-header-row>
            <mat-row *matRowDef="let row; columns: displayedColumns;" class="table-data-row"></mat-row>
            
            <!-- Empty State -->
            <tr class="mat-row empty-row" *matNoDataRow>
              <td class="mat-cell text-center" [colSpan]="displayedColumns.length">
                <div class="empty-state-container">
                  <div class="empty-icon-box">
                    <mat-icon class="empty-icon">rule_folder</mat-icon>
                  </div>
                  <h3 class="empty-title">All Caught Up!</h3>
                  <p class="empty-desc">There are no employee loan applications currently waiting for review.</p>
                </div>
              </td>
            </tr>
          </mat-table>
        </div>

        <!-- Mobile Only Native Cards -->
        <div class="mobile-only-cards">
          <div class="mobile-loan-card" *ngFor="let app of dataSource.data">
            
            <!-- Employee Info Header -->
            <div class="mobile-employee-header">
              <div class="avatar-wrapper" style="width: 36px; height: 36px;">
                <mat-icon style="font-size: 20px; width: 20px; height: 20px; line-height: 20px;">person</mat-icon>
              </div>
              <div class="employee-details">
                <span class="employee-name-text">{{app.employeeName || 'Unknown Employee'}}</span>
                <span class="employee-id-text">Code: {{app.employeeCode || app.employeeId}}</span>
              </div>
            </div>

            <div class="mobile-card-row">
              <span class="mobile-card-label">Requested Amount</span>
              <span class="mobile-card-value">
                <span class="amount-badge">{{app.amount | currency:'INR':'symbol':'1.0-0'}}</span>
              </span>
            </div>

            <div class="mobile-card-row">
              <span class="mobile-card-label">Remaining Balance</span>
              <span class="mobile-card-value">
                <span class="balance-text" [class.balance-zero]="app.remainingBalance === 0">
                  {{app.remainingBalance | currency:'INR':'symbol':'1.2-2'}}
                </span>
              </span>
            </div>

            <div class="mobile-card-row">
              <span class="mobile-card-label">Request Status</span>
              <span class="mobile-card-value">
                <span class="status-badge" [ngClass]="app.status.toLowerCase()">
                  <span class="status-dot"></span>
                  {{app.status}}
                </span>
              </span>
            </div>

            <div class="mobile-card-row border-none mobile-actions-row">
              <span class="mobile-card-label" style="margin-bottom: 8px;">Actions</span>
              <div class="mobile-actions-container">
                <ng-container *ngIf="app.status === 'PENDING'">
                  <button mat-raised-button class="btn-approve flex-1" (click)="approve(app.id!)">
                    <mat-icon>check_circle</mat-icon> Approve
                  </button>
                  <button mat-stroked-button class="btn-reject flex-1" (click)="reject(app.id!)">
                    <mat-icon>cancel</mat-icon> Reject
                  </button>
                </ng-container>
                <ng-container *ngIf="app.status !== 'PENDING'">
                  <span class="action-completed-text">No pending actions</span>
                </ng-container>
              </div>
            </div>
          </div>
          
          <!-- Mobile Empty State -->
          <div class="empty-state-container" *ngIf="dataSource.data.length === 0">
            <div class="empty-icon-box">
              <mat-icon class="empty-icon">rule_folder</mat-icon>
            </div>
            <h3 class="empty-title">All Caught Up!</h3>
            <p class="empty-desc">There are no employee loan applications currently waiting for review.</p>
          </div>
        </div>
      </mat-card>
    </div>
  `,
  styles: [`
    .loan-approvals-container {
      padding: 24px;
      max-width: 100%;
      margin: 0 auto;
    }

    /* Table Card */
    .table-card {
      border-radius: var(--radius-xl) !important;
      border: 1px solid var(--border-color) !important;
      box-shadow: var(--shadow-sm) !important;
      overflow: visible !important;
      background-color: var(--card-bg);
    }

    .table-header {
      padding: 24px;
      background-color: #ffffff;
      border-bottom: 1px solid #f1f5f9;
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .table-header-indicator {
      width: 5px;
      height: 24px;
      background-color: #3b82f6;
      border-radius: 3px;
    }

    .table-title {
      font-size: 18px;
      font-weight: 700;
      color: #1e293b;
      letter-spacing: 0.2px;
    }

    .table-responsive-container {
      overflow-x: auto;
      overflow-y: visible;
      width: 100%;
    }

    .premium-table {
      width: 100%;
      min-width: 800px;
      background: transparent;
    }

    .col-header {
      font-weight: 700 !important;
      color: #64748b !important;
      text-transform: uppercase;
      font-size: 15px !important;
      letter-spacing: 0.8px;
      padding: 16px 24px !important;
      white-space: nowrap;
    }

    .col-cell {
      padding: 16px 24px !important;
      font-size: 14px;
      white-space: nowrap;
    }

    /* Employee details */
    .mat-column-employee { flex: 1.5 !important; justify-content: flex-start !important; }

    .mat-column-amount, .mat-column-remainingBalance, .mat-column-status { justify-content: center; }
    .mat-column-actions { flex: 1.2 !important; justify-content: center; }

    .employee-wrapper {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .avatar-wrapper {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background-color: #f1f5f9;
      color: #475569;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid #e2e8f0;
    }

    .employee-details {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .employee-name-text {
      font-weight: 600;
      color: #1e293b;
      font-size: 15px;
    }

    .employee-id-text {
      font-size: 12px;
      color: #64748b;
      font-weight: 500;
    }

    /* Amount badge */
    .amount-badge {
      display: inline-block;
      background-color: #f0fdf4;
      color: #15803d;
      font-weight: 700;
      padding: 6px 14px;
      border-radius: 6px;
      border: 1px solid #dcfce7;
      font-size: 14px;
    }

    .balance-text {
      font-weight: 600;
      color: #475569;
    }

    .balance-zero {
      color: #94a3b8;
      text-decoration: line-through;
    }

    /* Status Badge styling */
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);
    }

    .status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
    }

    /* Pending status styling */
    .status-badge.pending {
      background-color: #fffbeb;
      color: #d97706;
      border: 1px solid #fde68a;
    }

    .status-badge.pending .status-dot {
      background-color: #f59e0b;
    }

    /* Approved status styling */
    .status-badge.approved, .status-badge.active, .status-badge.disbursed {
      background-color: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
    }

    .status-badge.approved .status-dot, .status-badge.active .status-dot, .status-badge.disbursed .status-dot {
      background-color: #3b82f6;
    }

    /* Reject status styling */
    .status-badge.rejected {
      background-color: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fca5a5;
    }

    .status-badge.rejected .status-dot {
      background-color: #ef4444;
    }

    /* Closed status styling */
    .status-badge.closed {
      background-color: #f8fafc;
      color: #64748b;
      border: 1px solid #e2e8f0;
    }

    .status-badge.closed .status-dot {
      background-color: #94a3b8;
    }

    /* Decisions and Action buttons */
    .actions-cell {
      flex: 1.2 !important;
    }

    .btn-approve {
      background-color: #10b981 !important;
      color: #ffffff !important;
      border-radius: 6px !important;
      padding: 6px 16px !important;
      font-weight: 600 !important;
      margin-right: 8px;
      transition: transform 0.2s !important;
    }

    .btn-approve:hover {
      transform: translateY(-1px);
      background-color: #059669 !important;
    }

    .btn-reject {
      color: #ef4444 !important;
      border-color: #fca5a5 !important;
      border-radius: 6px !important;
      padding: 6px 16px !important;
      font-weight: 600 !important;
      transition: background-color 0.2s !important;
    }

    .btn-reject:hover {
      background-color: #fef2f2 !important;
    }

    @media (max-width: 768px) {
      .actions-cell {
        display: flex;
        flex-direction: column;
        gap: 8px;
        align-items: stretch;
      }
      
      .btn-approve {
        margin-right: 0;
      }
    }

    .action-completed-text {
      color: #94a3b8;
      font-size: 13px;
      font-style: italic;
    }

    /* Table core overrides */
    .table-header-row {
      background-color: #f8fafc !important;
      min-height: 56px;
      border-bottom: 1px solid #e2e8f0;
    }

    .table-data-row {
      min-height: 76px;
      border-bottom: 1px solid #f1f5f9;
      transition: background-color 0.2s;
    }

    .table-data-row:hover {
      background-color: #f8fafc !important;
    }

    /* Empty state */
    .empty-row {
      border: none !important;
    }

    .empty-state-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      max-w: 360px;
      margin: 48px auto;
      text-align: center;
    }

    .empty-icon-box {
      width: 80px;
      height: 80px;
      border-radius: 50%;
      background-color: #f8fafc;
      color: #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 16px;
      border: 1px solid #f1f5f9;
    }

    .empty-icon {
      font-size: 40px !important;
      width: 40px !important;
      height: 40px !important;
    }

    .empty-title {
      font-size: 18px;
      font-weight: 700;
      color: #475569;
      margin-bottom: 8px;
    }

    .empty-desc {
      font-size: 14px;
      color: #64748b;
      line-height: 1.5;
    }

    /* Animations */
    .animated-fade-in {
      animation: fadeIn 0.5s ease-out forwards;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    /* Native Mobile Cards Base Styling */
    .mobile-only-cards {
      display: none;
      padding: 16px;
    }
    
    .mobile-loan-card {
      background: var(--card-bg);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      margin-bottom: 16px;
      padding: 16px;
      box-shadow: var(--shadow-sm);
      display: block;
      width: 100%;
      box-sizing: border-box;
    }

    .mobile-employee-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-bottom: 12px;
      margin-bottom: 12px;
      border-bottom: 1px dashed #f1f5f9;
    }

    .mobile-card-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 0;
      border-bottom: 1px dashed #f1f5f9;
      width: 100%;
      box-sizing: border-box;
    }

    .mobile-card-row.border-none {
      border-bottom: none;
    }
    
    .mobile-actions-row {
      flex-direction: column;
      align-items: stretch;
    }

    .mobile-actions-container {
      display: flex;
      gap: 8px;
      width: 100%;
    }
    
    .flex-1 {
      flex: 1;
    }

    .mobile-card-label {
      font-weight: 700;
      color: #64748b;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .mobile-card-value {
      font-size: 14px;
      color: #1e293b;
      display: flex;
      align-items: center;
    }

    /* Media Query Switch */
    @media (max-width: 768px) {
      .desktop-only-table {
        display: none !important;
      }
      .mobile-only-cards {
        display: block !important;
      }
    }
  
      
      `]
})
export class LoanApprovalsComponent implements OnInit {
  dataSource = new MatTableDataSource<LoanApplication>([]);
  displayedColumns: string[] = ['employee', 'amount', 'remainingBalance', 'status', 'actions'];

  constructor(
    private loanService: LoanService, 
    private snackBar: MatSnackBar,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.loadApplications();
  }

  loadApplications() {
    this.loanService.getApplications().subscribe((res: any) => {
      this.dataSource.data = res;
      this.cdr.detectChanges();
    });
  }

  approve(id: string) {
    this.loanService.approveLoan(id).subscribe(() => {
      this.snackBar.open('Loan approved successfully', 'Close', { duration: 3000 });
      this.loadApplications();
    });
  }

  reject(id: string) {
    this.loanService.rejectLoan(id).subscribe(() => {
      this.snackBar.open('Loan rejected successfully', 'Close', { duration: 3000 });
      this.loadApplications();
    });
  }
}










