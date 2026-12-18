import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

import { ChangeDetectorRef } from '@angular/core';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-admin-tax-compliance',
  standalone: true,
  imports: [CommonModule, FormsModule, PageHeaderComponent],
  template: `
    <div class="admin-tax-container">
      <app-page-header
        title="Admin Tax Compliance Dashboard"
        icon="account_balance"
        [breadcrumbs]="[{ label: 'Home', route: '/', icon: 'home' }, { label: 'Tax Compliance' }]">
      </app-page-header>

      <ul class="nav-tabs">
        <li><a [class.active]="activeTab === 'declarations'" (click)="activeTab = 'declarations'">Tax Declarations</a></li>
        <li><a [class.active]="activeTab === 'form24q'" (click)="activeTab = 'form24q'">TDS & Form 24Q</a></li>
      </ul>
      
      <div *ngIf="activeTab === 'declarations'">
        <div class="form-group">
          <label for="fySelect">Financial Year:</label>
          <select id="fySelect" [(ngModel)]="selectedFY" (change)="loadAllDeclarations()" class="form-control" style="max-width: 200px;">
            <option value="2024-2025">2024-2025</option>
            <option value="2025-2026">2025-2026</option>
            <option value="2026-2027">2026-2027</option>
          </select>
        </div>

        <div class="table-responsive">
          <table class="table">
            <thead>
              <tr>
                <th>Employee Code</th>
                <th>Name</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let dec of declarations">
                <td>{{ dec.employee_code }}</td>
                <td>{{ dec.first_name }} {{ dec.last_name }}</td>
                <td>
                  <span class="badge" [ngClass]="dec.status === 'approved' ? 'badge-success' : (dec.status === 'draft' ? 'badge-warning' : 'badge-secondary')">
                    {{ dec.status | titlecase }}
                  </span>
                </td>
                <td>
                  <button class="btn btn-sm btn-outline-primary" (click)="viewDetails(dec)">View Details</button>
                </td>
              </tr>
              <tr *ngIf="declarations.length === 0">
                <td colspan="4" class="text-center">No declarations found for this financial year.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Details View -->
        <div *ngIf="selectedDeclaration" class="details-card">
          <h3>Declaration Details for {{ selectedDeclaration.first_name }} {{ selectedDeclaration.last_name }}</h3>
          
          <div class="regime-banner">
            <strong>Selected Tax Regime:</strong> 
            <span class="badge bg-primary">{{ selectedDeclaration.regime === 'old' ? 'Old Regime' : 'New Regime (Default)' | titlecase }}</span>
          </div>

          <div class="details-grid">
            
            <!-- 80C -->
            <div class="detail-box" [class.dimmed]="(selectedDeclaration.regime || 'new') === 'new'">
              <h4>80C (PF, LIC, etc.)</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsed80c" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value">₹{{ item.value | number }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.section_80c[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsed80c.length === 0" class="empty-state">No declarations</li>
              </ul>
              <!-- Legacy / General Section Proof -->
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.section_80c?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.section_80c.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.section_80c.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- 80D -->
            <div class="detail-box" [class.dimmed]="(selectedDeclaration.regime || 'new') === 'new'">
              <h4>80D (Medical Insurance)</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsed80d" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value">₹{{ item.value | number }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.section_80d[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsed80d.length === 0" class="empty-state">No declarations</li>
              </ul>
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.section_80d?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.section_80d.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.section_80d.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- HRA -->
            <div class="detail-box" [class.dimmed]="(selectedDeclaration.regime || 'new') === 'new'">
              <h4>HRA Details</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsedHra" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value" *ngIf="item.isBoolean">{{ item.value ? 'Yes' : 'No' }}</span>
                    <span class="value" *ngIf="!item.isBoolean && item.label !== 'Landlord Name' && item.label !== 'Landlord PAN'">₹{{ item.value | number }}</span>
                    <span class="value" *ngIf="!item.isBoolean && (item.label === 'Landlord Name' || item.label === 'Landlord PAN')">{{ item.value }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.hra_details[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsedHra.length === 0" class="empty-state">No declarations</li>
              </ul>
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.hra_details?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.hra_details.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.hra_details.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- 80CCD -->
            <div class="detail-box" [class.dimmed]="(selectedDeclaration.regime || 'new') === 'new'">
              <h4>80CCD (NPS)</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsed80ccd" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value">₹{{ item.value | number }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.section_80ccd[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsed80ccd.length === 0" class="empty-state">No declarations</li>
              </ul>
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.section_80ccd?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.section_80ccd.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.section_80ccd.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- Home Loan -->
            <div class="detail-box" [class.dimmed]="(selectedDeclaration.regime || 'new') === 'new'">
              <h4>Home Loan (Section 24b)</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsedHomeLoan" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value" *ngIf="item.label === 'Property Type' || item.label === 'Lender Name' || item.label === 'Lender PAN'">{{ item.value | titlecase }}</span>
                    <span class="value" *ngIf="item.label !== 'Property Type' && item.label !== 'Lender Name' && item.label !== 'Lender PAN'">₹{{ item.value | number }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.home_loan[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsedHomeLoan.length === 0" class="empty-state">No declarations</li>
              </ul>
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.home_loan?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.home_loan.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.home_loan.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- LTA Details -->
            <div class="detail-box" [class.dimmed]="(selectedDeclaration.regime || 'new') === 'new'">
              <h4>LTA Details</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsedLta" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value" *ngIf="item.label === 'Amount Claimed'">₹{{ item.value | number }}</span>
                    <span class="value" *ngIf="item.label !== 'Amount Claimed'">{{ item.value }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.lta_details[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsedLta.length === 0" class="empty-state">No declarations</li>
              </ul>
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.lta_details?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.lta_details.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.lta_details.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- Other Deductions -->
            <div class="detail-box" [class.dimmed]="(selectedDeclaration.regime || 'new') === 'new'">
              <h4>Other Deductions</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsedOtherDeductions" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value" *ngIf="item.label === 'Donation Type (80G)'">{{ item.value }}%</span>
                    <span class="value" *ngIf="item.label !== 'Donation Type (80G)'">₹{{ item.value | number }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.other_deductions[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsedOtherDeductions.length === 0" class="empty-state">No declarations</li>
              </ul>
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.other_deductions?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.other_deductions.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.other_deductions.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- Other Income -->
            <div class="detail-box">
              <h4>Other Income</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsedOtherIncome" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value">₹{{ item.value | number }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.other_income[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsedOtherIncome.length === 0" class="empty-state">No declarations</li>
              </ul>
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.other_income?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.other_income.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.other_income.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <!-- Previous Employment -->
            <div class="detail-box">
              <h4>Previous Employment</h4>
              <ul class="clean-list">
                <li *ngFor="let item of parsedPreviousEmployment" class="flex-column align-items-stretch">
                  <div class="d-flex justify-content-between align-items-center w-100">
                    <span class="label">{{ item.label }}</span>
                    <span class="value" *ngIf="item.label === 'Employer Name'">{{ item.value }}</span>
                    <span class="value" *ngIf="item.label !== 'Employer Name'">₹{{ item.value | number }}</span>
                  </div>
                  <div class="d-flex justify-content-between align-items-center mt-2 pt-2 border-top" *ngIf="item.proof_url">
                    <button class="btn btn-sm btn-outline-primary py-1 px-2" (click)="viewDocument(item.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.previous_employment[item.key + '_verification_status']">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </li>
                <li *ngIf="parsedPreviousEmployment.length === 0" class="empty-state">No declarations</li>
              </ul>
              <div class="proof-section mt-3 pt-3" *ngIf="selectedDeclaration.previous_employment?.proof_url" style="border-top: 1px dashed #cbd5e1;">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="text-secondary small fw-bold">General Section Proof</span>
                  <div>
                    <button class="btn btn-sm btn-outline-primary me-2" (click)="viewDocument(selectedDeclaration.previous_employment.proof_id)">👁️ View Proof</button>
                    <select class="form-select form-select-sm d-inline-block w-auto" style="min-width: 100px;" [(ngModel)]="selectedDeclaration.previous_employment.verification_status">
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div *ngIf="(selectedDeclaration.regime || 'new') === 'new'" class="alert alert-warning mt-3" style="border-radius: 8px;">
            <strong>Note:</strong> Under the New Tax Regime, Chapter VI-A deductions (80C, 80D, 80CCD, etc.), HRA exemptions, LTA, and Home Loan interest are not applicable and will be ignored during TDS calculation.
          </div>

          <div class="actions">
            <button class="btn btn-primary" style="flex: 1;" (click)="approveAllProofs()">Approve All Pending</button>
            <button class="btn btn-success" style="flex: 1;" (click)="saveSectionStatusesAndApprove()">Save & Approve Final</button>
            <button class="btn btn-warning" style="flex: 1;" (click)="sendBackToEmployee()">Send Back</button>
            <button class="btn btn-secondary" style="flex: 1;" (click)="closeDetails()">Close</button>
          </div>
        </div>
      </div>

      <div *ngIf="activeTab === 'form24q'" class="mt-4">
        
        <div class="row g-4">
          <!-- Form 24Q Export Card -->
          <div class="col-lg-6 col-md-12">
            <div class="card shadow-sm border-0 h-100" style="border-radius: 12px; background-color: #f8f9fa;">
              <div class="card-body p-4">
                <div class="d-flex align-items-center mb-3">
                  <span class="material-icons text-primary me-2" style="font-size: 28px;">description</span>
                  <h4 class="card-title mb-0 fw-bold">Export Form 24Q</h4>
                </div>
                <p class="text-muted small mb-4">Generate statutory Form 24Q data for the selected quarter to file with the Income Tax Department (TRACES).</p>
                
                <div class="mb-3">
                  <label class="form-label fw-semibold">Financial Year</label>
                  <select [(ngModel)]="selectedFY" class="form-select form-select-lg shadow-none">
                    <option value="2024-2025">2024-2025</option>
                    <option value="2025-2026">2025-2026</option>
                    <option value="2026-2027">2026-2027</option>
                  </select>
                </div>
                
                <div class="mb-4">
                  <label class="form-label fw-semibold">Quarter</label>
                  <select [(ngModel)]="selectedQuarter" class="form-select form-select-lg shadow-none">
                    <option value="Q1">Quarter 1 (Apr - Jun)</option>
                    <option value="Q2">Quarter 2 (Jul - Sep)</option>
                    <option value="Q3">Quarter 3 (Oct - Dec)</option>
                    <option value="Q4">Quarter 4 (Jan - Mar)</option>
                  </select>
                </div>

                <div class="mt-auto pt-2">
                  <button class="btn btn-primary btn-lg w-100 d-flex align-items-center justify-content-center" (click)="export24Q()">
                    <span class="material-icons me-2" style="font-size: 20px;">download</span> Export 24Q Data (CSV)
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Monthly TDS Report Card -->
          <div class="col-lg-6 col-md-12">
            <div class="card shadow-sm border-0 h-100" style="border-radius: 12px; background-color: #f8f9fa;">
              <div class="card-body p-4">
                <div class="d-flex align-items-center mb-3">
                  <span class="material-icons text-success me-2" style="font-size: 28px;">receipt_long</span>
                  <h4 class="card-title mb-0 fw-bold">Monthly TDS (ITNS 281)</h4>
                </div>
                <p class="text-muted small mb-4">Generate a summary of employees who had TDS deducted this month to easily pay the ITNS 281 challan online.</p>
                
                <div class="row">
                  <div class="col-6 mb-4">
                    <label class="form-label fw-semibold">Year</label>
                    <select [(ngModel)]="selectedMonthlyYear" class="form-select form-select-lg shadow-none">
                      <option value="2025">2025</option>
                      <option value="2026">2026</option>
                      <option value="2027">2027</option>
                    </select>
                  </div>
                  
                  <div class="col-6 mb-4">
                    <label class="form-label fw-semibold">Month</label>
                    <select [(ngModel)]="selectedMonthlyMonth" class="form-select form-select-lg shadow-none">
                      <option value="1">January</option>
                      <option value="2">February</option>
                      <option value="3">March</option>
                      <option value="4">April</option>
                      <option value="5">May</option>
                      <option value="6">June</option>
                      <option value="7">July</option>
                      <option value="8">August</option>
                      <option value="9">September</option>
                      <option value="10">October</option>
                      <option value="11">November</option>
                      <option value="12">December</option>
                    </select>
                  </div>
                </div>

                <div class="mt-auto pt-2">
                  <button class="btn btn-success btn-lg w-100 d-flex align-items-center justify-content-center" (click)="exportMonthlyTDS()">
                    <span class="material-icons me-2" style="font-size: 20px;">download</span> Export Monthly TDS
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Form 16 Upload Card -->
        <div class="row mt-4">
          <div class="col-12">
            <div class="card shadow-sm border-0" style="border-radius: 12px; background-color: #eef2ff;">
              <div class="card-body p-4">
                <div class="d-flex align-items-center mb-3">
                  <span class="material-icons text-indigo me-2" style="font-size: 28px; color: #4f46e5;">upload_file</span>
                  <h4 class="card-title mb-0 fw-bold" style="color: #312e81;">Upload Official Form 16 Part A</h4>
                </div>
                <p class="text-muted small mb-4">Upload the digitally signed Form 16 Part A downloaded from TRACES. The system will merge it with our generated Part B automatically.</p>
                
                <div class="row g-3 align-items-end">
                  <div class="col-md-5">
                    <label class="form-label fw-semibold">Select Employee</label>
                    <select [(ngModel)]="uploadEmployeeId" class="form-select form-select-lg shadow-none">
                      <option value="">Select Employee...</option>
                      <option *ngFor="let emp of allEmployees" [value]="emp.id">{{emp.first_name}} {{emp.last_name}} ({{emp.employee_code}})</option>
                    </select>
                  </div>
                  
                  <div class="col-md-5">
                    <label class="form-label fw-semibold">Form 16 Part A PDF Document</label>
                    <input type="file" (change)="onFileSelected($event)" accept="application/pdf" class="form-control form-control-lg shadow-none bg-white">
                  </div>

                  <div class="col-md-2">
                    <button class="btn btn-primary btn-lg w-100 d-flex align-items-center justify-content-center" 
                            style="background-color: #4f46e5; border-color: #4f46e5;"
                            (click)="uploadForm16()" [disabled]="!uploadEmployeeId || !selectedFile || isUploading">
                      <span class="material-icons me-2" style="font-size: 20px;">{{ isUploading ? 'sync' : 'cloud_upload' }}</span>
                      {{ isUploading ? 'Uploading...' : 'Upload' }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .admin-tax-container { padding: 2rem; background: var(--card-bg); border-radius: var(--radius-xl); font-family: 'Inter', sans-serif; box-shadow: var(--shadow-sm); border: 1px solid var(--border-color); }
    h2 { color: var(--text-main); font-weight: 700; margin-bottom: 0.5rem; }
    p { color: var(--text-muted); margin-bottom: 2rem; }
    
    .nav-tabs { display: flex; list-style: none; padding: 0; margin-bottom: 2.5rem; border-bottom: 2px solid var(--border-color); }
    .nav-tabs li { margin-right: 2rem; }
    .nav-tabs li a { padding: 0.75rem 0; cursor: pointer; color: var(--text-muted); text-decoration: none; display: inline-block; border-bottom: 3px solid transparent; margin-bottom: -2px; font-weight: 500; font-size: 1.05rem; transition: var(--transition-fast); }
    .nav-tabs li a:hover { color: var(--text-main); }
    .nav-tabs li a.active { color: var(--primary-color); border-bottom: 3px solid var(--primary-color); font-weight: 600; }
    
    .form-group label { font-weight: 600; color: var(--text-main); margin-bottom: 0.5rem; display: block; }
    .form-control { border-radius: var(--radius-md); border: 1px solid var(--border-color); padding: 0.6rem 1rem; box-shadow: var(--shadow-sm); transition: var(--transition-fast); }
    .form-control:focus { border-color: var(--primary-color); outline: none; box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.2); }
    
    .table-responsive { background: var(--card-bg); border-radius: var(--radius-xl); box-shadow: var(--shadow-md); overflow: hidden; margin-top: 1.5rem; border: 1px solid var(--border-color); }
    .table { width: 100%; border-collapse: collapse; margin-bottom: 0; }
    .table th, .table td { padding: 1.25rem 1rem; text-align: left; vertical-align: middle; }
    .table th { background-color: #f8fafc; color: var(--text-muted); font-weight: 600; text-transform: uppercase; font-size: 15px !important; letter-spacing: 0.05em; border-bottom: 2px solid var(--border-color); }
    .table td { border-bottom: 1px solid var(--border-color); color: var(--text-main); font-size: 0.95rem; }
    .table tbody tr:hover { background-color: #f8fafc; }
    .table tbody tr:last-child td { border-bottom: none; }
    
    .badge { padding: 0.5em 1em; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
    .badge-primary { background-color: #eff6ff !important; color: #1d4ed8 !important; border: 1px solid #bfdbfe; }
    .badge-success { background-color: #ecfdf5 !important; color: #047857 !important; border: 1px solid #a7f3d0; }
    .badge-warning { background-color: #fffbeb !important; color: #b45309 !important; border: 1px solid #fde68a; }
    .badge-secondary { background-color: #f1f5f9 !important; color: #475569 !important; border: 1px solid #cbd5e1; }
    
    .btn-sm { padding: 0.4rem 0.8rem; font-size: 0.875rem; border-radius: var(--radius-md); cursor: pointer; font-weight: 500; transition: var(--transition-fast); }
    .btn-outline-primary { color: var(--primary-color); background-color: transparent; border: 1px solid var(--primary-color); }
    .btn-outline-primary:hover { background-color: var(--primary-color); color: #fff; box-shadow: var(--shadow-sm); }
    
    .details-card { margin-top: 3rem; padding: 2.5rem; background: var(--card-bg); border-radius: var(--radius-xl); box-shadow: var(--shadow-lg); border: 1px solid var(--border-color); animation: slideUp 0.3s ease-out; }
    @keyframes slideUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
    
    .details-card h3 { color: var(--text-main); font-weight: 700; margin-bottom: 1.5rem; font-size: 1.5rem; }
    
    .regime-banner { margin-bottom: 2rem; padding: 1.25rem 1.5rem; background: #f8fafc; border-radius: var(--radius-md); border-left: 4px solid var(--primary-color); display: flex; align-items: center; gap: 1rem; }
    .regime-banner strong { color: var(--text-main); font-size: 1.05rem; }
    .regime-banner .badge { font-size: 15px !important; padding: 0.5em 1.2em; }
    
    .details-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 1.5rem; }
    .detail-box { background: var(--card-bg); padding: 1.75rem; border-radius: var(--radius-xl); border: 1px solid var(--border-color); box-shadow: var(--shadow-sm); transition: transform 0.2s, box-shadow 0.2s; }
    .detail-box:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); }
    .detail-box h4 { margin-top: 0; color: var(--text-main); border-bottom: 2px solid var(--border-color); padding-bottom: 0.75rem; margin-bottom: 1.25rem; font-size: 1.15rem; font-weight: 600; display: flex; align-items: center; gap: 0.5rem; }
    .detail-box h4::before { content: ''; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background-color: var(--primary-color); }
    .detail-box.dimmed { opacity: 0.5; pointer-events: none; filter: grayscale(40%); }
    
    .clean-list { list-style: none; padding: 0; margin: 0; }
    .clean-list li { display: flex; justify-content: space-between; align-items: center; padding: 0.75rem 0; border-bottom: 1px dashed var(--border-color); }
    .clean-list li:last-child { border-bottom: none; padding-bottom: 0; }
    .clean-list li:first-child { padding-top: 0; }
    .label { color: var(--text-muted); font-weight: 500; font-size: 0.95rem; }
    .value { font-weight: 700; color: var(--text-main); font-size: 0.95rem; text-align: right; }
    .empty-state { color: #94a3b8 !important; font-style: italic; justify-content: center !important; background: #f8fafc; padding: 1rem !important; border-radius: 8px; border: 1px dashed #cbd5e1 !important; }
    
    .alert-warning { background-color: #fffbeb; color: #92400e; border: 1px solid #fde68a; padding: 1.25rem; border-radius: var(--radius-md); margin-top: 2rem; display: flex; align-items: flex-start; gap: 0.75rem; }
    
    .actions { margin-top: 2.5rem; padding-top: 2rem; border-top: 1px solid var(--border-color); display: flex; gap: 1rem; }
    .btn { font-weight: 600; padding: 0.6rem 1.5rem; border-radius: var(--radius-md); transition: var(--transition-fast); border: none; cursor: pointer; }
    .btn-success { background-color: var(--success); color: white; }
    .btn-success:hover { background-color: #059669; box-shadow: var(--shadow-sm); }
    .btn-warning { background-color: var(--warning); color: white; }
    .btn-warning:hover { background-color: #d97706; box-shadow: var(--shadow-sm); }
    .btn-secondary { background-color: #64748b; color: white; }
    .btn-secondary:hover { background-color: #475569; }
    
    /* Form 24Q specific styles */
    .card { border-radius: var(--radius-xl) !important; border: 1px solid var(--border-color) !important; box-shadow: var(--shadow-md) !important; overflow: hidden; background: var(--card-bg) !important; }
    .card-body { padding: 2rem !important; }
  `]
})
export class AdminTaxComplianceComponent implements OnInit {
  activeTab = 'declarations';
  selectedFY = '2026-2027';
  selectedQuarter = 'Q1';
  declarations: any[] = [];
  selectedDeclaration: any = null;

