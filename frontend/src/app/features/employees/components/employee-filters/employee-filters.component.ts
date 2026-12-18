import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatOptionModule } from '@angular/material/core';
import { Department } from '../../models/organization.model';
import { EmployeeFilters, EmployeeStatus } from '../../models/employee.model';
import { SearchBoxComponent } from '../../../../shared/components/search-box/search-box.component';
import { EMPLOYEES_CONSTANTS } from '../../employees.constants';

@Component({
  selector: 'app-employee-filters',
  standalone: true,
  imports: [
    CommonModule,
    MatSelectModule,
    MatFormFieldModule,
    MatOptionModule,
    SearchBoxComponent
  ],
  templateUrl: './employee-filters.component.html',
  styleUrls: ['./employee-filters.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmployeeFiltersComponent {
  departments = input<Department[]>([]);
  currentFilters = input<EmployeeFilters>({ search: '', departmentId: '', status: '', employmentType: '' });
  
  filtersChange = output<EmployeeFilters>();

  readonly statusOptions = EMPLOYEES_CONSTANTS.EMPLOYEE_STATUS_OPTIONS;

  onSearch(searchTerm: string): void {
    this.emitChange({ search: searchTerm });
  }

  onDepartmentChange(departmentId: string): void {
    this.emitChange({ departmentId });
  }

  onStatusChange(status: EmployeeStatus | ''): void {
    this.emitChange({ status });
  }

  private emitChange(partialFilter: Partial<EmployeeFilters>): void {
    this.filtersChange.emit({
      ...this.currentFilters(),
      ...partialFilter
    });
  }
}
