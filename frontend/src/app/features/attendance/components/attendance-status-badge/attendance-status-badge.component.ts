import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { AttendanceStatus } from '../../models/attendance.model';

interface StatusConfig {
  icon: string;
  label: string;
  colorClass: string;
}

/**
 * AttendanceStatusBadgeComponent
 *
 * Displays a colored badge for attendance statuses.
 * Mirrors the pattern of EmployeeStatusBadgeComponent.
 *
 * Supported statuses: present | absent | half_day | on_leave
 */
@Component({
  selector: 'app-attendance-status-badge',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './attendance-status-badge.component.html',
  styleUrls: ['./attendance-status-badge.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AttendanceStatusBadgeComponent {
  status = input.required<AttendanceStatus | string>();
  size = input<'small' | 'medium'>('medium');

  readonly config = computed<StatusConfig>(() => {
    switch (this.status()) {
      case 'present':
        return { icon: 'check_circle', label: 'Present', colorClass: 'present' };
      case 'absent':
        return { icon: 'cancel', label: 'Absent', colorClass: 'absent' };
      case 'half_day':
        return { icon: 'timelapse', label: 'Half Day', colorClass: 'half_day' };
      case 'on_leave':
        return { icon: 'event_busy', label: 'On Leave', colorClass: 'on_leave' };
      case 'paid_leave':
        return { icon: 'event_available', label: 'Paid Leave', colorClass: 'paid_leave' };
      case 'unpaid_leave':
        return { icon: 'event_busy', label: 'Unpaid Leave', colorClass: 'unpaid_leave' };
      case 'holiday':
        return { icon: 'celebration', label: 'Holiday', colorClass: 'holiday' };
      case 'weekly_off':
        return { icon: 'weekend', label: 'Weekly Off', colorClass: 'weekly_off' };
      default:
        return { icon: 'help', label: String(this.status() || 'Unknown'), colorClass: 'unknown' };
    }
  });

  get badgeClass(): string {
    return `att-status-badge att-status-badge--${this.config().colorClass} att-status-badge--${this.size()}`;
  }
}