  // Upload Form 16 state
  uploadEmployeeId: string = '';
  selectedFile: File | null = null;
  
  selectedMonthlyYear: string = '2026';
  selectedMonthlyMonth: string = '7';
  isUploading: boolean = false;

  // Parsed display arrays
  parsed80c: any[] = [];
  parsed80d: any[] = [];
  parsedHra: any[] = [];
  parsed80ccd: any[] = [];
  parsedHomeLoan: any[] = [];
  parsedOtherIncome: any[] = [];
  parsedPreviousEmployment: any[] = [];
  parsedLta: any[] = [];
  parsedOtherDeductions: any[] = [];
  allEmployees: any[] = [];

  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  
  ngOnInit() {
    this.loadAllDeclarations();
    this.loadAllEmployees();
  }

  loadAllEmployees() {
    this.http.get<any>(`${environment.apiBaseUrl}/employees?limit=1000`).subscribe({
      next: (res) => {
        if (res.success) {
          this.allEmployees = res.data.employees || res.data || [];
        }
      },
      error: (err) => console.error('Failed to fetch employees', err)
    });
  }

  loadAllDeclarations() {
    const url = `${environment.apiBaseUrl}/tax/declarations/all?financialYear=${this.selectedFY}&_t=${new Date().getTime()}`;
    this.http.get<any>(url).subscribe({
      next: (res) => {
        if (res.success) {
          this.declarations = res.data || [];
          this.cdr.detectChanges(); 
        }
      },
      error: (err) => console.error('Failed to fetch admin tax declarations', err)
    });
  }

