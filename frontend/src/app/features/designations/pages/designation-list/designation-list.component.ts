import { Component, OnInit, inject, signal, computed, effect, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';

import { PageHeaderComponent, HeaderActionButton } from '../../../../shared/components/page-header/page-header.component';
import { DesignationFiltersComponent } from '../../components/designation-filters/designation-filters.component';
import { DataTableComponent, DataTableColumn, DataTableRowAction, DataTableActionEvent } from '../../../../shared/components/data-table/data-table.component';
import { PaginationComponent, PageChangeEvent } from '../../../../shared/components/pagination/pagination.component';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';

import { DesignationService } from '../../services/designation.service';
import { OrganizationService } from '../../../employees/services/organization.service';
import { EmployeeService } from '../../../employees/services/employee.service';
import { Designation, DesignationFilters, DesignationQueryParams, DesignationSortState } from '../../models/designation.model';
import { Department } from '../../../employees/models/organization.model';
import { DESIGNATIONS_CONSTANTS } from '../../designations.constants';

@Component({
  selector: 'app-designation-list',
  standalone: true,
  imports: [
    CommonModule,
    DesignationFiltersComponent,
    PaginationComponent
  ],
  templateUrl: './designation-list.component.html',
  styleUrls: ['./designation-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DesignationListComponent implements OnInit {
  private designationService = inject(DesignationService);
  private orgService = inject(OrganizationService);
  private employeeService = inject(EmployeeService);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private destroyRef = inject(DestroyRef);

  designations = signal<Designation[]>([]);
  totalRecords = signal<number>(0);
  isLoading = signal<boolean>(false);
  error = signal<string | null>(null);
  totalEmployeesCount = signal<number>(0);

  departments = signal<Department[]>([]);

  filters = signal<DesignationFilters>({ search: '', department_id: '' });
  sortState = signal<DesignationSortState>({ active: '', direction: '' });
  pageIndex = signal<number>(0);
  pageSize = signal<number>(DESIGNATIONS_CONSTANTS.DEFAULT_PAGE_SIZE);

  readonly actionButtons: HeaderActionButton[] = [
    { id: 'add', label: 'Add Designation', icon: 'badge', color: 'primary', variant: 'flat' }
  ];

  columns: DataTableColumn<Designation>[] = [];

  readonly tableActions: DataTableRowAction<Designation>[] = [
    { id: 'view', icon: 'visibility', label: 'View', color: 'primary' },
    { id: 'edit', icon: 'edit', label: 'Edit' },
    { id: 'delete', icon: 'delete', label: 'Delete', color: 'warn' }
  ];

  queryParams = computed<DesignationQueryParams>(() => ({
    search: this.filters().search || undefined,
    department_id: this.filters().department_id || undefined,
    page: this.pageIndex() + 1,
    limit: this.pageSize(),
    sortBy: this.sortState().active || undefined,
    sortOrder: this.sortState().direction || undefined
  }));

  constructor() {
    effect(() => {
      this.loadDesignations(this.queryParams());
    });
  }

  ngOnInit(): void {
    this.columns = [
      { key: 'title', label: 'Title', sortable: true },
      { key: 'department_name', label: 'Department', sortable: true },
      { key: 'created_at', label: 'Created Date', type: 'date', sortable: true }
    ];

    this.employeeService.getAll({ page: 1, limit: 1 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.totalEmployeesCount.set(res.data.pagination.total);
        }
      });

    this.loadDepartments();
  }

  private loadDepartments(): void {
    this.orgService.getDepartments()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.departments.set(res.data),
        error: (err) => console.error('Failed to load departments', err)
      });
  }

  private loadDesignations(params: DesignationQueryParams): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.designationService.getAll(params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.designations.set(res.data.designations);
          this.totalRecords.set(res.data.pagination.total);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.error.set(err.message || 'An error occurred while fetching designations.');
          this.isLoading.set(false);
        }
      });
  }

  onHeaderAction(actionId: string): void {
    if (actionId === 'add') {
      this.router.navigate(['/designations/add']);
    }
  }

  onFiltersChange(newFilters: DesignationFilters): void {
    this.filters.set(newFilters);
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
    this.loadDesignations(this.queryParams());
  }

  onTableAction(event: DataTableActionEvent<Designation>): void {
    const des = event.row;
    switch (event.actionId) {
      case 'view':
        this.router.navigate(['/designations', des.id]);
        break;
      case 'edit':
        this.router.navigate(['/designations', des.id, 'edit']);
        break;
      case 'delete':
        this.confirmDelete(des);
        break;
    }
  }

  private confirmDelete(designation: Designation): void {
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        ...DESIGNATIONS_CONSTANTS.DELETE_DIALOG_CONFIG,
        message: `Are you sure you want to delete ${designation.title}?`,
      }
    });

    dialogRef.afterClosed().subscribe((confirmed: boolean) => {
      if (confirmed) {
        this.isLoading.set(true);
        this.designationService.delete(designation.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.loadDesignations(this.queryParams());
            },
            error: (err) => {
              console.error('Failed to delete designation', err);
              this.error.set(err.message || 'Failed to delete designation.');
              this.isLoading.set(false);
            }
          });
      }
    });
  }
}
