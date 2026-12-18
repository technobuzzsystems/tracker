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

import { SalaryStructureService } from '../../services/salary-structure.service';
import {
  SalaryStructure,
  AssignSalaryStructureRequest,
  UpdateSalaryStructureRequest
} from '../../models/salary-structure.model';
import { SalaryComponentService, SalaryComponent } from '../../../settings/services/salary-component.service';

export interface SalaryStructureDialogData {
  employeeId: string;
  salaryStructure?: SalaryStructure | null;
}

@Component({
  selector: 'app-salary-structure-dialog',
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
  templateUrl: './salary-structure-dialog.component.html',
  styleUrls: ['./salary-structure-dialog.component.scss']
})
export class SalaryStructureDialogComponent implements OnInit {
  private fb = inject(FormBuilder);
  readonly dialogRef = inject(MatDialogRef<SalaryStructureDialogComponent>);
  public data: SalaryStructureDialogData = inject(MAT_DIALOG_DATA);
  private salaryService = inject(SalaryStructureService);
  private snackBar = inject(MatSnackBar);
  private salaryComponentService = inject(SalaryComponentService);

  readonly isEditMode = computed(() => !!this.data.salaryStructure);
  readonly isLoading = signal<boolean>(false);
  readonly isComponentsLoading = signal<boolean>(true);
  activeEarnings = signal<SalaryComponent[]>([]);
  activeDeductions = signal<SalaryComponent[]>([]);

  form!: FormGroup;

  private initialEditableValues: {
    basic: number | null;
    hra: number | null;
    allowances: number | null;
    medicalAllowance: number | null;
    travelAllowance: number | null;
    earnings: Record<string, number>;
    deductions: Record<string, number>;
  } | null = null;

  ngOnInit(): void {
    this.buildForm();
    this.loadComponents();
  }

  private loadComponents(): void {
    this.salaryComponentService.getComponents(undefined, true).subscribe({
      next: (res) => {
        const data = res.data || [];
        this.activeEarnings.set(data.filter(c => c.type === 'earning'));
        this.activeDeductions.set(data.filter(c => c.type === 'deduction'));
        this.buildDynamicFormControls();
        this.isComponentsLoading.set(false);

        if (this.isEditMode() && this.data.salaryStructure) {
          this.populateForm(this.data.salaryStructure);
        }
      },
      error: () => {
        this.snackBar.open('Failed to load salary components', 'Close', { duration: 3000 });
        this.isComponentsLoading.set(false);
      }
    });
  }

  private buildForm(): void {
    this.form = this.fb.group({
      basic: [null, [Validators.required, Validators.min(0.01)]],
      hra: [0, [Validators.min(0)]],
      allowances: [0, [Validators.min(0)]],
      medicalAllowance: [0, [Validators.min(0)]],
      travelAllowance: [0, [Validators.min(0)]],
      earnings: this.fb.group({}),
      deductions: this.fb.group({})
    });
  }

  private buildDynamicFormControls(): void {
    const earningsGroup = this.form.get('earnings') as FormGroup;
    this.activeEarnings().forEach(e => {
      earningsGroup.addControl(e.id, this.fb.control(0, [Validators.min(0)]));
    });

    const deductionsGroup = this.form.get('deductions') as FormGroup;
    this.activeDeductions().forEach(d => {
      deductionsGroup.addControl(d.id, this.fb.control(0, [Validators.min(0)]));
    });
  }

  private populateForm(record: SalaryStructure): void {
    // Treat numeric values, backend might return strings for NUMERIC type
    const basic = record.basic ? Number(record.basic) : null;
    const hra = record.hra ? Number(record.hra) : 0;
    const allowances = record.allowances ? Number(record.allowances) : 0;
    const medicalAllowance = record.medicalAllowance ? Number(record.medicalAllowance) : 0;
    const travelAllowance = record.travelAllowance ? Number(record.travelAllowance) : 0;

    const earnings = record.earnings || {};
    const deductions = record.deductions || {};

    this.form.patchValue({
      basic,
      hra,
      allowances,
      medicalAllowance,
      travelAllowance,
      earnings,
      deductions
    }, { emitEvent: false });

    this.initialEditableValues = {
      basic,
      hra,
      allowances,
      medicalAllowance,
      travelAllowance,
      earnings: { ...earnings },
      deductions: { ...deductions }
    };

    this.form.markAsPristine();
  }

  hasEditableChanges(): boolean {
    if (!this.isEditMode() || !this.initialEditableValues) {
      return true;
    }

    const currentValues = this.form.getRawValue();

    let hasChanges = (
      Number(currentValues.basic) !== this.initialEditableValues.basic ||
      Number(currentValues.hra || 0) !== this.initialEditableValues.hra ||
      Number(currentValues.allowances || 0) !== this.initialEditableValues.allowances ||
      Number(currentValues.medicalAllowance || 0) !== this.initialEditableValues.medicalAllowance ||
      Number(currentValues.travelAllowance || 0) !== this.initialEditableValues.travelAllowance
    );

    if (hasChanges) return true;

    // Check dynamic earnings
    if (currentValues.earnings) {
      for (const key of Object.keys(currentValues.earnings)) {
        const initialVal = this.initialEditableValues.earnings[key] ? Number(this.initialEditableValues.earnings[key]) : 0;
        const currentVal = currentValues.earnings[key] ? Number(currentValues.earnings[key]) : 0;
        if (initialVal !== currentVal) return true;
      }
    }

    // Check dynamic deductions
    if (currentValues.deductions) {
      for (const key of Object.keys(currentValues.deductions)) {
        const initialVal = this.initialEditableValues.deductions[key] ? Number(this.initialEditableValues.deductions[key]) : 0;
        const currentVal = currentValues.deductions[key] ? Number(currentValues.deductions[key]) : 0;
        if (initialVal !== currentVal) return true;
      }
    }

    return false;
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
      const payload: UpdateSalaryStructureRequest = {
        basic: Number(val.basic),
        hra: Number(val.hra || 0),
        allowances: Number(val.allowances || 0),
        medicalAllowance: Number(val.medicalAllowance || 0),
        travelAllowance: Number(val.travelAllowance || 0),
        earnings: val.earnings,
        deductions: val.deductions
      };

      this.salaryService.update(this.data.employeeId, payload).subscribe({
        next: () => {
          this.snackBar.open('Salary structure updated successfully.', 'OK', { duration: 3000, panelClass: ['snack-success'] });
          this.dialogRef.close({ action: 'updated', changed: true });
        },
        error: (err) => {
          this.isLoading.set(false);
          this.snackBar.open(err.error?.message || 'Failed to update salary structure.', 'OK', { duration: 5000, panelClass: ['snack-error'] });
        }
      });
    } else {
      const payload: AssignSalaryStructureRequest = {
        basic: Number(val.basic),
        hra: Number(val.hra || 0),
        allowances: Number(val.allowances || 0),
        medicalAllowance: Number(val.medicalAllowance || 0),
        travelAllowance: Number(val.travelAllowance || 0),
        earnings: val.earnings,
        deductions: val.deductions
      };

      this.salaryService.assign(this.data.employeeId, payload).subscribe({
        next: () => {
          this.snackBar.open('Salary structure assigned successfully.', 'OK', { duration: 3000, panelClass: ['snack-success'] });
          this.dialogRef.close({ action: 'created', changed: true });
        },
        error: (err) => {
          this.isLoading.set(false);
          this.snackBar.open(err.error?.message || 'Failed to assign salary structure.', 'OK', { duration: 5000, panelClass: ['snack-error'] });
        }
      });
    }
  }
}