  viewDetails(dec: any) {
    const parsedDec = { ...dec };
    const sectionKeys = [
      'section_80c', 'section_80d', 'hra_details', 'section_80ccd', 
      'home_loan', 'other_income', 'previous_employment', 'lta_details', 'other_deductions'
    ];
    sectionKeys.forEach(key => {
       if (typeof parsedDec[key] === 'string') {
           try { parsedDec[key] = JSON.parse(parsedDec[key]); } catch (e) { parsedDec[key] = {}; }
       }
       if (!parsedDec[key]) parsedDec[key] = {};
    });
    this.selectedDeclaration = parsedDec;

    this.parsed80c = this.parseSection(parsedDec.section_80c, { 
      pf: 'Provident Fund (PF)', 
      vpf: 'Voluntary PF (VPF)', 
      ppf: 'Public Provident Fund (PPF)', 
      lic: 'Life Insurance (LIC)',
      elss: 'ELSS Mutual Funds',
      nsc: 'National Savings Certificate (NSC)',
      taxSaverFd: 'Tax Saver FD (5 Yrs)',
      sukanyaSamriddhi: 'Sukanya Samriddhi Yojana',
      tuitionFees: 'Tuition Fees',
      homeLoanPrincipal: 'Home Loan Principal'
    });
    
    this.parsed80d = this.parseSection(parsedDec.section_80d, { 
      selfAndFamily: 'Self & Family', 
      parentsUnder60: 'Parents (< 60 Yrs)',
      parentsOver60: 'Parents (> 60 Yrs)',
      preventiveCheckup: 'Preventive Health Checkup'
    });
    
    this.parsedHra = this.parseSection(parsedDec.hra_details, { 
      rentPaid: 'Annual Rent Paid', 
      isMetro: 'Lives in Metro City',
      landlordName: 'Landlord Name',
      landlordPan: 'Landlord PAN'
    });
    
    this.parsed80ccd = this.parseSection(parsedDec.section_80ccd, { 
      npsEmployee: 'NPS Employee (80CCD 1)',
      npsAdditional: 'NPS Additional (80CCD 1B)'
    });
    
    this.parsedHomeLoan = this.parseSection(parsedDec.home_loan, { 
      type: 'Property Type', 
      interest: 'Annual Interest Paid',
      lenderName: 'Lender Name',
      lenderPan: 'Lender PAN'
    });
    
    this.parsedOtherIncome = this.parseSection(parsedDec.other_income, { 
      savingsInterest: 'Savings Account Interest',
      fdInterest: 'FD Interest',
      rentalIncome: 'Rental Income',
      capitalGains: 'Capital Gains',
      other: 'Other Income'
    });
    
    this.parsedPreviousEmployment = this.parseSection(parsedDec.previous_employment, { 
      employerName: 'Employer Name',
      grossSalary: 'Gross Salary', 
      tds: 'TDS Deducted' 
    });
    
    this.parsedLta = this.parseSection(parsedDec.lta_details, {
      journeyDate: 'Journey Date',
      fromTo: 'From - To',
      amountClaimed: 'Amount Claimed'
    });
    
    this.parsedOtherDeductions = this.parseSection(parsedDec.other_deductions, {
      section80E: 'Education Loan Interest (80E)',
      section80GAmount: 'Donation Amount (80G)',
      section80G: 'Donation (80G)',
      section80G_type: 'Donation Type (80G)',
      section80TTA: 'Savings Interest Deduction (80TTA)',
      section80TTB: 'Senior Citizen Savings Interest (80TTB)',
      section80U: 'Disability Deduction (80U)',
      section80DD: 'Dependent Disability (80DD)',
      section80DDB: 'Specific Diseases (80DDB)'
    });
  }

