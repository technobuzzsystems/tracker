import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { FormBuilder, ReactiveFormsModule, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-credentials-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    ReactiveFormsModule,
    MatSnackBarModule
  ],
  template: `
    <div class="dialog-header">
      <h2 mat-dialog-title class="dialog-title">
        <mat-icon class="title-icon">manage_accounts</mat-icon> 
        Account Settings
      </h2>
      <button mat-icon-button mat-dialog-close class="close-btn" aria-label="Close dialog">
        <mat-icon>close</mat-icon>
      </button>
    </div>
    
    <form [formGroup]="form" (ngSubmit)="onSubmit()">
      <mat-dialog-content class="dialog-content">
        
        <div class="info-box">
          <mat-icon class="info-icon">info</mat-icon>
          <p>Update your login credentials below. You will be asked to log in again if you change your email or password.</p>
        </div>
        
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Username (Email)</mat-label>
          <mat-icon matPrefix>email</mat-icon>
          <input matInput type="email" formControlName="email" placeholder="Enter your email">
          <mat-error *ngIf="form.get('email')?.hasError('email')">
            Please enter a valid email address
          </mat-error>
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Current Password (Required)</mat-label>
          <mat-icon matPrefix>lock</mat-icon>
          <input matInput [type]="hideCurrentPassword() ? 'password' : 'text'" formControlName="currentPassword" placeholder="Enter current password">
          <button mat-icon-button matSuffix (click)="hideCurrentPassword.set(!hideCurrentPassword())" type="button">
            <mat-icon>{{hideCurrentPassword() ? 'visibility_off' : 'visibility'}}</mat-icon>
          </button>
          <mat-error *ngIf="form.get('currentPassword')?.hasError('required')">
            Current password is required to save changes
          </mat-error>
        </mat-form-field>

        <div class="divider">
          <span>Change Password (Optional)</span>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>New Password</mat-label>
          <mat-icon matPrefix>vpn_key</mat-icon>
          <input matInput [type]="hideNewPassword() ? 'password' : 'text'" formControlName="newPassword" placeholder="Enter new password">
          <button mat-icon-button matSuffix (click)="hideNewPassword.set(!hideNewPassword())" type="button">
            <mat-icon>{{hideNewPassword() ? 'visibility_off' : 'visibility'}}</mat-icon>
          </button>
          <mat-error *ngIf="form.get('newPassword')?.hasError('minlength')">
            Password must be at least 6 characters
          </mat-error>
        </mat-form-field>
        
        <mat-form-field appearance="outline" class="full-width" *ngIf="form.get('newPassword')?.value">
          <mat-label>Confirm New Password</mat-label>
          <mat-icon matPrefix>vpn_key</mat-icon>
          <input matInput [type]="hideConfirmPassword() ? 'password' : 'text'" formControlName="confirmPassword" placeholder="Confirm new password">
          <button mat-icon-button matSuffix (click)="hideConfirmPassword.set(!hideConfirmPassword())" type="button">
            <mat-icon>{{hideConfirmPassword() ? 'visibility_off' : 'visibility'}}</mat-icon>
          </button>
          <mat-error *ngIf="form.hasError('passwordMismatch')">
            Passwords do not match
          </mat-error>
        </mat-form-field>

      </mat-dialog-content>
      
      <mat-dialog-actions align="end" class="dialog-actions">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button color="primary" type="submit" [disabled]="form.invalid || isLoading()" class="save-btn">
          <mat-icon *ngIf="isLoading()" class="spinner">sync</mat-icon>
          <span>Save Changes</span>
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: [`
    .dialog-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 24px 0 24px;
    }
    
    .dialog-title {
      margin: 0;
      display: flex;
      align-items: center;
      font-size: 20px;
      font-weight: 500;
      color: #333;
    }
    
    .title-icon {
      margin-right: 8px;
      color: #1976d2;
    }
    
    .close-btn {
      margin-top: -8px;
      margin-right: -8px;
      color: #777;
    }

    .dialog-content {
      padding: 20px 24px !important;
      display: flex;
      flex-direction: column;
      gap: 16px;
      overflow-y: visible !important;
    }
    
    .info-box {
      display: flex;
      align-items: flex-start;
      background-color: #e3f2fd;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 8px;
    }
    
    .info-icon {
      color: #1976d2;
      margin-right: 12px;
      font-size: 20px;
      width: 20px;
      height: 20px;
    }
    
    .info-box p {
      margin: 0;
      color: #0d47a1;
      font-size: 13.5px;
      line-height: 1.4;
    }
    
    .full-width {
      width: 100%;
    }
    
    mat-icon[matPrefix] {
      margin-right: 8px;
      color: #757575;
    }
    
    .divider {
      display: flex;
      align-items: center;
      text-align: center;
      color: #757575;
      font-size: 13px;
      margin: 4px 0;
    }
    
    .divider::before,
    .divider::after {
      content: '';
      flex: 1;
      border-bottom: 1px solid #e0e0e0;
    }
    
    .divider span {
      padding: 0 10px;
    }
    
    .dialog-actions {
      padding: 0 24px 20px 24px !important;
      margin-bottom: 0;
    }
    
    .save-btn {
      padding: 0 24px;
      border-radius: 4px;
    }
    
    .spinner {
      animation: spin 1s linear infinite;
    }
    
    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
  `]
})
export class CredentialsDialogComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private dialogRef = inject(MatDialogRef<CredentialsDialogComponent>);
  private snackBar = inject(MatSnackBar);

  isLoading = signal(false);
  hideCurrentPassword = signal(true);
  hideNewPassword = signal(true);
  hideConfirmPassword = signal(true);

  // Initialize with current user's email
  currentUser = this.authService.getCurrentUser();

  form = this.fb.group({
    email: [this.currentUser()?.email || '', [Validators.email]],
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.minLength(6)]],
    confirmPassword: ['']
  }, { validators: this.passwordMatchValidator });

  passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const newPassword = control.get('newPassword')?.value;
    const confirmPassword = control.get('confirmPassword')?.value;

    if (newPassword && newPassword !== confirmPassword) {
      control.get('confirmPassword')?.setErrors({ passwordMismatch: true });
      return { passwordMismatch: true };
    } else {
      // Clear the error if they match
      if (control.get('confirmPassword')?.hasError('passwordMismatch')) {
        control.get('confirmPassword')?.setErrors(null);
      }
      return null;
    }
  }

  onSubmit() {
    if (this.form.invalid) return;

    const values = this.form.value;
    
    // Check if anything actually changed
    const emailChanged = values.email && values.email !== this.currentUser()?.email;
    const hasNewPassword = !!values.newPassword;

    if (!emailChanged && !hasNewPassword) {
      this.dialogRef.close();
      return;
    }

    this.isLoading.set(true);

    this.authService.updateCredentials({
      email: values.email || undefined,
      currentPassword: values.currentPassword!,
      newPassword: values.newPassword || undefined
    }).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.snackBar.open('Credentials updated successfully. Please login again.', 'Close', { duration: 5000 });
        this.dialogRef.close(true);
        // Force logout to re-authenticate with new credentials
        setTimeout(() => this.authService.logout(), 1000);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.snackBar.open(err.userFriendly || err.message || 'Failed to update credentials', 'Close', { duration: 3000 });
      }
    });
  }
}
