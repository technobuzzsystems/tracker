import { Component, OnInit, inject, signal, computed, effect, DestroyRef, ChangeDetectionStrategy, ViewChild, TemplateRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';

import { PageHeaderComponent, HeaderActionButton } from '../../../../shared/components/page-header/page-header.component';
import { SearchBoxComponent } from '../../../../shared/components/search-box/search-box.component';
import { DataTableComponent, DataTableColumn, DataTableRowAction, DataTableActionEvent } from '../../../../shared/components/data-table/data-table.component';
import { PaginationComponent, PageChangeEvent } from '../../../../shared/components/pagination/pagination.component';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';

import { DepartmentService } from '../../services/department.service';
import { Department, DepartmentFilters, DepartmentQueryParams, DepartmentSortState } from '../../models/department.model';
import { DEPARTMENTS_CONSTANTS } from '../../departments.constants';
import { EmployeeService } from '../../../employees/services/employee.service';

@Component({
  selector: 'app-department-list',
  standalone: true,
  imports: [
    CommonModule,
    PaginationComponent
  ],
  templateUrl: './department-list.component.html',
  styleUrls: ['./department-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DepartmentListComponent implements OnInit {
  private departmentService = inject(DepartmentService);
  private employeeService = inject(EmployeeService);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private destroyRef = inject(DestroyRef);

  departments = signal<Department[]>([]);
  totalRecords = signal<number>(0);
  isLoading = signal<boolean>(false);
  error = signal<string | null>(null);
  totalEmployeesCount = signal<number>(0);

  filters = signal<DepartmentFilters>({ search: '' });
  sortState = signal<DepartmentSortState>({ active: '', direction: '' });
  pageIndex = signal<number>(0);
  pageSize = signal<number>(DEPARTMENTS_CONSTANTS.DEFAULT_PAGE_SIZE);

  readonly actionButtons: HeaderActionButton[] = [
    { id: 'add', label: 'Add Department', icon: 'domain_add', color: 'primary', variant: 'flat' }
  ];

  columns: DataTableColumn<Department>[] = [];

  readonly tableActions: DataTableRowAction<Department>[] = [
    { id: 'view', icon: 'visibility', label: 'View', color: 'primary' },
    { id: 'edit', icon: 'edit', label: 'Edit' },
    { id: 'delete', icon: 'delete', label: 'Delete', color: 'warn' }
  ];

  queryParams = computed<DepartmentQueryParams>(() => ({
    search: this.filters().search || undefined,
    page: this.pageIndex() + 1,
    limit: this.pageSize(),
    sortBy: this.sortState().active || undefined,
    sortOrder: this.sortState().direction || undefined
  }));

  constructor() {
    effect(() => {
      this.loadDepartments(this.queryParams());
    });
  }

  ngOnInit(): void {
    this.columns = [
      { key: 'department_code', label: 'Department Code', sortable: true },
      { key: 'name', label: 'Department Name', sortable: true },
      { key: 'description', label: 'Description', sortable: false },
      { key: 'created_at', label: 'Created Date', type: 'date', sortable: true },
      { key: 'updated_at', label: 'Updated Date', type: 'date', sortable: true }
    ];

    this.employeeService.getAll({ page: 1, limit: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.totalEmployeesCount.set(res.data.pagination.total);
        }
      });
  }

  private loadDepartments(params: DepartmentQueryParams): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.departmentService.getAll(params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.departments.set(res.data.departments);
          this.totalRecords.set(res.data.pagination.total);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.error.set(err.message || 'An error occurred while fetching departments.');
          this.isLoading.set(false);
        }
      });
  }

  onHeaderAction(actionId: string): void {
    if (actionId === 'add') {
      this.router.navigate(['/departments/add']);
    }
  }

  onSearch(searchTerm: string): void {
    this.filters.set({ search: searchTerm });
    this.pageIndex.set(0);
  }

  onSortChange(sort: Sort): void {
    this.sortState.set({ active: sort.active, direction: sort.direction });
  }

  onPageChange(event: PageChangeEvent): void {
    this.pageIndex.set(event.pageIndex);
  }

  onPageSizeChange(event: PageChangeEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(0);
  }

  onRefresh(): void {
    this.loadDepartments(this.queryParams());
  }

  onTableAction(event: DataTableActionEvent<Department>): void {
    const dept = event.row;
    switch (event.actionId) {
      case 'view':
        this.router.navigate(['/departments', dept.id]);
        break;
      case 'edit':
        this.router.navigate(['/departments', dept.id, 'edit']);
        break;
      case 'delete':
        this.confirmDelete(dept);
        break;
    }
  }

  private confirmDelete(department: Department): void {
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        ...DEPARTMENTS_CONSTANTS.DELETE_DIALOG_CONFIG,
        message: `Are you sure you want to delete ${department.name}?`,
      }
    });

    dialogRef.afterClosed().subscribe((confirmed: boolean) => {
      if (confirmed) {
        this.isLoading.set(true);
        this.departmentService.delete(department.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.loadDepartments(this.queryParams());
            },
            error: (err) => {
              console.error('Failed to delete department', err);
              this.error.set(err.message || 'Failed to delete department.');
              this.isLoading.set(false);
            }
          });
      }
    });
  }
}
