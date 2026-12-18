import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { DepartmentFormComponent } from '../../components/department-form/department-form.component';
import { DepartmentService } from '../../services/department.service';
import { UpdateDepartmentRequest } from '../../models/department.model';

@Component({
  selector: 'app-department-edit',
  standalone: true,
  imports: [CommonModule, PageHeaderComponent, DepartmentFormComponent],
  templateUrl: './department-edit.component.html',
  styleUrls: ['./department-edit.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DepartmentEditComponent implements OnInit {
  private fb = inject(FormBuilder);
  private departmentService = inject(DepartmentService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  form!: FormGroup;
  isLoading = signal<boolean>(true);
  isSubmitting = signal<boolean>(false);
  departmentId = signal<string>('');
  departmentCodeDisplay = signal<string>('');

  ngOnInit(): void {
    this.buildForm();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.departmentId.set(id);
      this.loadData(id);
    } else {
      this.router.navigate(['/departments']);
    }
  }

  private buildForm(): void {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      description: ['', [Validators.maxLength(500)]]
    });
  }

  private loadData(id: string): void {
    this.isLoading.set(true);
    this.departmentService.getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const dept = response.data;
          this.departmentCodeDisplay.set(dept.department_code);
          this.form.patchValue({
            name: dept.name,
            description: dept.description ?? ''
          });
          this.isLoading.set(false);
        },
        error: (err) => {
          console.error('Failed to load department data', err);
          this.isLoading.set(false);
          this.router.navigate(['/departments']);
        }
      });
  }

  onFormSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    this.isSubmitting.set(true);
    const raw = this.form.value;
    const payload: UpdateDepartmentRequest = {
      name: raw.name,
      description: raw.description || null
    };

    this.departmentService.update(this.departmentId(), payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.router.navigate(['/departments']);
        },
        error: (err) => {
          console.error('Failed to update department', err);
          this.isSubmitting.set(false);
        }
      });
  }

  onCancel(): void {
    this.router.navigate(['/departments']);
  }
}
