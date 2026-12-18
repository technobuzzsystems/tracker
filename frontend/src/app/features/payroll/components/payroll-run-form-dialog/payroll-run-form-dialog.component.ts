import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { PayrollService } from '../../services/payroll.service';
import { PayrollRun, CreatePayrollRunRequest, UpdatePayrollRunRequest } from '../../models/payroll.model';

export interface PayrollRunFormDialogData {
  payrollRun?: PayrollRun | null;
}

@Component({
  selector: 'app-payroll-run-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule
  ],
  templateUrl: './payroll-run-form-dialog.component.html',
  styleUrls: ['./payroll-run-form-dialog.component.scss']
})
export class PayrollRunFormDialogComponent implements OnInit {
  private fb = inject(FormBuilder);
  readonly dialogRef = inject(MatDialogRef<PayrollRunFormDialogComponent>);
  public data: PayrollRunFormDialogData = inject(MAT_DIALOG_DATA) || {};
  private payrollService = inject(PayrollService);
  private snackBar = inject(MatSnackBar);

  readonly isEditMode = computed(() => !!this.data.payrollRun);
  readonly isLoading = signal<boolean>(false);

  form!: FormGroup;
  
  months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' }
  ];

  private initialEditableValues: {
    payMonth: number | null;
    payYear: number | null;
  } | null = null;

  ngOnInit(): void {
    this.buildForm();

    if (this.isEditMode() && this.data.payrollRun) {
      this.populateForm(this.data.payrollRun);
    }
  }

  private buildForm(): void {
    const today = new Date();
    this.form = this.fb.group({
      payMonth: [today.getMonth() + 1, [Validators.required]],
      payYear: [today.getFullYear(), [Validators.required, Validators.min(2000), Validators.max(2099)]]
    });
  }

  private populateForm(record: PayrollRun): void {
    const payMonth = record.payMonth || record.pay_month || null;
    const payYear = record.payYear || record.pay_year || null;

    this.form.patchValue({
      payMonth,
      payYear
    }, { emitEvent: false });

    this.initialEditableValues = {
      payMonth,
      payYear
    };

    this.form.markAsPristine();
  }

  hasEditableChanges(): boolean {
    if (!this.isEditMode() || !this.initialEditableValues) {
      return true;
    }

    const currentValues = this.form.getRawValue();

    return (
      Number(currentValues.payMonth) !== this.initialEditableValues.payMonth ||
      Number(currentValues.payYear) !== this.initialEditableValues.payYear
    );
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    if (this.isEditMode() && !this.hasEditableChanges()) {
      return;
    }

    const val = this.form.getRawValue();
    this.isLoading.set(true);

    if (this.isEditMode()) {
      const payload: UpdatePayrollRunRequest = {
        payMonth: Number(val.payMonth),
        payYear: Number(val.payYear)
      };

      this.payrollService.update(this.data.payrollRun!.id, payload).subscribe({
        next: () => {
          this.snackBar.open('Payroll run updated successfully.', 'OK', { duration: 3000, panelClass: ['snack-success'] });
          this.dialogRef.close({ action: 'updated', changed: true });
        },
        error: (err) => {
          this.isLoading.set(false);
          this.snackBar.open(err.error?.message || 'Failed to update payroll run.', 'OK', { duration: 5000, panelClass: ['snack-error'] });
        }
      });
    } else {
      const payload: CreatePayrollRunRequest = {
        payMonth: Number(val.payMonth),
        payYear: Number(val.payYear)
      };

      this.payrollService.create(payload).subscribe({
        next: () => {
          this.snackBar.open('Payroll run created successfully.', 'OK', { duration: 3000, panelClass: ['snack-success'] });
          this.dialogRef.close({ action: 'created', changed: true });
        },
        error: (err) => {
          this.isLoading.set(false);
          this.snackBar.open(err.error?.message || 'Failed to create payroll run.', 'OK', { duration: 5000, panelClass: ['snack-error'] });
        }
      });
    }
  }
}
