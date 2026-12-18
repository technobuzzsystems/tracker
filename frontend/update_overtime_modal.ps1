$file = "src/app/features/overtime/pages/overtime-requests/overtime-requests.html"
$content = Get-Content $file -Raw
$topPart = $content.Substring(0, $content.IndexOf("<ng-template #actionDialogTpl"))
$newModals = @"
<ng-template #actionDialogTpl let-data>
  <div class="modal-header-custom border-bottom pb-3 mb-3">
    <h4 class="mb-0 fw-bold" style="color: #0f172a;">Overtime Request Details</h4>
  </div>
  <div class="modal-body-custom px-2">
    <ng-container *ngIf="data.status === 'pending' && isApprover()">
      <div class="py-2">
        <form class="d-flex flex-column gap-3">
          <div>
            <label class="form-label text-secondary small fw-bold mb-1">Approved Hours</label>
            <input type="number" [formControl]="approvedHoursCtrl" class="form-control bg-light rounded-3 border-0 py-2">
          </div>
          <div>
            <label class="form-label text-secondary small fw-bold mb-1">Manager Remarks (Optional)</label>
            <textarea [formControl]="remarksCtrl" class="form-control bg-light rounded-3 border-0 py-2" rows="3"></textarea>
          </div>
        </form>
      </div>
    </ng-container>
    
    <ng-container *ngIf="data.status !== 'pending' || !isApprover()">
      <div class="py-2">
        <div class="d-flex flex-column gap-3">
          <div class="d-flex align-items-center justify-content-between border-bottom pb-2">
            <span class="text-secondary small fw-bold">Employee</span>
            <span class="fw-medium text-dark">{{data.first_name}} {{data.last_name}} ({{data.employee_code}})</span>
          </div>
          <div class="d-flex align-items-center justify-content-between border-bottom pb-2">
            <span class="text-secondary small fw-bold">Date</span>
            <span class="fw-medium text-dark">{{data.date | date}}</span>
          </div>
          <div class="d-flex align-items-center justify-content-between border-bottom pb-2">
            <span class="text-secondary small fw-bold">Expected OT Until</span>
            <span class="fw-medium text-dark">{{data.expected_ot_until}}</span>
          </div>
          <div class="d-flex align-items-center justify-content-between border-bottom pb-2">
            <span class="text-secondary small fw-bold">Reason</span>
            <span class="fw-medium text-dark text-end" style="max-width: 60%;">{{data.reason}}</span>
          </div>
          <div class="d-flex align-items-center justify-content-between border-bottom pb-2">
            <span class="text-secondary small fw-bold">Status</span>
            <span class="status-badge" [ngClass]="data.status">{{data.status | titlecase}}</span>
          </div>
          <div *ngIf="data.status !== 'pending'" class="d-flex align-items-center justify-content-between border-bottom pb-2">
            <span class="text-secondary small fw-bold">Approved By</span>
            <span class="fw-medium text-dark">{{data.approver_first_name || 'System'}} {{data.approver_last_name || 'Admin'}}</span>
          </div>
          <div *ngIf="data.approved_hours !== null" class="d-flex align-items-center justify-content-between border-bottom pb-2">
            <span class="text-secondary small fw-bold">Approved Hours</span>
            <span class="fw-medium text-dark">{{data.approved_hours}}</span>
          </div>
          <div *ngIf="data.manager_remarks" class="d-flex align-items-center justify-content-between border-bottom pb-2">
            <span class="text-secondary small fw-bold">Remarks</span>
            <span class="fw-medium text-dark text-end" style="max-width: 60%;">{{data.manager_remarks}}</span>
          </div>
        </div>
      </div>
    </ng-container>
  </div>
  <div class="modal-footer-custom pt-4 mt-2 d-flex justify-content-end gap-2">
    <button class="btn btn-light rounded-3 px-4 fw-medium" style="color: #64748b;" mat-dialog-close>Close</button>
    <ng-container *ngIf="data.status === 'pending' && isApprover()">
      <button class="btn rounded-3 px-4 fw-medium text-white shadow-sm" style="background: #ef4444;" (click)="updateStatus(data, 'rejected')">Reject</button>
      <button class="btn rounded-3 px-4 fw-medium text-white shadow-sm" style="background: #10b981;" (click)="updateStatus(data, 'approved')" [disabled]="approvedHoursCtrl.invalid">Approve</button>
    </ng-container>
  </div>
</ng-template>

<ng-template #createDialogTpl>
  <div class="modal-header-custom border-bottom pb-3 mb-3">
    <h4 class="mb-0 fw-bold" style="color: #0f172a;">Create Overtime Request</h4>
  </div>
  <div class="modal-body-custom px-2">
    <form [formGroup]="createForm" class="d-flex flex-column gap-3">
      <div>
        <label class="form-label text-secondary small fw-bold mb-1">Employee</label>
        <select formControlName="employeeId" class="form-select bg-light rounded-3 border-0 py-2">
          <option *ngFor="let emp of employees()" [value]="emp.id">
            {{emp.first_name}} {{emp.last_name}} ({{emp.employee_code}})
          </option>
        </select>
      </div>

      <div class="row">
        <div class="col-6">
          <label class="form-label text-secondary small fw-bold mb-1">Date</label>
          <input type="date" formControlName="date" class="form-control bg-light rounded-3 border-0 py-2">
        </div>
        <div class="col-6">
          <label class="form-label text-secondary small fw-bold mb-1">Expected OT Until</label>
          <input type="time" formControlName="expectedOtUntil" class="form-control bg-light rounded-3 border-0 py-2">
        </div>
      </div>

      <div>
        <label class="form-label text-secondary small fw-bold mb-1">Reason</label>
        <textarea formControlName="reason" class="form-control bg-light rounded-3 border-0 py-2" rows="2" placeholder="Describe the reason for overtime..."></textarea>
      </div>
    </form>
  </div>
  <div class="modal-footer-custom pt-4 mt-2 d-flex justify-content-end gap-2">
    <button class="btn btn-light rounded-3 px-4 fw-medium" style="color: #64748b;" mat-dialog-close>Cancel</button>
    <button class="btn btn-primary-custom border-0 shadow-sm px-4 fw-medium" (click)="onCreate()" [disabled]="createForm.invalid || isSaving()">Create Request</button>
  </div>
</ng-template>
"@
Set-Content -Path $file -Value "$topPart`n$newModals"