  closeDetails() {
    this.selectedDeclaration = null;
  }

  private parseSection(data: any, keyMap: any): any[] {
    if (!data) return [];
    return Object.keys(data)
      .filter(key => key !== 'proof_url' && key !== 'proof_id' && key !== 'verification_status' && !key.endsWith('_proof_url') && !key.endsWith('_proof_id') && !key.endsWith('_verification_status'))
      .map(key => ({
        key: key,
        label: keyMap[key] || key,
        value: data[key],
        isBoolean: typeof data[key] === 'boolean',
        proof_url: data[`${key}_proof_url`],
        proof_id: data[`${key}_proof_id`],
        verification_status: data[`${key}_verification_status`] || 'pending'
      }));
  }

  viewDocument(docId: string) {
    if (docId) {
      this.http.get(`${environment.apiBaseUrl}/dms/download/${docId}`, { responseType: 'blob' })
        .subscribe({
          next: (blob) => {
            const url = window.URL.createObjectURL(blob);
            window.open(url, '_blank');
            // Clean up the URL after a delay
            setTimeout(() => window.URL.revokeObjectURL(url), 10000);
          },
          error: (err) => alert('Failed to open document. You may not have permission.')
        });
    }
  }

  approveAllProofs() {
    if (!this.selectedDeclaration) return;
    const sectionKeys = [
      'section_80c', 'section_80d', 'hra_details', 'section_80ccd', 
      'home_loan', 'other_income', 'previous_employment', 'lta_details', 'other_deductions'
    ];
    sectionKeys.forEach(key => {
       const section = this.selectedDeclaration[key];
       if (section) {
         Object.keys(section).forEach(field => {
           if (field.endsWith('_verification_status') && section[field] === 'pending') {
             section[field] = 'verified';
           }
         });
         // Backwards compatibility for general proof
         if (section.proof_url && section.verification_status === 'pending') {
           section.verification_status = 'verified';
         }
       }
    });
  }

