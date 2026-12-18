import { Component, ChangeDetectionStrategy, input, output, computed, OnInit, inject, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule, MatOptionModule } from '@angular/material/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCardModule } from '@angular/material/card';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';

import { Department, Designation, Role } from '../../models/organization.model';
import { EMPLOYEES_CONSTANTS } from '../../employees.constants';
import { startWith } from 'rxjs/operators';
import { signal } from '@angular/core';

@Component({
  selector: 'app-employee-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatOptionModule,
    MatButtonModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatProgressSpinnerModule,
    MatCardModule
  ],
  templateUrl: './employee-form.component.html',
  styleUrls: ['./employee-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmployeeFormComponent implements OnInit {
  form = input.required<FormGroup>();
  departments = input<Department[]>([]);
  designations = input<Designation[]>([]);
  roles = input<Role[]>([]);
  companies = input<any[]>([]);
  branches = input<any[]>([]);
  currentUserRole = input<string>('');
  isLoading = input<boolean>(false);
  isEditMode = input<boolean>(false);

  formSubmit = output<void>();
  cancel = output<void>();

  readonly constants = EMPLOYEES_CONSTANTS;

  private destroyRef = inject(DestroyRef);
  
  // Track selected role reactively
  selectedRoleId = signal<string | null>(null);

  ngOnInit() {
    // Listen to roleId changes and update the signal
    const roleIdControl = this.form().get('roleId');
    if (roleIdControl) {
      this.selectedRoleId.set(roleIdControl.value);
      roleIdControl.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(val => this.selectedRoleId.set(val));
    }
  }

  // Find the selected role object
  selectedRole = computed(() => {
    const roleId = this.selectedRoleId();
    if (!roleId) return null;
    return this.roles().find(r => r.id === roleId) || null;
  });

  // Compute if company dropdown should be shown
  showCompanyDropdown = computed(() => {
    const roleName = this.selectedRole()?.name?.toLowerCase()?.replace(/_/g, ' ');
    return this.currentUserRole() === 'SUPER_ADMIN' && (roleName === 'company admin' || roleName === 'branch admin');
  });

  // Compute if branch dropdown should be shown
  showBranchDropdown = computed(() => {
    const roleName = this.selectedRole()?.name?.toLowerCase()?.replace(/_/g, ' ');
    return (this.currentUserRole() === 'SUPER_ADMIN' || this.currentUserRole() === 'COMPANY_ADMIN') && roleName === 'branch admin';
  });

  // Automatically fetch branches when company changes (optional UI enhancement, not strictly required)
  // Or handle it in parent component.

  onSubmit(): void {
    this.formSubmit.emit();
  }

  onCancel(): void {
    this.cancel.emit();
  }

  getFieldError(controlName: string): string {
    const control = this.form().get(controlName);
    if (!control || !control.errors || !control.touched) return '';

    if (control.errors['required']) return 'This field is required';
    if (control.errors['email']) return 'Invalid email address';
    if (control.errors['pattern']) {
      if (controlName === 'baseSalary') return 'Enter a valid monetary amount (up to 2 decimals)';
      if (controlName === 'contactNumber') return 'Contact number must be 10 digits';
      return 'Invalid format';
    }
    if (control.errors['min']) return 'Value must be greater than 0';
    if (control.errors['max']) return 'Value is too large';
    if (control.errors['minlength']) return `Minimum length is ${control.errors['minlength'].requiredLength}`;
    
    return 'Invalid field';
  }
}
