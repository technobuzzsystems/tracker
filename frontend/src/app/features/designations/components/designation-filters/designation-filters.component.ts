import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { FormsModule } from '@angular/forms';

import { SearchBoxComponent } from '../../../../shared/components/search-box/search-box.component';
import { Department } from '../../../employees/models/organization.model';
import { DesignationFilters } from '../../models/designation.model';

@Component({
  selector: 'app-designation-filters',
  standalone: true,
  imports: [
    CommonModule,
    MatFormFieldModule,
    MatSelectModule,
    FormsModule
  ],
  templateUrl: './designation-filters.component.html',
  styleUrls: ['./designation-filters.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DesignationFiltersComponent {
  departments = input<Department[]>([]);
  currentFilters = input<DesignationFilters>({ search: '', department_id: '' });
  
  filtersChange = output<DesignationFilters>();

  onSearch(search: string): void {
    this.filtersChange.emit({
      ...this.currentFilters(),
      search
    });
  }

  onDepartmentChange(department_id: string): void {
    this.filtersChange.emit({
      ...this.currentFilters(),
      department_id
    });
  }
}
