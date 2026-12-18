import { Component, Inject, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { NotificationService } from '../../../../core/services/notification.service';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';

@Component({
  selector: 'app-template-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatSelectModule,
    MatProgressSpinnerModule
  ],
  template: `
    <h2 mat-dialog-title>{{ data?.id ? 'Edit Template' : 'Create Template' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="template-form">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Module</mat-label>
          <mat-select formControlName="module">
            <mat-option value="Leave">Leave</mat-option>
            <mat-option value="Payroll">Payroll</mat-option>
            <mat-option value="Attendance">Attendance</mat-option>
            <mat-option value="Loan">Loan</mat-option>
            <mat-option value="Performance">Performance</mat-option>
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Notification Type (Event)</mat-label>
          <input matInput formControlName="notification_type" placeholder="e.g., Leave Applied, Payslip Generated">
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Title</mat-label>
          <input matInput formControlName="title" placeholder="Notification Title">
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Message Template</mat-label>
          <textarea matInput formControlName="message" rows="4" placeholder="Use {{'{{'}}variables{{'}}'}} for dynamic data"></textarea>
          <mat-hint>Example: Your leave request for {{'{{'}}leaveType{{'}}'}} is approved.</mat-hint>
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Channel</mat-label>
          <mat-select formControlName="channel">
            <mat-option value="IN_APP">In-App Only</mat-option>
            <mat-option value="EMAIL">Email Only</mat-option>
            <mat-option value="SMS">SMS Only</mat-option>
            <mat-option value="ALL">All Available Channels</mat-option>
          </mat-select>
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close [disabled]="isSaving">Cancel</button>
      <button mat-flat-button color="primary" (click)="save()" [disabled]="form.invalid || isSaving">
        <mat-spinner diameter="20" *ngIf="isSaving" style="display:inline-block; margin-right: 8px; vertical-align: middle;"></mat-spinner>
        {{ isSaving ? 'Saving...' : 'Save Template' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [`
    .template-form { display: flex; flex-direction: column; gap: 16px; margin-top: 16px; }
    .full-width { width: 100%; }
  `]
})
export class TemplateDialogComponent implements OnInit {
  private fb = inject(FormBuilder);
  private notificationService = inject(NotificationService);
  private snackBar = inject(MatSnackBar);

  form!: FormGroup;
  isSaving = false;

  constructor(
    public dialogRef: MatDialogRef<TemplateDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any
  ) {}

  ngOnInit() {
    this.form = this.fb.group({
      module: [this.data?.module || '', Validators.required],
      notification_type: [this.data?.notification_type || '', Validators.required],
      title: [this.data?.title || '', Validators.required],
      message: [this.data?.message || '', Validators.required],
      channel: [this.data?.channel || 'IN_APP', Validators.required]
    });
  }

  save() {
    if (this.form.invalid) return;
    this.isSaving = true;
    const req = this.data?.id 
      ? this.notificationService.updateTemplate(this.data.id, this.form.value)
      : this.notificationService.createTemplate(this.form.value);

    req.subscribe({
      next: (res: any) => {
        this.isSaving = false;
        this.snackBar.open('Template saved successfully', 'Close', { duration: 3000 });
        this.dialogRef.close(true);
      },
      error: (err: any) => {
        this.isSaving = false;
        this.snackBar.open(err.error?.message || 'Failed to save template', 'Close', { duration: 3000 });
      }
    });
  }
}
