import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { EmployeeStatus } from '../../models/employee.model';

@Component({
  selector: 'app-employee-status-badge',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './employee-status-badge.component.html',
  styleUrls: ['./employee-status-badge.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmployeeStatusBadgeComponent {
  status = input.required<EmployeeStatus>();
  size = input<'small' | 'medium'>('medium');

  readonly config = computed(() => {
    switch (this.status()) {
      case 'active':
        return { icon: 'check_circle', label: 'Active', colorClass: 'active' };
      case 'terminated':
        return { icon: 'cancel', label: 'Terminated', colorClass: 'terminated' };
      case 'on_leave':
        return { icon: 'event_busy', label: 'On Leave', colorClass: 'on_leave' };
      default:
        return { icon: 'help', label: 'Unknown', colorClass: 'unknown' };
    }
  });

  get badgeClass(): string {
    return `status-badge status-badge--${this.config().colorClass} status-badge--${this.size()}`;
  }
}
