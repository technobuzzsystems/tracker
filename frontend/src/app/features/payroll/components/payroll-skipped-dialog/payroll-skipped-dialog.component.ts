import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { SkippedEmployee } from '../../models/payroll.model';

export interface PayrollSkippedDialogData {
  skippedEmployees: SkippedEmployee[];
}

@Component({
  selector: 'app-payroll-skipped-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule
  ],
  templateUrl: './payroll-skipped-dialog.component.html',
  styleUrls: ['./payroll-skipped-dialog.component.scss']
})
export class PayrollSkippedDialogComponent {
  public data: PayrollSkippedDialogData = inject(MAT_DIALOG_DATA);
}
