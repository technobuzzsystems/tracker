import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { TaxService, TaxDeclaration } from '../../services/tax.service';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-form16',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="container-fluid py-4 form16-wrapper">
      <div class="card shadow-sm border-0 mb-4 bg-primary text-white">
        <div class="card-body p-4">
          <h2 class="fw-bold mb-1 text-white">Tax & Compliance Hub</h2>
          <p class="mb-0 text-white-50">Manage your Form 16 documents and submit tax declarations seamlessly.</p>
        </div>
      </div>
      
      <!-- Proof Phase Alert Banner -->
      <div class="row mb-4">
        <div class="col-12">
          <div *ngIf="isProofPhase" class="alert alert-warning border-warning border-start border-5 shadow-sm d-flex align-items-center" role="alert">
            <span class="fs-4 me-3">⚠️</span>
            <div>
              <h5 class="alert-heading mb-1 fw-bold text-dark">Proof Submission Phase Active!</h5>
              <p class="mb-0 text-dark">Only amounts with <strong>Verified</strong> proofs will be considered for final TDS calculation. Unapproved amounts will be ignored.</p>
            </div>
          </div>
          <div *ngIf="!isProofPhase" class="alert alert-info border-info border-start border-5 shadow-sm d-flex align-items-center" role="alert">
            <span class="fs-4 me-3">ℹ️</span>
            <div>
              <h5 class="alert-heading mb-1 fw-bold text-dark">Declaration Phase Active</h5>
              <p class="mb-0 text-dark">TDS is currently being calculated based on your declared amounts. Please ensure you upload proofs before January.</p>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-4">
        <!-- History Section -->
        <div class="col-12">
          <div class="card shadow-sm border-0">
            <div class="card-header bg-white border-bottom py-3">
              <h3 class="h5 mb-0 fw-bold text-dark"><span class="me-2">📄</span> Form 16 History</h3>
            </div>
            <div class="card-body p-0 table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead class="table-light text-uppercase small text-muted">
                  <tr>
                    <th class="ps-4">Financial Year</th>
                    <th>Status</th>
                    <th>Generated On</th>
                    <th class="pe-4 text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let year of availableYears">
                    <td class="ps-4 fw-bold">{{ year.fy }}</td>
                    <td><span class="badge bg-success bg-opacity-10 text-success px-3 py-2 rounded-pill border border-success-subtle">Available</span></td>
                    <td class="text-muted">{{ year.date }}</td>
                    <td class="pe-4 text-end">
                      <button class="btn btn-primary btn-sm me-2" (click)="downloadOfficial(year.fy)">Official Form 16</button>
                      <button class="btn btn-outline-secondary btn-sm" (click)="downloadSummary(year.fy)">Tax Summary</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Declarations Section -->
        <div class="col-12">
          <div class="card shadow-sm border-0">
            <div class="card-header bg-white border-bottom py-3">
              <h3 class="h5 mb-0 fw-bold text-dark"><span class="me-2">💼</span> Submit Tax Declarations</h3>
            </div>
            
            <div class="card-body p-4">
              <div class="mb-4 bg-light p-3 rounded border">
                <label for="fySelect" class="form-label fw-semibold text-secondary">Financial Year</label>
                <select id="fySelect" [(ngModel)]="selectedFY" (change)="loadDeclarations()" class="form-select form-select-lg shadow-none w-auto">
                  <option value="2024-2025">2024-2025</option>
                  <option value="2025-2026">2025-2026</option>
                  <option value="2026-2027">2026-2027</option>
                </select>
              </div>

              <form (ngSubmit)="saveDeclarations()" #taxForm="ngForm">
                <fieldset [disabled]="declaration.status === 'submitted' || declaration.status === 'approved'">
                <div class="mb-4">
                  <label class="form-label fw-semibold text-dark">Tax Regime Selection</label>
                  <select [(ngModel)]="declaration.regime" name="regime" class="form-select form-select-lg shadow-none border-primary">
                    <option value="old">Old Tax Regime (Allows deductions)</option>
                    <option value="new">New Tax Regime (Default, lower rates)</option>
                  </select>
                </div>

                <div class="alert alert-warning border-0 shadow-sm" *ngIf="declaration.regime === 'new'">
                  <div class="d-flex align-items-center">
                    <span class="fs-4 me-3">⚠️</span>
                    <div>
                      <strong>Note:</strong> Under the New Tax Regime, most Chapter VI-A deductions and Home Loan Interest are disabled. Only Other Income and Previous Employment details apply.
                    </div>
                  </div>
                </div>

                <!-- Sections dependent on Old Regime -->
                <div *ngIf="declaration.regime === 'old'">
                  
                  <!-- Section 80C -->
                  <div class="card border-0 bg-light mb-4 shadow-sm">
                    <div class="card-body p-4">
                      <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">Section 80C (Max ₹1,50,000)</h4>
                      <div class="row g-3">
                        <div class="col-md-3 col-sm-6" *ngFor="let f of section80cFields">
                          <label class="form-label text-secondary small fw-bold mb-0">{{ f.label }}</label>
                          <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" [title]="f.hint">{{ f.hint }}</div>
                          <div class="input-group input-group-sm shadow-sm rounded">
                            <input type="number" [(ngModel)]="declaration.section80c[f.key]" [name]="f.key" class="form-control border-end-0" placeholder="0">
                            <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                   [ngClass]="{'btn-success text-white border-success': declaration.section80c[f.key + '_proof_url']}" 
                                   title="Upload Proof">
                              📎
                              <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('section80c', f.key, $event)">
                            </label>
                          </div>
                          <div *ngIf="declaration.section80c[f.key + '_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                            <small class="text-success fw-semibold">✓ Uploaded</small>
                            <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.section80c[f.key + '_verification_status'] | titlecase }}</small>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Section 80D -->
                  <div class="card border-0 bg-light mb-4 shadow-sm">
                    <div class="card-body p-4">
                      <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">Section 80D (Medical)</h4>
                      <div class="row g-3">
                        <div class="col-md-3 col-sm-6" *ngFor="let f of section80dFields">
                          <label class="form-label text-secondary small fw-bold mb-0">{{ f.label }}</label>
                          <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" [title]="f.hint">{{ f.hint }}</div>
                          <div class="input-group input-group-sm shadow-sm rounded">
                            <input type="number" [(ngModel)]="declaration.section80d[f.key]" [name]="f.key" class="form-control border-end-0" placeholder="0">
                            <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                   [ngClass]="{'btn-success text-white border-success': declaration.section80d[f.key + '_proof_url']}" 
                                   title="Upload Proof">
                              📎
                              <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('section80d', f.key, $event)">
                            </label>
                          </div>
                          <div *ngIf="declaration.section80d[f.key + '_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                            <small class="text-success fw-semibold">✓ Uploaded</small>
                            <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.section80d[f.key + '_verification_status'] | titlecase }}</small>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Section 80CCD -->
                  <div class="card border-0 bg-light mb-4 shadow-sm">
                    <div class="card-body p-4">
                      <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">Section 80CCD (NPS)</h4>
                      <div class="row g-3">
                        <div class="col-md-6 col-sm-6" *ngFor="let f of section80ccdFields">
                          <label class="form-label text-secondary small fw-bold mb-0">{{ f.label }}</label>
                          <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" [title]="f.hint">{{ f.hint }}</div>
                          <div class="input-group input-group-sm shadow-sm rounded">
                            <input type="number" [(ngModel)]="declaration.section80ccd[f.key]" [name]="f.key" class="form-control border-end-0" placeholder="0">
                            <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                   [ngClass]="{'btn-success text-white border-success': declaration.section80ccd[f.key + '_proof_url']}" 
                                   title="Upload Proof">
                              📎
                              <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('section80ccd', f.key, $event)">
                            </label>
                          </div>
                          <div *ngIf="declaration.section80ccd[f.key + '_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                            <small class="text-success fw-semibold">✓ Uploaded</small>
                            <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.section80ccd[f.key + '_verification_status'] | titlecase }}</small>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- House Rent Allowance (HRA) -->
                  <div class="card border-0 bg-light mb-4 shadow-sm">
                    <div class="card-body p-4">
                      <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">House Rent Allowance (HRA)</h4>
                      <div class="row g-3 align-items-end">
                        <div class="col-md-3">
                          <label class="form-label text-secondary small fw-bold mb-0">Annual Rent Paid</label>
                          <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" title="Rent receipts (PAN required if >1L)">Rent receipts (PAN if >1L)</div>
                          <div class="input-group input-group-sm shadow-sm rounded">
                            <input type="number" [(ngModel)]="declaration.hraDetails.rentPaid" name="rentPaid" class="form-control border-end-0" placeholder="0">
                            <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                   [ngClass]="{'btn-success text-white border-success': declaration.hraDetails['rentPaid_proof_url']}" 
                                   title="Upload Rent Receipts">
                              📎
                              <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('hraDetails', 'rentPaid', $event)">
                            </label>
                          </div>
                          <div *ngIf="declaration.hraDetails['rentPaid_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                            <small class="text-success fw-semibold">✓ Uploaded</small>
                            <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.hraDetails['rentPaid_verification_status'] | titlecase }}</small>
                          </div>
                        </div>
                        <div class="col-md-3"><label class="form-label text-secondary small fw-bold">Landlord Name</label><input type="text" [(ngModel)]="declaration.hraDetails.landlordName" name="landlordName" class="form-control form-control-sm shadow-sm" placeholder="Name"></div>
                        <div class="col-md-3"><label class="form-label text-secondary small fw-bold">Landlord PAN</label><input type="text" [(ngModel)]="declaration.hraDetails.landlordPan" name="landlordPan" class="form-control form-control-sm shadow-sm" placeholder="PAN"></div>
                        <div class="col-md-3 pb-1">
                          <div class="form-check">
                            <input class="form-check-input" type="checkbox" [(ngModel)]="declaration.hraDetails.isMetro" name="isMetro" id="isMetroCheck">
                            <label class="form-check-label text-secondary small fw-bold" for="isMetroCheck">Rented in Metro City?</label>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Home Loan -->
                  <div class="card border-0 bg-light mb-4 shadow-sm">
                    <div class="card-body p-4">
                      <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">Home Loan Interest (Section 24b)</h4>
                      <div class="row g-3 align-items-end">
                        <div class="col-md-3"><label class="form-label text-secondary small fw-bold">Property Type</label>
                          <select [(ngModel)]="declaration.homeLoan.type" name="propertyType" class="form-select form-select-sm shadow-sm">
                            <option value="self">Self-Occupied</option>
                            <option value="let-out">Let Out</option>
                          </select>
                        </div>
                        <div class="col-md-3">
                          <label class="form-label text-secondary small fw-bold mb-0">Annual Interest</label>
                          <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" title="Bank Interest Certificate">Bank Interest Certificate</div>
                          <div class="input-group input-group-sm shadow-sm rounded">
                            <input type="number" [(ngModel)]="declaration.homeLoan.interest" name="homeLoanInterest" class="form-control border-end-0" placeholder="0">
                            <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                   [ngClass]="{'btn-success text-white border-success': declaration.homeLoan['interest_proof_url']}" 
                                   title="Upload Interest Cert">
                              📎
                              <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('homeLoan', 'interest', $event)">
                            </label>
                          </div>
                          <div *ngIf="declaration.homeLoan['interest_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                            <small class="text-success fw-semibold">✓ Uploaded</small>
                            <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.homeLoan['interest_verification_status'] | titlecase }}</small>
                          </div>
                        </div>
                        <div class="col-md-3"><label class="form-label text-secondary small fw-bold">Lender Name</label><input type="text" [(ngModel)]="declaration.homeLoan.lenderName" name="lenderName" class="form-control form-control-sm shadow-sm" placeholder="Name"></div>
                        <div class="col-md-3"><label class="form-label text-secondary small fw-bold">Lender PAN</label><input type="text" [(ngModel)]="declaration.homeLoan.lenderPan" name="lenderPan" class="form-control form-control-sm shadow-sm" placeholder="PAN"></div>
                      </div>
                    </div>
                  </div>

                  <!-- LTA Details -->
                  <div class="card border-0 bg-light mb-4 shadow-sm">
                    <div class="card-body p-4">
                      <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">Leave Travel Allowance (LTA)</h4>
                      <div class="row g-3 align-items-end">
                        <div class="col-md-4"><label class="form-label text-secondary small fw-bold">Journey Date</label><input type="date" [(ngModel)]="declaration.ltaDetails.journeyDate" name="ltaJourneyDate" class="form-control form-control-sm shadow-sm"></div>
                        <div class="col-md-4"><label class="form-label text-secondary small fw-bold">From - To</label><input type="text" [(ngModel)]="declaration.ltaDetails.fromTo" name="ltaFromTo" class="form-control form-control-sm shadow-sm" placeholder="e.g. Mumbai - Delhi"></div>
                        <div class="col-md-3">
                          <label class="form-label text-secondary small fw-bold mb-0">Amount Claimed</label>
                          <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" title="Travel Tickets & Bills">Travel Tickets & Bills</div>
                          <div class="input-group input-group-sm shadow-sm rounded">
                            <input type="number" [(ngModel)]="declaration.ltaDetails.amountClaimed" name="ltaAmountClaimed" class="form-control border-end-0" placeholder="0">
                            <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                   [ngClass]="{'btn-success text-white border-success': declaration.ltaDetails['amountClaimed_proof_url']}" 
                                   title="Upload Bills">
                              📎
                              <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('ltaDetails', 'amountClaimed', $event)">
                            </label>
                          </div>
                          <div *ngIf="declaration.ltaDetails['amountClaimed_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                            <small class="text-success fw-semibold">✓ Uploaded</small>
                            <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.ltaDetails['amountClaimed_verification_status'] | titlecase }}</small>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Other Deductions -->
                  <div class="card border-0 bg-light mb-4 shadow-sm">
                    <div class="card-body p-4">
                      <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">Other Deductions</h4>
                      <div class="row g-3 align-items-end">
                        <div class="col-md-3 col-sm-6" *ngFor="let f of otherDeductionsFields">
                          <label class="form-label text-secondary small fw-bold mb-0">{{ f.label }}</label>
                          <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" [title]="f.hint">{{ f.hint }}</div>
                          <div class="input-group input-group-sm shadow-sm rounded" *ngIf="f.key !== 'section80GAmount'">
                            <input type="number" [(ngModel)]="declaration.otherDeductions[f.key]" [name]="f.key" class="form-control border-end-0" placeholder="0">
                            <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                   [ngClass]="{'btn-success text-white border-success': declaration.otherDeductions[f.key + '_proof_url']}" 
                                   title="Upload Proof">
                              📎
                              <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('otherDeductions', f.key, $event)">
                            </label>
                          </div>
                          
                          <div class="input-group input-group-sm shadow-sm rounded" *ngIf="f.key === 'section80GAmount'">
                            <input type="number" [(ngModel)]="declaration.otherDeductions.section80GAmount" name="sec80GAmount" class="form-control border-end-0" placeholder="Amount">
                            <select [(ngModel)]="declaration.otherDeductions.section80G_type" name="sec80GType" class="form-select shadow-none" style="max-width: 80px;">
                              <option value="100">100%</option>
                              <option value="50">50%</option>
                            </select>
                            <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                   [ngClass]="{'btn-success text-white border-success': declaration.otherDeductions['section80GAmount_proof_url']}" 
                                   title="Upload 80G Receipt">
                              📎
                              <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('otherDeductions', 'section80GAmount', $event)">
                            </label>
                          </div>

                          <div *ngIf="declaration.otherDeductions[f.key + '_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                            <small class="text-success fw-semibold">✓ Uploaded</small>
                            <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.otherDeductions[f.key + '_verification_status'] | titlecase }}</small>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                </div>

                <!-- Applicable to both Regimes -->
                <!-- Other Income -->
                <div class="card border-0 bg-light mb-4 shadow-sm">
                  <div class="card-body p-4">
                    <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">Other Income</h4>
                    <div class="row g-3 align-items-end">
                      <div class="col-md-3 col-sm-6" *ngFor="let f of otherIncomeFields">
                        <label class="form-label text-secondary small fw-bold mb-0">{{ f.label }}</label>
                        <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" [title]="f.hint">{{ f.hint }}</div>
                        <div class="input-group input-group-sm shadow-sm rounded">
                          <input type="number" [(ngModel)]="declaration.otherIncome[f.key]" [name]="f.key" class="form-control border-end-0" placeholder="0">
                          <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                 [ngClass]="{'btn-success text-white border-success': declaration.otherIncome[f.key + '_proof_url']}" 
                                 title="Upload Proof">
                            📎
                            <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('otherIncome', f.key, $event)">
                          </label>
                        </div>
                        <div *ngIf="declaration.otherIncome[f.key + '_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                          <small class="text-success fw-semibold">✓ Uploaded</small>
                          <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.otherIncome[f.key + '_verification_status'] | titlecase }}</small>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Previous Employment -->
                <div class="card border-0 bg-light mb-4 shadow-sm">
                  <div class="card-body p-4">
                    <h4 class="h5 fw-bold mb-4 text-primary border-bottom pb-2">Previous Employment (Current FY)</h4>
                    <div class="row g-3 align-items-end">
                      <div class="col-md-4"><label class="form-label text-secondary small fw-bold">Employer Name</label><input type="text" [(ngModel)]="declaration.previousEmployment.employerName" name="prevEmployer" class="form-control form-control-sm shadow-sm" placeholder="Company Name"></div>
                      <div class="col-md-4">
                        <label class="form-label text-secondary small fw-bold">Gross Salary</label>
                        <div class="input-group input-group-sm shadow-sm rounded">
                          <input type="number" [(ngModel)]="declaration.previousEmployment.grossSalary" name="prevGross" class="form-control border-end-0" placeholder="0">
                          <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                 [ngClass]="{'btn-success text-white border-success': declaration.previousEmployment['grossSalary_proof_url']}" 
                                 title="Upload Proof">
                            📎
                            <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('previousEmployment', 'grossSalary', $event)">
                          </label>
                        </div>
                        <div *ngIf="declaration.previousEmployment['grossSalary_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                          <small class="text-success fw-semibold">✓ Uploaded</small>
                          <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.previousEmployment['grossSalary_verification_status'] | titlecase }}</small>
                        </div>
                      </div>
                      <div class="col-md-4">
                        <label class="form-label text-secondary small fw-bold mb-0">TDS Deducted</label>
                        <div class="text-muted text-truncate" style="font-size: 0.7rem; margin-bottom: 4px;" title="Form 16 from previous employer">Form 16 from prev. employer</div>
                        <div class="input-group input-group-sm shadow-sm rounded">
                          <input type="number" [(ngModel)]="declaration.previousEmployment.tds" name="prevTds" class="form-control border-end-0" placeholder="0">
                          <label class="input-group-text btn btn-outline-primary m-0 border-start-0" 
                                 [ngClass]="{'btn-success text-white border-success': declaration.previousEmployment['tds_proof_url']}" 
                                 title="Upload Proof">
                            📎
                            <input type="file" style="display:none" accept=".pdf,.png,.jpg,.jpeg" (change)="uploadItemProof('previousEmployment', 'tds', $event)">
                          </label>
                        </div>
                        <div *ngIf="declaration.previousEmployment['tds_proof_url']" class="mt-1 d-flex justify-content-between align-items-center px-1">
                          <small class="text-success fw-semibold">✓ Uploaded</small>
                          <small class="badge bg-secondary bg-opacity-10 text-dark border border-secondary-subtle">{{ declaration.previousEmployment['tds_verification_status'] | titlecase }}</small>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                </fieldset>

                <div class="d-flex align-items-center justify-content-end gap-3 mt-4 pt-3 border-top">
                  <span class="badge px-3 py-2 fs-6 rounded-pill" [ngClass]="declaration.status === 'approved' ? 'bg-success border border-success-subtle' : declaration.status === 'submitted' ? 'bg-info border border-info-subtle text-dark' : 'bg-secondary border border-secondary-subtle'">
                    Status: {{ (declaration.status || 'draft') | uppercase }}
                  </span>
                  <button *ngIf="declaration.status !== 'submitted' && declaration.status !== 'approved'" type="submit" class="btn btn-outline-primary px-4 py-2 rounded-pill">
                    Save Draft
                  </button>
                  <button *ngIf="declaration.status !== 'submitted' && declaration.status !== 'approved'" type="button" class="btn btn-primary px-4 py-2 rounded-pill shadow-sm" (click)="submitToHR()">
                    Submit to HR
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
    
    .form16-wrapper {
      font-family: 'Inter', sans-serif;
      background: #f8fafc;
      min-height: calc(100vh - 80px);
    }
  `]
})
export class Form16Component implements OnInit {
  selectedFY = '2026-2027';
  employeeId = '';
  
  availableYears: any[] = [];

  // Fields Arrays for dynamic rendering
  section80cFields = [
    { key: 'pf', label: 'PF', hint: 'Auto-deducted, or PF statement' },
    { key: 'vpf', label: 'VPF', hint: 'Voluntary PF statement' },
    { key: 'ppf', label: 'PPF', hint: 'Passbook or deposit receipt' },
    { key: 'lic', label: 'Life Insurance (LIC)', hint: 'Premium paid receipt' },
    { key: 'elss', label: 'ELSS', hint: 'Mutual fund statement' },
    { key: 'nsc', label: 'NSC', hint: 'NSC certificate' },
    { key: 'taxSaverFd', label: 'Tax Saver FD', hint: '5-year FD receipt' },
    { key: 'sukanyaSamriddhi', label: 'Sukanya Samriddhi', hint: 'Passbook/receipt' },
    { key: 'tuitionFees', label: 'Tuition Fees', hint: 'School fee receipt' },
    { key: 'homeLoanPrincipal', label: 'Home Loan Principal', hint: 'Bank certificate' }
  ];

  section80dFields = [
    { key: 'selfAndFamily', label: 'Self & Family', hint: 'Health ins. premium receipt' },
    { key: 'parentsUnder60', label: 'Parents (< 60 Yrs)', hint: 'Premium receipt for parents' },
    { key: 'parentsOver60', label: 'Parents (> 60 Yrs)', hint: 'Premium receipt (Sr. citizens)' },
    { key: 'preventiveCheckup', label: 'Preventive Checkup', hint: 'Medical bills (max ₹5k)' }
  ];

  section80ccdFields = [
    { key: 'npsEmployee', label: 'NPS Employee (80CCD(1))', hint: 'Tier 1 account statement' },
    { key: 'npsAdditional', label: 'NPS Additional (80CCD(1B))', hint: 'PRAN statement (max ₹50k)' }
  ];

  otherDeductionsFields = [
    { key: 'section80E', label: 'Sec 80E (Edu Loan)', hint: 'Interest certificate' },
    { key: 'section80GAmount', label: 'Sec 80G (Donations)', hint: 'Donation receipt with PAN' },
    { key: 'section80TTA', label: 'Sec 80TTA (Savings Int)', hint: 'Bank account statement' },
    { key: 'section80TTB', label: 'Sec 80TTB (Sr. Citizen)', hint: 'Bank statement (Sr. Citizen)' },
    { key: 'section80U', label: 'Sec 80U (Disability)', hint: 'Form 10-IA' },
    { key: 'section80DD', label: 'Sec 80DD (Dep. Disab.)', hint: 'Medical certificate' },
    { key: 'section80DDB', label: 'Sec 80DDB (Diseases)', hint: 'Prescription from specialist' }
  ];

  otherIncomeFields = [
    { key: 'savingsInterest', label: 'Savings Interest', hint: 'Bank interest certificate' },
    { key: 'fdInterest', label: 'FD Interest', hint: 'Form 16A from bank' },
    { key: 'rentalIncome', label: 'Rental Income', hint: 'Rent agreement / receipts' },
    { key: 'capitalGains', label: 'Capital Gains', hint: 'Broker statement' },
    { key: 'other', label: 'Other', hint: 'Any other income proof' }
  ];
  
  isProofPhase = false;

  constructor() {
    const d = new Date();
    const m = d.getMonth() + 1;
    this.isProofPhase = (m >= 1 && m <= 3);
    
    const y = d.getFullYear();
    const startYear = d.getMonth() >= 3 ? y : y - 1;
    this.availableYears = [
      { fy: `${startYear}-${startYear + 1}`, date: 'Current Year (Provisional)' }
    ];
  }
  
  declaration: TaxDeclaration = {
    employeeId: '',
    financialYear: '2026-2027',
    regime: 'new',
    section80c: {},
    section80d: {},
    section80ccd: {},
    hraDetails: {},
    homeLoan: {},
    ltaDetails: {},
    otherDeductions: {},
    otherIncome: {},
    previousEmployment: {},
    status: 'draft'
  };

  private authService = inject(AuthService);
  private taxService = inject(TaxService);
  private http = inject(HttpClient);

  taxProofTypeId: string = '';

  ngOnInit(): void {
    const user = this.authService.getCurrentUser()();
    if (user && user.id) {
      this.employeeId = String(user.id);
      this.declaration.employeeId = String(user.id);
      this.loadDeclarations();
    }
    
    // Fetch document type for Tax Proof
    this.http.get<any>(`${environment.apiBaseUrl}/dms/types`).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const type = res.data.find((t: any) => t.name.toLowerCase().includes('proof') || t.name.toLowerCase().includes('tax'));
          this.taxProofTypeId = type ? type.id : res.data[0]?.id;
        }
      },
      error: () => console.error('Failed to fetch document types')
    });
  }

  loadDeclarations() {
    this.declaration.financialYear = this.selectedFY;
    this.taxService.getDeclarations(this.employeeId, this.selectedFY).subscribe({
      next: (res) => {
        if (res.data && res.data.declarations) {
          const d = res.data.declarations;
          this.declaration.regime = res.data.profile?.regime || 'new';
          this.declaration.status = d.status || 'draft';
          this.declaration.section80c = typeof d.section_80c === 'string' ? JSON.parse(d.section_80c) : (d.section_80c || {});
          this.declaration.section80d = typeof d.section_80d === 'string' ? JSON.parse(d.section_80d) : (d.section_80d || {});
          this.declaration.section80ccd = typeof d.section_80ccd === 'string' ? JSON.parse(d.section_80ccd) : (d.section_80ccd || {});
          this.declaration.hraDetails = typeof d.hra_details === 'string' ? JSON.parse(d.hra_details) : (d.hra_details || {});
          this.declaration.homeLoan = typeof d.home_loan === 'string' ? JSON.parse(d.home_loan) : (d.home_loan || {});
          this.declaration.ltaDetails = typeof d.lta_details === 'string' ? JSON.parse(d.lta_details) : (d.lta_details || {});
          this.declaration.otherDeductions = typeof d.other_deductions === 'string' ? JSON.parse(d.other_deductions) : (d.other_deductions || {});
          this.declaration.otherIncome = typeof d.other_income === 'string' ? JSON.parse(d.other_income) : (d.other_income || {});
          this.declaration.previousEmployment = typeof d.previous_employment === 'string' ? JSON.parse(d.previous_employment) : (d.previous_employment || {});
        } else {
          // Reset form
          this.declaration.status = 'draft';
          this.declaration.section80c = {};
          this.declaration.section80d = {};
          this.declaration.section80ccd = {};
          this.declaration.hraDetails = {};
          this.declaration.homeLoan = {};
          this.declaration.ltaDetails = {};
          this.declaration.otherDeductions = {};
          this.declaration.otherIncome = {};
          this.declaration.previousEmployment = {};
        }
      },
      error: (err) => console.error('Failed to load declarations', err)
    });
  }

  saveDeclarations() {
    this.taxService.saveDeclarations(this.declaration).subscribe({
      next: () => alert('Declarations saved as Draft successfully!'),
      error: (err) => alert('Error saving declarations.')
    });
  }

  submitToHR() {
    this.declaration.status = 'submitted';
    this.taxService.saveDeclarations(this.declaration).subscribe({
      next: () => alert('Declarations Submitted to HR successfully!'),
      error: (err) => alert('Error submitting declarations.')
    });
  }

  downloadOfficial(fy: string) {
    this.taxService.downloadOfficialForm16(this.employeeId, fy);
  }

  downloadSummary(fy: string) {
    this.taxService.downloadTaxSummary(this.employeeId, fy);
  }

  uploadItemProof(sectionName: keyof TaxDeclaration, itemName: string, event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;

    if (!this.taxProofTypeId) {
      alert('Document types not loaded properly. Please try again.');
      return;
    }

    this.taxService.uploadProof('me', this.taxProofTypeId, file).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          if (!this.declaration[sectionName]) {
             (this.declaration as any)[sectionName] = {};
          }
          (this.declaration as any)[sectionName][itemName + '_proof_url'] = res.data.file_path;
          (this.declaration as any)[sectionName][itemName + '_proof_id'] = res.data.id;
          (this.declaration as any)[sectionName][itemName + '_verification_status'] = 'pending';
          alert('Proof uploaded successfully. Please remember to Save Draft or Submit to HR.');
        }
      },
      error: (err) => {
        alert('Failed to upload proof. ' + (err.error?.message || err.message));
      }
    });
  }
}
