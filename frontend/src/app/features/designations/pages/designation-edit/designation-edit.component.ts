import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { DesignationFormComponent } from '../../components/designation-form/designation-form.component';
import { DesignationService } from '../../services/designation.service';
import { OrganizationService } from '../../../employees/services/organization.service';
import { Department } from '../../../employees/models/organization.model';
import { UpdateDesignationRequest } from '../../models/designation.model';

@Component({
  selector: 'app-designation-edit',
  standalone: true,
  imports: [CommonModule, PageHeaderComponent, DesignationFormComponent],
  templateUrl: './designation-edit.component.html',
  styleUrls: ['./designation-edit.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DesignationEditComponent implements OnInit {
  private fb = inject(FormBuilder);
  private designationService = inject(DesignationService);
  private orgService = inject(OrganizationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  form!: FormGroup;
  departments = signal<Department[]>([]);
  isLoading = signal<boolean>(true);
  isSubmitting = signal<boolean>(false);
  designationId = signal<string>('');

  ngOnInit(): void {
    this.buildForm();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.designationId.set(id);
      this.loadData(id);
    } else {
      this.router.navigate(['/designations']);
    }
  }

  private buildForm(): void {
    this.form = this.fb.group({
      title: ['', [Validators.required, Validators.maxLength(100)]],
      departmentId: ['', Validators.required]
    });
  }

  private loadData(id: string): void {
    this.isLoading.set(true);
    
    // Load departments first, then designation
    this.orgService.getDepartments()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (deptRes) => {
          this.departments.set(deptRes.data);
          
          this.designationService.getById(id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (res) => {
                const designation = res.data;
                this.form.patchValue({
                  title: designation.title,
                  departmentId: designation.department_id
                });
                this.isLoading.set(false);
              },
              error: (err) => {
                console.error('Failed to load designation data', err);
                this.isLoading.set(false);
                this.router.navigate(['/designations']);
              }
            });
        },
        error: (err) => {
          console.error('Failed to load departments', err);
          this.isLoading.set(false);
          this.router.navigate(['/designations']);
        }
      });
  }

  onFormSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    this.isSubmitting.set(true);
    const payload: UpdateDesignationRequest = {
      title: this.form.value.title,
      departmentId: this.form.value.departmentId
    };

    this.designationService.update(this.designationId(), payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.router.navigate(['/designations']);
        },
        error: (err) => {
          console.error('Failed to update designation', err);
          this.isSubmitting.set(false);
        }
      });
  }

  onCancel(): void {
    this.router.navigate(['/designations']);
  }
}
