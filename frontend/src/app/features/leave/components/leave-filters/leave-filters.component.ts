import { Component, ChangeDetectionStrategy, input, output, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatOptionModule } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { SearchBoxComponent } from '../../../../shared/components/search-box/search-box.component';
import { LeaveFilters, LeaveTypeOption, EmployeeOption } from '../../models/leave.model';
import { LEAVE_CONSTANTS } from '../../leave.constants';

@Component({
  selector: 'app-leave-filters',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatSelectModule,
    MatFormFieldModule,
    MatOptionModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    SearchBoxComponent
  ],
  templateUrl: './leave-filters.component.html',
  styleUrls: ['./leave-filters.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LeaveFiltersComponent implements OnInit {
  // Inputs — populated from parent (leave-list) after API calls
  employees = input<EmployeeOption[]>([]);
  leaveTypes = input<LeaveTypeOption[]>([]);
  currentFilters = input<LeaveFilters>({
    search: '',
    employeeId: '',
    status: ''
  });

  filtersChange = output<LeaveFilters>();

  readonly statusOptions = LEAVE_CONSTANTS.LEAVE_STATUS_OPTIONS;

  filterForm!: FormGroup;

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      search: [this.currentFilters().search || ''],
      employeeId: [this.currentFilters().employeeId || ''],
      leaveTypeId: [''],
      status: [this.currentFilters().status || '']
    });
  }

  onSearch(searchTerm: string): void {
    this.filterForm.get('search')?.setValue(searchTerm, { emitEvent: false });
    this.emitChange({ search: searchTerm });
  }

  onApplyFilters(): void {
    const f = this.filterForm.getRawValue();
    this.filtersChange.emit({
      search: f.search || '',
      employeeId: f.employeeId || '',
      status: f.status || ''
    });
  }

  onReset(): void {
    this.filterForm.reset({
      search: '',
      employeeId: '',
      leaveTypeId: '',
      status: ''
    });
    this.filtersChange.emit({
      search: '',
      employeeId: '',
      status: ''
    });
  }

  private emitChange(partial: Partial<LeaveFilters>): void {
    this.filtersChange.emit({
      ...this.currentFilters(),
      ...partial
    });
  }
}
