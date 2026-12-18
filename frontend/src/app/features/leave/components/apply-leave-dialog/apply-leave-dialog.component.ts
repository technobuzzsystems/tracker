import {
  Component,
  ChangeDetectionStrategy,
  inject,
  OnInit,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators,
  AbstractControl,
  ValidationErrors
} from '@angular/forms';
import { MatDialogModule, MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatOptionModule } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { AuthService } from '../../../../core/services/auth.service';

import { LeaveRequest, EmployeeOption, CreateLeaveRequest, UpdateLeaveRequest } from '../../models/leave.model';
import { LEAVE_CONSTANTS } from '../../leave.constants';

export interface ApplyLeaveDialogData {
  mode: 'create' | 'edit';
  leave?: LeaveRequest;
  employees: EmployeeOption[];
}

/** Cross-field validator: toDate must not be before fromDate */
function endBeforeStartValidator(group: AbstractControl): ValidationErrors | null {
  const from = group.get('fromDate')?.value;
  const to = group.get('toDate')?.value;
  if (from && to && new Date(to) < new Date(from)) {
    return { endBeforeStart: true };
  }
  return null;
}

@Component({
  selector: 'app-apply-leave-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatOptionModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatIconModule,
    MatCheckboxModule
  ],
  templateUrl: './apply-leave-dialog.component.html',
  styleUrls: ['./apply-leave-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApplyLeaveDialogComponent implements OnInit {
  private fb = inject(FormBuilder);
  private dialogRef = inject(MatDialogRef<ApplyLeaveDialogComponent>);
  private authService = inject(AuthService);
  data = inject(MAT_DIALOG_DATA) as ApplyLeaveDialogData;

  form!: FormGroup;
  isSaving = signal<boolean>(false);
  errorMessage = signal<string | null>(null);
  totalDays = signal<number>(0);

  readonly FORM_VALIDATION = LEAVE_CONSTANTS.FORM_VALIDATION;

  ngOnInit(): void {
    this.buildForm();

    if (this.data.mode === 'edit' && this.data.leave) {
      this.populateForm(this.data.leave);
    }

    // Recalculate total days whenever dates change
    this.form.get('fromDate')?.valueChanges.subscribe(() => this.recalcDays());
    this.form.get('toDate')?.valueChanges.subscribe(() => this.recalcDays());
  }

  // ── Form Construction ──────────────────────────────────────────────────────

  private buildForm(): void {
    this.form = this.fb.group(
      {
        employeeId: ['', Validators.required],
        fromDate: [null, Validators.required],
        toDate: [null, Validators.required],
        leaveType: ['PAID_LEAVE', Validators.required],
        isEmergency: [false],
        reason: [
          '',
          [
            Validators.required,
            Validators.minLength(this.FORM_VALIDATION.MIN_REASON_LENGTH),
            Validators.maxLength(this.FORM_VALIDATION.MAX_REASON_LENGTH)
          ]
        ]
      },
      { validators: endBeforeStartValidator }
    );

    // In edit mode, employee cannot be changed
    if (this.data.mode === 'edit') {
      this.form.get('employeeId')?.disable();
    } else {
      // In create mode, if user is EMPLOYEE, pre-select and disable
      const currentUser = this.authService.getCurrentUser()();
      if (currentUser && this.isEmployeeRole()) {
        // Find the employee option that matches the current user's employee_id
        let myEmp = this.data.employees.find(e => e.id === currentUser.employee_id);
        
        // Fallback: match by first and last name if employee_id is missing (e.g. backend not restarted)
        if (!myEmp && currentUser.firstName) {
          myEmp = this.data.employees.find(e => 
            e.first_name?.toLowerCase() === currentUser.firstName.toLowerCase() &&
            e.last_name?.toLowerCase() === currentUser.lastName.toLowerCase()
          );
        }

        if (myEmp) {
          this.form.get('employeeId')?.setValue(myEmp.id);
          this.form.get('employeeId')?.disable();
        }
      }
    }
  }

  private populateForm(leave: LeaveRequest): void {
    // Backend returns from_date / to_date (YYYY-MM-DD strings)
    this.form.patchValue({
      employeeId: leave.employee_id,
      fromDate: leave.from_date ? new Date(leave.from_date) : null,
      toDate: leave.to_date ? new Date(leave.to_date) : null,
      reason: leave.reason
    });
    this.recalcDays();
  }

  private recalcDays(): void {
    const from = this.form.get('fromDate')?.value;
    const to = this.form.get('toDate')?.value;
    if (from && to) {
      const diff = Math.ceil((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1;
      this.totalDays.set(Math.max(diff, 0));
    } else {
      this.totalDays.set(0);
    }
  }

  // ── Accessors ──────────────────────────────────────────────────────────────

  get title(): string {
    return this.data.mode === 'create' ? 'Apply Leave' : 'Edit Leave Request';
  }

  get submitLabel(): string {
    return this.data.mode === 'create' ? 'Apply Leave' : 'Update Leave';
  }

  isCreateMode(): boolean {
    return this.data.mode === 'create';
  }

  isEmployeeRole(): boolean {
    const role = this.authService.getCurrentUser()()?.role?.toLowerCase() || '';
    return role === 'employee';
  }

  getEmployeeName(employeeId: string): string {
    const emp = this.data.employees.find(e => e.id === employeeId);
    return emp ? `${emp.first_name} ${emp.last_name} (${emp.employee_code})` : '—';
  }

  getInitials(employeeId: string): string {
    const emp = this.data.employees.find(e => e.id === employeeId);
    if (!emp) return 'U';
    const first = emp.first_name ? emp.first_name.charAt(0) : '';
    const last = emp.last_name ? emp.last_name.charAt(0) : '';
    return (first + last).toUpperCase() || 'U';
  }

  getEmployeeRole(employeeId: string): string {
    const emp = this.data.employees.find(e => e.id === employeeId);
    return emp?.designation_name || emp?.department_name || 'Employee';
  }

  // ── Validation Helpers ─────────────────────────────────────────────────────

  isFieldInvalid(field: string): boolean {
    const ctrl = this.form.get(field);
    return !!(ctrl && ctrl.invalid && ctrl.touched);
  }

  getFieldError(field: string): string {
    const ctrl = this.form.get(field);
    if (!ctrl || !ctrl.errors || !ctrl.touched) return '';
    if (ctrl.errors['required']) return 'This field is required.';
    if (ctrl.errors['minlength'])
      return `Minimum ${ctrl.errors['minlength'].requiredLength} characters required.`;
    if (ctrl.errors['maxlength'])
      return `Maximum ${ctrl.errors['maxlength'].requiredLength} characters allowed.`;
    return 'Invalid value.';
  }

  hasEndBeforeStartError(): boolean {
    return this.form.hasError('endBeforeStart') &&
      !!this.form.get('toDate')?.touched;
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  onSubmit(): void {
    this.markAllTouched();
    this.errorMessage.set(null);

    if (this.form.invalid) {
      if (this.form.hasError('endBeforeStart')) {
        this.errorMessage.set('End date cannot be before start date.');
      } else {
        this.errorMessage.set('Please fix the errors above before submitting.');
      }
      return;
    }

    const raw = this.form.getRawValue();

    if (this.data.mode === 'create') {
      const payload: any = {
        employeeId: raw.employeeId,
        fromDate: this.toDateString(raw.fromDate),
        toDate: this.toDateString(raw.toDate),
        leave_type: raw.leaveType,
        reason: raw.reason.trim(),
        is_emergency: raw.isEmergency,
        emergency_reason: raw.isEmergency ? raw.reason.trim() : ''
      };
      this.dialogRef.close(payload);
    } else {
      // Edit mode — only send updatable fields (fromDate, toDate, reason)
      const payload: UpdateLeaveRequest = {
        fromDate: this.toDateString(raw.fromDate),
        toDate: this.toDateString(raw.toDate),
        reason: raw.reason.trim()
      };
      this.dialogRef.close(payload);
    }
  }

  onCancel(): void {
    this.dialogRef.close(null);
  }

  // ── Private Utilities ──────────────────────────────────────────────────────

  private toDateString(date: Date | string | null): string {
    if (!date) return '';
    const d = date instanceof Date ? date : new Date(date);
    // Format as YYYY-MM-DD (backend expects ISO date, not datetime)
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private markAllTouched(): void {
    Object.values(this.form.controls).forEach(ctrl => ctrl.markAsTouched());
  }
}
