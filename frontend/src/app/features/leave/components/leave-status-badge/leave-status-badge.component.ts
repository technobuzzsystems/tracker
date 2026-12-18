import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { LeaveStatus } from '../../models/leave.model';
import { LEAVE_CONSTANTS } from '../../leave.constants';

export type BadgeSize = 'small' | 'medium' | 'large';

@Component({
  selector: 'app-leave-status-badge',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <span [ngClass]="['status-badge', 'status-' + status(), 'size-' + size()]">
      <!-- showIcon is a signal input — must be called as showIcon() -->
      <mat-icon *ngIf="showIcon()" class="status-icon">{{ getIcon() }}</mat-icon>
      <span class="status-label">{{ getLabel() }}</span>
    </span>
  `,
  styles: [`
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 10px;
      border-radius: 4px;
      font-weight: 500;
      font-size: 13px;
      white-space: nowrap;
    }

    .status-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
      line-height: 16px;
    }

    /* ── Status Colours ─────────────────────────────────────── */
    .status-pending {
      background-color: #fff8e1;
      color: #f57f17;
      border: 1px solid #ffe082;
    }

    .status-approved {
      background-color: #e8f5e9;
      color: #2e7d32;
      border: 1px solid #a5d6a7;
    }

    .status-rejected {
      background-color: #ffebee;
      color: #c62828;
      border: 1px solid #ef9a9a;
    }

    .status-cancelled {
      background-color: #f5f5f5;
      color: #616161;
      border: 1px solid #e0e0e0;
    }

    .status-cancellation_requested {
      background-color: #fff3e0;
      color: #e65100;
      border: 1px solid #ffcc80;
    }

    /* ── Sizes ──────────────────────────────────────────────── */
    .size-small {
      padding: 3px 8px;
      font-size: 11px;
      gap: 4px;
    }

    .size-small .status-icon {
      font-size: 13px;
      width: 13px;
      height: 13px;
    }

    .size-medium {
      padding: 5px 10px;
      font-size: 13px;
    }

    .size-large {
      padding: 7px 14px;
      font-size: 14px;
      gap: 6px;
    }

    .size-large .status-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LeaveStatusBadgeComponent {
  /** The leave status to display */
  status = input.required<LeaveStatus | 'cancellation_requested'>();

  /** Visual size of the badge */
  size = input<BadgeSize>('medium');

  /**
   * Whether to show the status icon.
   * NOTE: This is a signal input — always call as showIcon() in templates.
   */
  showIcon = input<boolean>(true);

  getLabel(): string {
    const labels: Record<string, string> = {
      pending:   'Pending',
      approved:  'Approved',
      rejected:  'Rejected',
      cancelled: 'Cancelled',
      cancellation_requested: 'Cancellation Req.'
    };
    return labels[this.status()] ?? this.status();
  }

  getIcon(): string {
    if (this.status() === 'cancellation_requested') return 'cancel_schedule_send';
    return (LEAVE_CONSTANTS.LEAVE_STATUS_ICONS as Record<string, string>)[this.status()] ?? 'help_outline';
  }
}
