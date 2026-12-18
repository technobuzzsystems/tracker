import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { PayrollRun } from '../../models/payroll.model';

export interface PayrollRunViewDialogData {
  payrollRun: PayrollRun;
}

@Component({
  selector: 'app-payroll-run-view-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    DatePipe
  ],
  templateUrl: './payroll-run-view-dialog.component.html',
  styleUrls: ['./payroll-run-view-dialog.component.scss']
})
export class PayrollRunViewDialogComponent {
  public data: PayrollRunViewDialogData = inject(MAT_DIALOG_DATA);

  getMonthName(month: number): string {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return months[month - 1] || month.toString();
  }
}
