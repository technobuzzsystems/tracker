import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { DesignationFormComponent } from '../../components/designation-form/designation-form.component';
import { DesignationService } from '../../services/designation.service';
import { OrganizationService } from '../../../employees/services/organization.service';
import { Department } from '../../../employees/models/organization.model';
import { CreateDesignationRequest } from '../../models/designation.model';

@Component({
  selector: 'app-designation-add',
  standalone: true,
  imports: [CommonModule, PageHeaderComponent, DesignationFormComponent],
  templateUrl: './designation-add.component.html',
  styleUrls: ['./designation-add.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DesignationAddComponent implements OnInit {
  private fb = inject(FormBuilder);
  private designationService = inject(DesignationService);
  private orgService = inject(OrganizationService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  form!: FormGroup;
  departments = signal<Department[]>([]);
  isSubmitting = signal<boolean>(false);

  ngOnInit(): void {
    this.buildForm();
    this.loadDepartments();
  }

  private buildForm(): void {
    this.form = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(100)]],
      departmentId: ['', Validators.required]
    });
  }

  private loadDepartments(): void {
    this.orgService.getDepartments()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.departments.set(res.data),
        error: (err) => console.error('Failed to load departments', err)
      });
  }

  onFormSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    this.isSubmitting.set(true);
    const payload: CreateDesignationRequest = {
      title: this.form.value.title,
      departmentId: this.form.value.departmentId
    };

    this.designationService.create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.router.navigate(['/designations']);
        },
        error: (err) => {
          console.error('Failed to create designation', err);
          this.isSubmitting.set(false);
        }
      });
  }

  onCancel(): void {
    this.router.navigate(['/designations']);
  }
}
