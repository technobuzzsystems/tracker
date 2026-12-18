import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { PageHeaderComponent, HeaderActionButton } from '../../../../shared/components/page-header/page-header.component';
import { DepartmentService } from '../../services/department.service';
import { Department } from '../../models/department.model';
import { LoadingSpinnerComponent } from '../../../../shared/components/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-department-view',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatDividerModule,
    MatButtonModule,
    MatIconModule,
    PageHeaderComponent,
    LoadingSpinnerComponent,
    DatePipe
  ],
  templateUrl: './department-view.component.html',
  styleUrls: ['./department-view.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DepartmentViewComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private departmentService = inject(DepartmentService);
  private destroyRef = inject(DestroyRef);

  department = signal<Department | null>(null);
  isLoading = signal<boolean>(true);
  error = signal<string | null>(null);

  readonly actionButtons: HeaderActionButton[] = [
    { id: 'edit', label: 'Edit Department', icon: 'edit', color: 'primary', variant: 'flat' }
  ];

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadDepartment(id);
    } else {
      this.router.navigate(['/departments']);
    }
  }

  private loadDepartment(id: string): void {
    this.isLoading.set(true);
    this.departmentService.getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.department.set(res.data);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.error.set(err.message || 'Failed to load department details.');
          this.isLoading.set(false);
        }
      });
  }

  get departmentName(): string {
    const dept = this.department();
    if (!dept) return '';
    return `${dept.name} (${dept.department_code})`;
  }

  onAction(actionId: string): void {
    if (actionId === 'edit') {
      const dept = this.department();
      if (dept) {
        this.router.navigate(['/departments', dept.id, 'edit']);
      }
    }
  }

  onBack(): void {
    this.router.navigate(['/departments']);
  }
}
