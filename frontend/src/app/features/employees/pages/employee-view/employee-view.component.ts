import { Component, OnInit, inject, signal, computed, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { EmployeeStatusBadgeComponent } from '../../components/employee-status-badge/employee-status-badge.component';
import { EmployeeService } from '../../services/employee.service';
import { SalaryStructureService } from '../../services/salary-structure.service';
import { Employee } from '../../models/employee.model';
import { SalaryStructure } from '../../models/salary-structure.model';
import { SalaryStructureDialogComponent } from '../../components/salary-structure-dialog/salary-structure-dialog.component';
import { LoadingSpinnerComponent } from '../../../../shared/components/loading-spinner/loading-spinner.component';
import { HeaderActionButton } from '../../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-employee-view',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatDividerModule,
    MatButtonModule,
    MatIconModule,
    PageHeaderComponent,
    EmployeeStatusBadgeComponent,
    LoadingSpinnerComponent,
    DatePipe
  ],
  templateUrl: './employee-view.component.html',
  styleUrls: ['./employee-view.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmployeeViewComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private employeeService = inject(EmployeeService);
  private salaryService = inject(SalaryStructureService);
  private destroyRef = inject(DestroyRef);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);

  employee = signal<Employee | null>(null);
  isLoading = signal<boolean>(true);
  error = signal<string | null>(null);

  salaryStructure = signal<SalaryStructure | null>(null);
  salaryLoading = signal<boolean>(false);
  salaryError = signal<string | null>(null);

  readonly actionButtons = computed<HeaderActionButton[]>(() => {
    const buttons: HeaderActionButton[] = [
      { id: 'edit', label: 'Edit Employee', icon: 'edit', color: 'primary', variant: 'flat' }
    ];

    if (!this.isLoading() && !this.salaryLoading()) {
      if (this.salaryStructure()) {
        buttons.push({ id: 'edit-salary', label: 'Edit Salary', icon: 'attach_money', color: 'accent', variant: 'stroked' });
      } else {
        buttons.push({ id: 'assign-salary', label: 'Assign Salary', icon: 'add_circle', color: 'accent', variant: 'flat' });
      }
    }

    return buttons;
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadEmployee(id);
    } else {
      this.router.navigate(['/employees']);
    }
  }

  private loadEmployee(id: string): void {
    this.isLoading.set(true);
    this.employeeService.getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.employee.set(res.data);
          this.isLoading.set(false);
          this.loadSalaryStructure(id);
        },
        error: (err) => {
          this.error.set(err.message || 'Failed to load employee details.');
          this.isLoading.set(false);
        }
      });
  }

  private loadSalaryStructure(id: string): void {
    this.salaryLoading.set(true);
    this.salaryError.set(null);
    this.salaryService.get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.salaryStructure.set(res.data);
          this.salaryLoading.set(false);
        },
        error: (err) => {
          if (err.status === 404) {
            // 404 means not assigned yet, which is a valid state
            this.salaryStructure.set(null);
          } else {
            this.salaryError.set(err.error?.message || 'Failed to load salary structure.');
          }
          this.salaryLoading.set(false);
        }
      });
  }

  get fullName(): string {
    const emp = this.employee();
    if (!emp) return '';
    return `${emp.first_name} ${emp.last_name}`;
  }

  onAction(actionId: string): void {
    const emp = this.employee();
    if (!emp) return;

    if (actionId === 'edit') {
      this.router.navigate(['/employees', emp.id, 'edit']);
    } else if (actionId === 'assign-salary' || actionId === 'edit-salary') {
      const dialogRef = this.dialog.open(SalaryStructureDialogComponent, {
        width: '600px',
        disableClose: true,
        data: {
          employeeId: emp.id,
          salaryStructure: this.salaryStructure()
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result?.changed) {
          this.loadSalaryStructure(emp.id);
        }
      });
    }
  }

  onBack(): void {
    this.router.navigate(['/employees']);
  }
}
