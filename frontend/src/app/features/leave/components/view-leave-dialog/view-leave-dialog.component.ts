import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogModule, MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';

import { LeaveRequest } from '../../models/leave.model';
import { LeaveStatusBadgeComponent } from '../leave-status-badge/leave-status-badge.component';

@Component({
  selector: 'app-view-leave-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatDividerModule,
    MatIconModule,
    LeaveStatusBadgeComponent
  ],
  templateUrl: './view-leave-dialog.component.html',
  styleUrls: ['./view-leave-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ViewLeaveDialogComponent {
  private dialogRef = inject(MatDialogRef<ViewLeaveDialogComponent>);
  data = inject(MAT_DIALOG_DATA) as LeaveRequest;

  onClose(): void {
    this.dialogRef.close();
  }

  /**
   * Format a date string (YYYY-MM-DD or ISO) → readable date.
   * Backend returns from_date / to_date as YYYY-MM-DD strings.
   */
  formatDate(dateString: string | undefined): string {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  /**
   * Format a datetime string → readable date + time.
   * Backend returns created_at / updated_at / approved_at as ISO datetime strings.
   */
  formatDateTime(dateString: string | undefined): string {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Human-readable label for total days.
   * Uses total_days from the backend DB column.
   */
  getDaysLabel(): string {
    const days = this.data?.total_days;
    if (!days && days !== 0) return '—';
    if (days === 0.5) return 'Half Day';
    return `${days} ${days === 1 ? 'Day' : 'Days'}`;
  }
}