  saveSectionStatusesAndApprove() {
    this.saveSectionsData(() => {
      this.updateStatus(this.selectedDeclaration.id, 'approved');
    });
  }

  sendBackToEmployee() {
    this.saveSectionsData(() => {
      this.updateStatus(this.selectedDeclaration.id, 'rejected'); // 'draft' might be better but rejected highlights it.
    });
  }

  private saveSectionsData(callback: () => void) {
    const id = this.selectedDeclaration.id;
    const url = `${environment.apiBaseUrl}/tax/declarations/${id}/sections`;
    const payload = {
      section80c: this.selectedDeclaration.section_80c,
      section80d: this.selectedDeclaration.section_80d,
      hraDetails: this.selectedDeclaration.hra_details,
      section80ccd: this.selectedDeclaration.section_80ccd,
      homeLoan: this.selectedDeclaration.home_loan,
      otherIncome: this.selectedDeclaration.other_income,
      previousEmployment: this.selectedDeclaration.previous_employment,
      ltaDetails: this.selectedDeclaration.lta_details,
      otherDeductions: this.selectedDeclaration.other_deductions,
    };
    
    this.http.patch<any>(url, payload).subscribe({
      next: (res) => {
        if (res.success) {
           callback();
        }
      },
      error: () => alert('Failed to save proof statuses.')
    });
  }

