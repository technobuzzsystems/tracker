import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { LoanService, LoanPolicy } from '../../../../core/services/loan.service';

import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-loan-policies',
  standalone: true,
  imports: [
    CommonModule, 
    MatTableModule, 
    MatButtonModule, 
    MatCardModule, 
    MatIconModule,
    MatDividerModule,
    ReactiveFormsModule, 
    MatFormFieldModule, 
    MatInputModule, 
    MatSnackBarModule,
    PageHeaderComponent
  ],
  template: `
    <div class="loan-policies-container animated-fade-in">
      <app-page-header
        title="Loan Policies"
        subtitle="Manage and configure available loan types for your enterprise"
        icon="policy"
        [breadcrumbs]="[{ label: 'Home', route: '/', icon: 'home' }, { label: 'Loans & Advances' }, { label: 'Loan Policies' }]">
        <div header-actions>
          <button mat-raised-button color="primary" (click)="showForm = !showForm">
            <mat-icon class="mr-1">{{ showForm ? 'close' : 'add_circle' }}</mat-icon>
            {{ showForm ? 'Cancel Creation' : 'Create New Policy' }}
          </button>
        </div>
      </app-page-header>
      
      <!-- Premium Add Policy Form Card -->
      <div *ngIf="showForm" class="form-container animated-slide-down">
        <mat-card class="form-card">
          <div class="form-header">
            <div class="form-header-icon-box">
              <mat-icon>post_add</mat-icon>
            </div>
            <div>
              <h2 class="form-title">Define Policy Rule</h2>
              <p class="form-subtitle">Set up the parameters for a new employee loan type.</p>
            </div>
          </div>
          
          <mat-card-content class="form-content">
            <form [formGroup]="policyForm" (ngSubmit)="onSubmit()" class="policy-form">
              <div class="form-grid">
                <mat-form-field appearance="outline" class="premium-input">
                  <mat-label>Policy Name</mat-label>
                  <mat-icon matPrefix class="input-icon">badge</mat-icon>
                  <input matInput formControlName="name" placeholder="e.g. Salary Advance">
                  <mat-error *ngIf="policyForm.get('name')?.hasError('required')">Name is required</mat-error>
                </mat-form-field>
                
                <mat-form-field appearance="outline" class="premium-input">
                  <mat-label>Max Amount (₹)</mat-label>
                  <mat-icon matPrefix class="input-icon amount-icon">currency_rupee</mat-icon>
                  <input matInput type="number" formControlName="maxAmount" placeholder="e.g. 50000">
                  <mat-error *ngIf="policyForm.get('maxAmount')?.hasError('required')">Amount is required</mat-error>
                </mat-form-field>
                
                <mat-form-field appearance="outline" class="premium-input">
                  <mat-label>Interest Rate (%)</mat-label>
                  <mat-icon matPrefix class="input-icon rate-icon">percent</mat-icon>
                  <input matInput type="number" formControlName="interestRate" placeholder="e.g. 5">
                  <mat-hint>Enter 0 for interest-free loans</mat-hint>
                  <mat-error *ngIf="policyForm.get('interestRate')?.hasError('required')">Rate is required</mat-error>
                </mat-form-field>
                
                <mat-form-field appearance="outline" class="premium-input">
                  <mat-label>Max Tenure (Months)</mat-label>
                  <mat-icon matPrefix class="input-icon tenure-icon">date_range</mat-icon>
                  <input matInput type="number" formControlName="maxTenureMonths" placeholder="e.g. 12">
                  <mat-hint>Maximum repayment duration in months</mat-hint>
                  <mat-error *ngIf="policyForm.get('maxTenureMonths')?.hasError('required')">Tenure is required</mat-error>
                </mat-form-field>
              </div>
              
              <div class="form-actions">
                <button mat-stroked-button type="button" (click)="showForm = false" class="cancel-btn">Cancel</button>
                <button mat-raised-button color="primary" type="submit" [disabled]="policyForm.invalid" class="submit-btn">
                  <mat-icon>task_alt</mat-icon> Publish Policy
                </button>
              </div>
            </form>
          </mat-card-content>
        </mat-card>
      </div>

      <!-- Modern Data Table Card -->
      <mat-card class="table-card">
        <div class="table-header">
          <div class="table-header-indicator"></div>
          <span class="table-title">Active Policies Portfolio</span>
        </div>
        
        <div class="table-responsive-container">
          <mat-table [dataSource]="dataSource" class="premium-table">
            <ng-container matColumnDef="name">
              <mat-header-cell *matHeaderCellDef class="col-header"> Policy Identifier </mat-header-cell>
              <mat-cell *matCellDef="let policy" class="col-cell policy-name-cell"> 
                <div class="policy-name-wrapper">
                  <div class="policy-icon-wrapper">
                    <mat-icon>description</mat-icon>
                  </div>
                  <span class="policy-name-text">{{policy.name}}</span>
                </div>
              </mat-cell>
            </ng-container>

            <ng-container matColumnDef="maxAmount">
              <mat-header-cell *matHeaderCellDef class="col-header"> Ceiling Amount </mat-header-cell>
              <mat-cell *matCellDef="let policy" class="col-cell">
                <span class="amount-badge">
                  {{policy.maxAmount | currency:'INR':'symbol':'1.0-0'}}
                </span>
              </mat-cell>
            </ng-container>

            <ng-container matColumnDef="interestRate">
              <mat-header-cell *matHeaderCellDef class="col-header"> Interest Bracket </mat-header-cell>
              <mat-cell *matCellDef="let policy" class="col-cell"> 
                <span class="rate-badge">
                  <mat-icon class="trend-icon">trending_up</mat-icon>
                  {{policy.interestRate}}% APR
                </span>
              </mat-cell>
            </ng-container>
            
            <ng-container matColumnDef="maxTenureMonths">
              <mat-header-cell *matHeaderCellDef class="col-header"> Max Duration </mat-header-cell>
              <mat-cell *matCellDef="let policy" class="col-cell">
                <div class="tenure-wrapper">
                  <mat-icon class="clock-icon">timelapse</mat-icon>
                  <span>{{policy.maxTenureMonths}} Months</span>
                </div>
              </mat-cell>
            </ng-container>

            <mat-header-row *matHeaderRowDef="displayedColumns" class="table-header-row"></mat-header-row>
            <mat-row *matRowDef="let row; columns: displayedColumns;" class="table-data-row"></mat-row>
            
            <!-- Empty State -->
            <tr class="mat-row empty-row" *matNoDataRow>
              <td class="mat-cell text-center" [colSpan]="displayedColumns.length">
                <div class="empty-state-container">
                  <div class="empty-icon-box">
                    <mat-icon class="empty-icon">inventory_2</mat-icon>
                  </div>
                  <h3 class="empty-title">No Policies Yet</h3>
                  <p class="empty-desc">You haven't defined any loan policies. Create your first policy to allow employees to request loans.</p>
                  <button mat-raised-button color="primary" (click)="showForm = true" class="empty-action-btn">
                    <mat-icon>add</mat-icon> Create First Policy
                  </button>
                </div>
              </td>
            </tr>
          </mat-table>
        </div>
      </mat-card>
    </div>
  `,
  styles: [`
    .loan-policies-container {
      padding: 24px;
      max-width: 100%;
      margin: 0 auto;
    }

    /* Form Container & Form Styles */
    .form-container {
      margin-bottom: 32px;
    }

    .form-card {
      border-radius: var(--radius-xl) !important;
      border: 1px solid var(--border-color) !important;
      box-shadow: var(--shadow-md) !important;
      overflow: hidden;
      background-color: var(--card-bg);
    }

    .form-header {
      background: linear-gradient(to right, #f8fafc, #eef2f6);
      border-bottom: 1px solid #e2e8f0;
      padding: 24px;
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .form-header-icon-box {
      padding: 8px;
      background-color: #e0e7ff;
      color: #4f46e5;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .form-title {
      font-size: 18px;
      font-weight: 700;
      color: #1e293b;
      margin: 0;
    }

    .form-subtitle {
      font-size: 13px;
      color: #64748b;
      margin: 2px 0 0 0;
    }

    .form-content {
      padding: 32px !important;
    }

    .policy-form {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 24px;
    }

    .premium-input {
      width: 100%;
    }

    .input-icon {
      color: #94a3b8;
      margin-right: 8px;
    }

    .amount-icon {
      color: #10b981;
    }

    .rate-icon {
      color: #f59e0b;
    }

    .tenure-icon {
      color: #3b82f6;
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 16px;
      margin-top: 16px;
      padding-top: 24px;
      border-top: 1px solid #f1f5f9;
    }

    .cancel-btn {
      padding: 8px 24px !important;
      border-radius: 8px !important;
      font-weight: 600 !important;
      color: #475569 !important;
      border-color: #cbd5e1 !important;
    }

    .submit-btn {
      padding: 8px 28px !important;
      border-radius: 8px !important;
      font-weight: 600 !important;
      background-color: #4f46e5 !important;
      color: #ffffff !important;
    }

    /* Table Styles */
    .table-card {
      border-radius: var(--radius-xl) !important;
      border: 1px solid var(--border-color) !important;
      box-shadow: var(--shadow-sm) !important;
      overflow: hidden;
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
      background-color: #4f46e5;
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

    .mat-column-policyName { flex: 1.5 !important; justify-content: flex-start !important; }

    .mat-column-maxAmount, .mat-column-interestRate, .mat-column-maxTenureMonths { justify-content: center; }

    .policy-name-wrapper {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .policy-icon-wrapper {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
      border: 1px solid #bbf7d0;
      color: #16a34a;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.02);
    }

    .policy-name-text {
      font-weight: 600;
      color: #1e293b;
      font-size: 15px;
    }

    .amount-badge {
      display: inline-block;
      background-color: #ecfdf5;
      color: #065f46;
      font-weight: 700;
      padding: 6px 14px;
      border-radius: 6px;
      border: 1px solid #d1fae5;
    }

    .rate-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: linear-gradient(to right, #fffbeb, #fef3c7);
      color: #92400e;
      font-weight: 700;
      padding: 6px 12px;
      border-radius: 9999px;
      border: 1px solid #fde68a;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .trend-icon {
      font-size: 14px !important;
      width: 14px !important;
      height: 14px !important;
    }

    .tenure-wrapper {
      display: flex;
      align-items: center;
      gap: 8px;
      color: #475569;
      font-weight: 500;
    }

    .clock-icon {
      color: #94a3b8;
      font-size: 16px !important;
      width: 16px !important;
      height: 16px !important;
    }

    .table-header-row {
      background-color: #f8fafc !important;
      min-height: 56px;
      border-bottom: 1px solid #e2e8f0;
    }

    .table-data-row {
      min-height: 72px;
      border-bottom: 1px solid #f1f5f9;
      transition: background-color 0.2s;
    }

    .table-data-row:hover {
      background-color: #f8fafc !important;
    }

    .table-data-row:hover .policy-name-text {
      color: #4f46e5;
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
      margin-bottom: 24px;
      line-height: 1.5;
    }

    .empty-action-btn {
      padding: 8px 24px !important;
      border-radius: 8px !important;
      background-color: #4f46e5 !important;
      font-weight: 600 !important;
    }

    /* Animations */
    .animated-fade-in {
      animation: fadeIn 0.5s ease-out forwards;
    }
    
    .animated-slide-down {
      animation: slideDown 0.3s ease-out forwards;
      transform-origin: top;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
    
    @keyframes slideDown {
      from { opacity: 0; transform: scaleY(0.98) translateY(-8px); }
      to { opacity: 1; transform: scaleY(1) translateY(0); }
    }

    /* Material Form Field customizations override */
    ::ng-deep .premium-input .mat-mdc-text-field-wrapper {
      background-color: #f8fafc !important;
      transition: background-color 0.2s, box-shadow 0.2s;
    }

    ::ng-deep .premium-input .mat-mdc-text-field-wrapper:hover {
      background-color: #f1f5f9 !important;
    }

    ::ng-deep .premium-input.mat-focused .mat-mdc-text-field-wrapper {
      background-color: #ffffff !important;
      box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.15);
    }
  
      
      `]
})
export class LoanPoliciesComponent implements OnInit {
  dataSource = new MatTableDataSource<LoanPolicy>([]);
  displayedColumns: string[] = ['name', 'maxAmount', 'interestRate', 'maxTenureMonths'];
  showForm = false;
  policyForm: FormGroup;

  constructor(
    private loanService: LoanService, 
    private fb: FormBuilder,
    private snackBar: MatSnackBar,
    private cdr: ChangeDetectorRef
  ) {
    this.policyForm = this.fb.group({
      name: ['', Validators.required],
      maxAmount: ['', [Validators.required, Validators.min(0)]],
      interestRate: ['', [Validators.required, Validators.min(0)]],
      maxTenureMonths: ['', [Validators.required, Validators.min(1)]]
    });
  }

  ngOnInit() {
    this.loadPolicies();
  }

  loadPolicies() {
    this.loanService.getPolicies().subscribe((res: any) => {
      this.dataSource.data = res;
      this.cdr.detectChanges();
    });
  }

  onSubmit() {
    if (this.policyForm.valid) {
      this.loanService.createPolicy(this.policyForm.value).subscribe({
        next: () => {
          this.snackBar.open('Policy created successfully', 'Close', { duration: 3000 });
          this.showForm = false;
          this.policyForm.reset();
          this.loadPolicies();
        },
        error: () => {
          this.snackBar.open('Failed to create policy', 'Close', { duration: 3000 });
        }
      });
    }
  }
}










