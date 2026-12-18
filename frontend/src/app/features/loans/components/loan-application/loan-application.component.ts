import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { LoanService, LoanPolicy } from '../../../../core/services/loan.service';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-loan-application',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, MatCardModule, MatSnackBarModule, MatIconModule],
  template: `
    <div class="mockup-container">
      
      <div class="header-section">
        <div class="center-icon">
          <i class="fas fa-hand-holding-usd"></i>
        </div>
        <h1>Apply for a Loan</h1>
        <p>Request <span class="highlight-purple">financial assistance</span> quickly and securely.</p>
      </div>

      <div class="form-card-wrapper">
        <div class="form-card">
          <!-- Top decorative line -->
          <div class="top-line-container">
            <div class="line-left"></div>
            <div class="line-notch"></div>
            <div class="line-right"></div>
          </div>
          
          <form [formGroup]="loanForm" (ngSubmit)="onSubmit()" class="premium-form">
            <div class="grid-2-col">
              
              <!-- Select Policy -->
              <div class="field-wrapper">
                <div class="icon-box"><i class="far fa-file-alt"></i></div>
                <div class="input-content">
                  <label>Select Policy*</label>
                  <select formControlName="policyId">
                    <option value="" disabled selected>Select Policy</option>
                    <option *ngFor="let policy of policies" [value]="policy.id">{{policy.name}} (Max: &#8377;{{policy.maxAmount}})</option>
                  </select>
                </div>
              </div>

              <!-- Amount -->
              <div class="field-wrapper">
                <div class="icon-box"><i class="fas fa-rupee-sign"></i></div>
                <div class="input-content">
                  <label>Amount*</label>
                  <input type="number" formControlName="amount" placeholder="Enter Amount">
                </div>
              </div>

              <!-- Tenure -->
              <div class="field-wrapper">
                <div class="icon-box"><i class="far fa-calendar-alt"></i></div>
                <div class="input-content">
                  <label>Tenure (Months)*</label>
                  <input type="number" formControlName="tenureMonths" placeholder="Enter Tenure in Months">
                </div>
              </div>

              <!-- Reason -->
              <div class="field-wrapper">
                <div class="icon-box"><i class="fas fa-pen"></i></div>
                <div class="input-content">
                  <label>Reason for Loan*</label>
                  <input type="text" formControlName="reason" placeholder="Enter Reason for Loan">
                </div>
              </div>

            </div>

            <div class="form-actions">
              <button type="button" class="btn-cancel" (click)="loanForm.reset()">Cancel</button>
              <button type="submit" class="btn-submit" [disabled]="loanForm.invalid">
                <i class="far fa-paper-plane"></i> Submit Application
              </button>
            </div>
          </form>

        </div>
      </div>
    </div>
  `,
  styles: [`
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

    .mockup-container {
      min-height: 100vh;
      width: 100%;
      background: #f8f9fe;
      background-image: 
        radial-gradient(circle at 15% 50%, rgba(99, 102, 241, 0.05) 0%, transparent 50%),
        radial-gradient(circle at 85% 30%, rgba(99, 102, 241, 0.05) 0%, transparent 50%);
      font-family: 'Inter', sans-serif;
      padding: 40px 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    .header-section {
      text-align: center;
      margin-bottom: 40px;
      margin-top: 20px;
    }

    .center-icon {
      width: 80px;
      height: 80px;
      background: #ffffff;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 24px auto;
      box-shadow: 0 10px 25px rgba(99, 102, 241, 0.15);
      font-size: 32px;
      color: #6366f1;
    }

    .header-section h1 {
      font-size: 36px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 12px 0;
    }

    .header-section p {
      font-size: 16px;
      color: #64748b;
      margin: 0;
      font-weight: 500;
    }
    .highlight-purple {
      color: #6366f1;
    }

    .form-card-wrapper {
      width: 100%;
      max-width: 1000px;
    }

    .form-card {
      background: #ffffff;
      border-radius: 20px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.05);
      padding: 40px;
      position: relative;
    }

    .top-line-container {
      position: absolute;
      top: 30px;
      left: 40px;
      right: 40px;
      height: 6px;
      display: flex;
      align-items: center;
    }
    .line-left, .line-right {
      flex: 1;
      height: 4px;
      background: #6366f1;
      border-radius: 4px;
    }
    .line-notch {
      width: 80px;
      height: 6px;
      background: #6366f1;
      border-radius: 6px;
      margin: 0 -4px;
      transform: translateY(-2px);
    }

    .premium-form {
      margin-top: 50px;
    }

    .grid-2-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px 40px;
      margin-bottom: 40px;
    }

    .field-wrapper {
      display: flex;
      gap: 16px;
      align-items: flex-start;
    }

    .icon-box {
      width: 52px;
      height: 52px;
      background: #f5f3ff;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      color: #7c3aed;
      flex-shrink: 0;
    }

    .input-content {
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    .input-content label {
      font-size: 13px;
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 8px;
    }

    .input-content input, .input-content select {
      height: 48px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 0 16px;
      font-size: 14px;
      color: #334155;
      outline: none;
      transition: all 0.2s;
      font-family: 'Inter', sans-serif;
      box-sizing: border-box;
      width: 100%;
    }

    .input-content input::placeholder {
      color: #94a3b8;
    }

    .input-content input:focus, .input-content select:focus {
      border-color: #6366f1;
      box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1);
    }

    .input-content select {
      appearance: none;
      background-image: url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e");
      background-repeat: no-repeat;
      background-position: right 12px center;
      background-size: 16px;
      padding-right: 40px;
    }

    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 16px;
      margin-top: 20px;
    }

    .btn-cancel {
      height: 44px;
      padding: 0 24px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      color: #475569;
      cursor: pointer;
      transition: all 0.2s;
    }
    .btn-cancel:hover {
      background: #f8fafc;
      border-color: #94a3b8;
    }

    .btn-submit {
      height: 44px;
      padding: 0 24px;
      background: linear-gradient(to right, #7c3aed, #3b82f6);
      border: none;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      color: #ffffff;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      transition: all 0.2s;
      box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
    }
    .btn-submit:hover:not(:disabled) {
      opacity: 0.9;
      transform: translateY(-1px);
      box-shadow: 0 6px 15px rgba(99, 102, 241, 0.4);
    }
    .btn-submit:disabled {
      background: #94a3b8;
      box-shadow: none;
      cursor: not-allowed;
    }

    @media (max-width: 768px) {
      .grid-2-col {
        grid-template-columns: 1fr;
      }
      .form-card {
        padding: 24px;
      }
      .top-line-container {
        left: 24px;
        right: 24px;
      }
    }
  `]
})
export class LoanApplicationComponent implements OnInit {
  loanForm: FormGroup;
  policies: LoanPolicy[] = [];

  constructor(
    private fb: FormBuilder,
    private loanService: LoanService,
    private snackBar: MatSnackBar
  ) {
    this.loanForm = this.fb.group({
      policyId: ['', Validators.required],
      amount: ['', [Validators.required, Validators.min(1)]],
      tenureMonths: ['', [Validators.required, Validators.min(1)]],
      reason: ['', Validators.required]
    });
  }

  ngOnInit() {
    this.loanService.getPolicies().subscribe((res: any) => this.policies = res);
  }

  onSubmit() {
    if (this.loanForm.valid) {
      this.loanService.applyForLoan(this.loanForm.value).subscribe({
        next: () => {
          this.snackBar.open('Loan application submitted successfully', 'Close', { duration: 3000 });
          this.loanForm.reset();
        },
        error: (err) => {
          this.snackBar.open(err.error?.message || 'Failed to submit loan application', 'Close', { duration: 3000 });
        }
      });
    }
  }
}