  updateStatus(id: string, status: string) {
    const url = `${environment.apiBaseUrl}/tax/declarations/${id}/status`;
    this.http.patch<any>(url, { status }).subscribe({
      next: (res) => {
        if (res.success) {
          alert(`Declaration marked as ${status} successfully!`);
          this.selectedDeclaration = null;
          this.loadAllDeclarations(); // Refresh list
        }
      },
      error: (err) => alert('Failed to update status.')
    });
  }

  exportMonthlyTDS() {
    this.http.get(`${environment.apiBaseUrl}/tax/monthly-tds/export`, {
      params: {
        year: String(this.selectedMonthlyYear),
        month: String(this.selectedMonthlyMonth)
      },
      responseType: 'blob'
    }).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `monthly-tds-${this.selectedMonthlyYear}-${this.selectedMonthlyMonth}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => alert('Failed to export Monthly TDS (endpoint may still be a stub).')
    });
  }

  export24Q() {
    this.http.get(`${environment.apiBaseUrl}/tax/24q/export`, {
      params: {
        financialYear: this.selectedFY,
        quarter: String(this.selectedQuarter)
      },
      responseType: 'blob'
    }).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `form-24q-${this.selectedFY}-Q${this.selectedQuarter}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => alert('Failed to export 24Q (endpoint may still be a stub).')
    });
  }

  onFileSelected(event: any) {
    if (event.target.files && event.target.files.length > 0) {
      this.selectedFile = event.target.files[0];
    }
  }

  uploadForm16() {
    if (!this.uploadEmployeeId) {
      alert('Please select an employee.');
      return;
    }
    if (!this.selectedFile) {
      alert('Please select a PDF file.');
      return;
    }

    this.isUploading = true;
    
    // 1. Get Document Types to find "Form 16"
    this.http.get<any>(`${environment.apiBaseUrl}/dms/types`).subscribe({
      next: (res) => {
        let typeId = null;
        if (res.success && res.data) {
          const form16Type = res.data.find((t: any) => t.name === 'Form 16 Part A' || t.name === 'Form 16' || t.name === 'FORM_16');
          if (form16Type) {
            typeId = form16Type.id;
          }
        }
        
        if (!typeId) {
          // Auto-create Form 16 document type if it doesn't exist
          this.http.post<any>(`${environment.apiBaseUrl}/dms/types`, {
            name: 'Form 16 Part A',
            category: 'Tax & Compliance',
            description: 'Statutory Form 16 Part A',
            is_mandatory: false,
            requires_expiry: false,
            allowed_types: 'pdf'
          }).subscribe({
            next: (createRes) => {
              if (createRes.success && createRes.data) {
                this.performUpload(createRes.data.id);
              } else {
                alert('Failed to auto-create Form 16 document type.');
                this.isUploading = false;
              }
            },
            error: () => {
              alert('Failed to auto-create Form 16 document type. Please ensure it is created in DMS Settings.');
              this.isUploading = false;
            }
          });
          return;
        }

        this.performUpload(typeId);
      },
      error: () => {
        this.isUploading = false;
        alert('Failed to fetch document types.');
      }
    });
  }

  private performUpload(typeId: number) {
    const formData = new FormData();
    formData.append('document', this.selectedFile as Blob);
    formData.append('employee_id', this.uploadEmployeeId);
    formData.append('document_type_id', typeId.toString());

    this.http.post<any>(`${environment.apiBaseUrl}/dms/upload`, formData).subscribe({
      next: (uploadRes) => {
        this.isUploading = false;
        if (uploadRes.success) {
          alert('Official Form 16 Part A uploaded successfully!');
          this.selectedFile = null;
          // Clear input if needed, can't directly here without a ViewChild but that's fine
        }
      },
      error: (err) => {
        this.isUploading = false;
        alert('Failed to upload Part A document.');
      }
    });
  }
}

