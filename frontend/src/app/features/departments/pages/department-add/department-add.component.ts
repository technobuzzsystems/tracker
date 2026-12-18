import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { DepartmentFormComponent } from '../../components/department-form/department-form.component';
import { DepartmentService } from '../../services/department.service';
import { CreateDepartmentRequest } from '../../models/department.model';
import { AuthService } from '../../../../core/services/auth.service';
import { CompanyService } from '../../../../core/services/company.service';

@Component({
  selector: 'app-department-add',
  standalone: true,
  imports: [CommonModule, PageHeaderComponent, DepartmentFormComponent],
  templateUrl: './department-add.component.html',
  styleUrls: ['./department-add.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DepartmentAddComponent implements OnInit {
  private fb = inject(FormBuilder);
  private departmentService = inject(DepartmentService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private authService = inject(AuthService);
  private companyService = inject(CompanyService);

  form!: FormGroup;
  isSubmitting = signal<boolean>(false);
  companies = signal<any[]>([]);
  isSuperAdmin = signal<boolean>(false);

  ngOnInit(): void {
    const user = this.authService.getCurrentUser()();
    const role = (user as any)?.role || '';
    this.isSuperAdmin.set(role === 'SUPER_ADMIN');
    this.buildForm();
    if (this.isSuperAdmin()) {
      this.loadCompanies();
    }
  }

  private loadCompanies(): void {
    this.companyService.getCompanies({ limit: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res: any) => {
          this.companies.set(res?.data?.companies || res?.data || []);
        },
        error: () => {}
      });
  }

  private buildForm(): void {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      description: ['', [Validators.maxLength(500)]],
      companyId: [null]
    });
    if (this.isSuperAdmin()) {
      this.form.get('companyId')?.setValidators([Validators.required]);
      this.form.get('companyId')?.updateValueAndValidity();
    }
  }

  onFormSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    this.isSubmitting.set(true);
    const raw = this.form.value;
    const payload: CreateDepartmentRequest = {
      name: raw.name,
      description: raw.description || null,
      companyId: raw.companyId || null
    };

    this.departmentService.create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.router.navigate(['/departments']);
        },
        error: (err) => {
          console.error('Failed to create department', err);
          this.isSubmitting.set(false);
        }
      });
  }

  onCancel(): void {
    this.router.navigate(['/departments']);
  }
}
