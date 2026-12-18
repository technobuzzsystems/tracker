import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { AttendancePolicyService, AttendancePolicy } from '../../services/attendance-policy.service';
import { finalize } from 'rxjs/operators';

@Component({
  selector: 'app-attendance-policy',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    PageHeaderComponent
  ],
  templateUrl: './attendance-policy.component.html',
  styleUrls: ['./attendance-policy.component.scss']
})
export class AttendancePolicyComponent implements OnInit {
  private fb = inject(FormBuilder);
  private policyService = inject(AttendancePolicyService);
  private snackBar = inject(MatSnackBar);

  policyForm!: FormGroup;
  isLoading = signal<boolean>(false);
  isSaving = signal<boolean>(false);

  daysOfWeek = [
    { value: 0, label: 'Sunday' },
    { value: 1, label: 'Monday' },
    { value: 2, label: 'Tuesday' },
    { value: 3, label: 'Wednesday' },
    { value: 4, label: 'Thursday' },
    { value: 5, label: 'Friday' },
    { value: 6, label: 'Saturday' }
  ];

  ngOnInit(): void {
    this.initForm();
    this.loadPolicy();
  }

  private initForm(): void {
    this.policyForm = this.fb.group({
      shift_start_time: ['', Validators.required],
      shift_end_time: ['', Validators.required],
      standard_hours_per_day: [8, [Validators.required, Validators.min(1)]],
      grace_period_minutes: [15, [Validators.required, Validators.min(0)]],
      early_exit_grace_minutes: [0, [Validators.required, Validators.min(0)]],
      half_day_threshold_hours: [4, [Validators.required, Validators.min(1)]],
      absent_threshold_hours: [0, [Validators.required, Validators.min(0)]],
      overtime_threshold_minutes: [0, [Validators.required, Validators.min(0)]],
      ot_rate_multiplier: [1.5, [Validators.required, Validators.min(1)]],
      weekly_off_days: [[0, 6], Validators.required],
      max_paid_leaves: [0, [Validators.required, Validators.min(0)]],
      salary_calculation_method: ['working_days', Validators.required],
      custom_divisor: [null],
      holiday_work_compensation: ['ot', Validators.required],
      comp_off_validity_days: [30, [Validators.required, Validators.min(1)]]
    });

    this.policyForm.get('salary_calculation_method')?.valueChanges.subscribe(method => {
      const divisorControl = this.policyForm.get('custom_divisor');
      if (method === 'custom') {
        divisorControl?.setValidators([Validators.required, Validators.min(1)]);
      } else {
        divisorControl?.clearValidators();
      }
      divisorControl?.updateValueAndValidity();
    });
  }

  originalData: Partial<AttendancePolicy> | null = null;

  private loadPolicy(): void {
    this.isLoading.set(true);
    this.policyService.getPolicy()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (res) => {
          if (res.success && res.data) {
            const data = { ...res.data };
            // Format time for HH:MM input (strip seconds if present)
            if (data.shift_start_time && data.shift_start_time.split(':').length === 3) {
              data.shift_start_time = data.shift_start_time.substring(0, 5);
            }
            if (data.shift_end_time && data.shift_end_time.split(':').length === 3) {
              data.shift_end_time = data.shift_end_time.substring(0, 5);
            }
            
            this.originalData = data;
            this.policyForm.patchValue(data);
          }
        },
        error: (err) => {
          this.snackBar.open('Failed to load attendance policy', 'Close', { duration: 3000 });
        }
      });
  }

  onReset(): void {
    if (this.originalData) {
      this.policyForm.patchValue(this.originalData);
      this.policyForm.markAsPristine();
      this.policyForm.markAsUntouched();
    } else {
      this.policyForm.reset();
    }
  }

  onSave(): void {
    if (this.policyForm.invalid) {
      this.policyForm.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    const policyData: Partial<AttendancePolicy> = this.policyForm.value;

    this.policyService.updatePolicy(policyData)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.snackBar.open('Attendance policy updated successfully', 'Close', { 
              duration: 3000,
              panelClass: ['snack-success']
            });
            this.policyForm.patchValue(res.data);
          }
        },
        error: (err) => {
          this.snackBar.open(err.error?.message || 'Failed to update policy', 'Close', { 
            duration: 3000,
            panelClass: ['snack-error']
          });
        }
      });
  }
}
