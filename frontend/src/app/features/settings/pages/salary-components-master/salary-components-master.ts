import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { SalaryComponentService, SalaryComponent } from '../../services/salary-component.service';

@Component({
  selector: 'app-salary-components-master',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatCheckboxModule,
    MatProgressSpinnerModule,
    MatSnackBarModule
  ],
  templateUrl: './salary-components-master.html',
  styleUrls: ['./salary-components-master.scss']
})
export class SalaryComponentsMasterComponent implements OnInit {
  private salaryComponentService = inject(SalaryComponentService);
  private fb = inject(FormBuilder);
  private snackBar = inject(MatSnackBar);

  earnings = signal<SalaryComponent[]>([]);
  deductions = signal<SalaryComponent[]>([]);
  tracking = signal<SalaryComponent[]>([]);
  isLoading = signal(false);
  isSavingSettings = signal(false);

  // Computed stats
  activeEarningsCount = computed(() => this.earnings().filter(c => c.is_active).length);
  activeDeductionsCount = computed(() => this.deductions().filter(c => c.is_active).length);
  activeTrackingCount = computed(() => this.tracking().filter(c => c.is_active).length);
  totalActiveComponents = computed(() => this.activeEarningsCount() + this.activeDeductionsCount() + this.activeTrackingCount());

  form!: FormGroup;
  payslipSettingsForm!: FormGroup;
  editingId = signal<string | null>(null);

  ngOnInit() {
    this.buildForm();
    this.buildPayslipSettingsForm();
    this.loadComponents();
    this.loadPayslipSettings();
  }

  private buildForm() {
    this.form = this.fb.group({
      name: ['', Validators.required],
      type: ['earning', Validators.required],
      is_active: [true]
    });
  }

  private buildPayslipSettingsForm() {
    this.payslipSettingsForm = this.fb.group({
      show_basic: [true],
      show_hra: [true],
      show_medical: [true],
      show_travel: [true],
      show_other_allowances: [true],
      show_overtime: [true],
      show_gross: [true],
      show_pf: [true],
      show_esi: [true],
      show_professional_tax: [true],
      show_unpaid_leaves: [true],
      show_total_deductions: [true]
    });
  }

  private updateDynamicFormControls(components: SalaryComponent[]) {
    components.forEach(c => {
      if (!this.payslipSettingsForm.contains(c.id)) {
        this.payslipSettingsForm.addControl(c.id, this.fb.control(true));
      }
    });
  }

  loadComponents() {
    this.isLoading.set(true);
    this.salaryComponentService.getComponents().subscribe({
      next: (res) => {
        const data = res.data || [];
        this.earnings.set(data.filter(c => c.type === 'earning'));
        this.deductions.set(data.filter(c => c.type === 'deduction'));
        this.tracking.set(data.filter(c => c.type === 'tracking'));
        
        // Dynamically add form controls for dynamic components
        this.updateDynamicFormControls([...this.earnings(), ...this.deductions()]);
        
        this.isLoading.set(false);
      },
      error: () => {
        this.snackBar.open('Failed to load components', 'Close', { duration: 3000 });
        this.isLoading.set(false);
      }
    });
  }

  loadPayslipSettings() {
    this.salaryComponentService.getPayslipSettings().subscribe({
      next: (res) => {
        if (res.data) {
          this.payslipSettingsForm.patchValue(res.data);
          // Patch custom settings
          if (res.data.custom_settings) {
            this.payslipSettingsForm.patchValue(res.data.custom_settings);
          }
        }
      },
      error: () => {
        console.error('Failed to load payslip settings');
      }
    });
  }

  savePayslipSettings() {
    this.isSavingSettings.set(true);
    const formValue = this.payslipSettingsForm.value;
    
    const dataToSend = {
      show_basic: formValue.show_basic,
      show_hra: formValue.show_hra,
      show_medical: formValue.show_medical,
      show_travel: formValue.show_travel,
      show_other_allowances: formValue.show_other_allowances,
      show_overtime: formValue.show_overtime,
      show_gross: formValue.show_gross,
      show_pf: formValue.show_pf,
      show_esi: formValue.show_esi,
      show_professional_tax: formValue.show_professional_tax,
      show_unpaid_leaves: formValue.show_unpaid_leaves,
      show_total_deductions: formValue.show_total_deductions,
      custom_settings: {} as any
    };

    // Extract dynamic component settings
    [...this.earnings(), ...this.deductions()].forEach(c => {
      if (formValue[c.id] !== undefined) {
        dataToSend.custom_settings[c.id] = formValue[c.id];
      }
    });

    this.salaryComponentService.updatePayslipSettings(dataToSend).subscribe({
      next: () => {
        this.snackBar.open('Payslip Settings saved', 'Close', { duration: 3000 });
        this.isSavingSettings.set(false);
      },
      error: () => {
        this.snackBar.open('Failed to save settings', 'Close', { duration: 3000 });
        this.isSavingSettings.set(false);
      }
    });
  }

  onSubmit() {
    if (this.form.invalid) return;

    const val = this.form.value;
    this.isLoading.set(true);

    if (this.editingId()) {
      this.salaryComponentService.updateComponent(this.editingId()!, { name: val.name, is_active: val.is_active }).subscribe({
        next: () => {
          this.snackBar.open('Component updated', 'Close', { duration: 3000 });
          this.resetForm();
          this.loadComponents();
        },
        error: () => {
          this.snackBar.open('Failed to update component', 'Close', { duration: 3000 });
          this.isLoading.set(false);
        }
      });
    } else {
      this.salaryComponentService.createComponent(val).subscribe({
        next: () => {
          this.snackBar.open('Component created', 'Close', { duration: 3000 });
          this.resetForm();
          this.loadComponents();
        },
        error: () => {
          this.snackBar.open('Failed to create component', 'Close', { duration: 3000 });
          this.isLoading.set(false);
        }
      });
    }
  }

  editComponent(c: SalaryComponent) {
    this.editingId.set(c.id);
    this.form.patchValue({
      name: c.name,
      type: c.type,
      is_active: c.is_active
    });
    // Disable type change when editing
    this.form.get('type')?.disable();
  }

  deleteComponent(c: SalaryComponent) {
    if (confirm(`Are you sure you want to delete ${c.name}?`)) {
      this.isLoading.set(true);
      this.salaryComponentService.deleteComponent(c.id).subscribe({
        next: () => {
          this.snackBar.open('Component deleted', 'Close', { duration: 3000 });
          this.loadComponents();
        },
        error: () => {
          this.snackBar.open('Failed to delete component', 'Close', { duration: 3000 });
          this.isLoading.set(false);
        }
      });
    }
  }

  resetForm() {
    this.editingId.set(null);
    this.form.reset({ type: 'earning', is_active: true });
    this.form.get('type')?.enable();
  }
}
