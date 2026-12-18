import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormGroup } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCardModule } from '@angular/material/card';

import { Department } from '../../../employees/models/organization.model';

@Component({
  selector: 'app-designation-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatCardModule
  ],
  templateUrl: './designation-form.component.html',
  styleUrls: ['./designation-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DesignationFormComponent {
  form = input.required<FormGroup>();
  departments = input<Department[]>([]);
  isLoading = input<boolean>(false);
  isEditMode = input<boolean>(false);

  formSubmit = output<void>();
  cancel = output<void>();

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
    if (control.errors['maxlength']) return `Maximum length is ${control.errors['maxlength'].requiredLength}`;
    if (control.errors['min']) return `Value must be greater than 0`;
    
    return 'Invalid field';
  }
}
