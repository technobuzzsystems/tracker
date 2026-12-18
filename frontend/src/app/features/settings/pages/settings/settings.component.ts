import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { SettingsService, CompanySettings } from '../../../../core/services/settings.service';
import { AuthService } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatDialog } from '@angular/material/dialog';
import { TemplateDialogComponent } from './template-dialog.component';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    MatCardModule,
    MatTabsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule
  ],
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.scss']
})
export class SettingsComponent implements OnInit {
  private fb = inject(FormBuilder);
  private settingsService = inject(SettingsService);
  private authService = inject(AuthService);
  private snackBar = inject(MatSnackBar);
  private route = inject(ActivatedRoute);
  private notificationService = inject(NotificationService);
  private dialog = inject(MatDialog);

  companyForm!: FormGroup;
  passwordForm!: FormGroup;
  notificationForm!: FormGroup;

  isLoading = signal<boolean>(false);
  isSavingCompany = signal<boolean>(false);
  isSavingPassword = signal<boolean>(false);
  isSavingNotifications = signal<boolean>(false);

  hideCurrent = signal<boolean>(true);
  hideNew = signal<boolean>(true);
  hideConfirm = signal<boolean>(true);

  logoFile = signal<File | null>(null);
  logoPreviewUrl = signal<string | null>(null);

  activeTabIndex = signal<number>(0);
  templates = signal<any[]>([]);
  isAdmin = signal<boolean>(false);
  isSuperAdmin = signal<boolean>(false);
  isBranchAdmin = signal<boolean>(false);

  broadcastForm!: FormGroup;
  isSendingBroadcast = signal<boolean>(false);
  broadcastTargetOptions: {value: string, label: string}[] = [];

  ngOnInit(): void {
    this.initForms();
    this.loadCompanySettings();
    this.loadNotificationSettings();

    const role = this.authService.getCurrentUser()()?.role?.toLowerCase() || '';
    if (role === 'company_admin' || role === 'super_admin' || role === 'company admin' || role === 'super admin') {
      this.isAdmin.set(true);
      this.loadTemplates();
      
      if (role === 'super_admin' || role === 'super admin') {
        this.isSuperAdmin.set(true);
        this.broadcastTargetOptions = [
          {value: 'COMPANY_ADMIN', label: 'Company Admins'}
        ];
      } else {
        this.broadcastTargetOptions = [
          {value: 'BRANCH_ADMIN', label: 'Branch Admins'},
          {value: 'EMPLOYEE', label: 'Employees'}
        ];
      }
    } else if (role === 'branch_admin' || role === 'branch admin') {
      this.isBranchAdmin.set(true);
      this.broadcastTargetOptions = [
        {value: 'EMPLOYEE', label: 'Employees in my Branch'}
      ];
    }

    this.route.queryParams.subscribe(params => {
      const tab = params['tab'];
      if (this.isSuperAdmin()) {
        // Tab indices shifted because Company Profile is hidden
        // 0: Security, 1: Notifications, 2: Templates, 3: Announcements
        if (tab === 'security') this.activeTabIndex.set(0);
        else if (tab === 'notifications') this.activeTabIndex.set(1);
        else if (tab === 'announcements') this.activeTabIndex.set(3);
        else this.activeTabIndex.set(0); // Default to Security
      } else {
        // Normal indices
        // 0: Company, 1: Security, 2: Notifications, 3: Announcements (or Templates if Admin)
        if (tab === 'security') this.activeTabIndex.set(1);
        else if (tab === 'notifications') this.activeTabIndex.set(2);
        else if (tab === 'announcements') this.activeTabIndex.set(this.isAdmin() ? 4 : 3);
        else this.activeTabIndex.set(0);
      }
    });
  }

  private initForms(): void {
    this.companyForm = this.fb.group({
      company_name: ['', Validators.required],
      company_email: ['', [Validators.required, Validators.email]],
      company_phone: [''],
      currency: ['INR'],
      timezone: ['Asia/Kolkata'],
      payroll_cycle: ['Monthly'],
      company_address: [''],
      company_pan: ['']
    });

    this.passwordForm = this.fb.group({
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', Validators.required]
    }, { validators: this.passwordMatchValidator });

    this.notificationForm = this.fb.group({
      email_enabled: [true],
      sms_enabled: [true],
      in_app_enabled: [true],
      push_enabled: [false]
    });

    this.broadcastForm = this.fb.group({
      title: ['', Validators.required],
      message: ['', Validators.required],
      targetRoles: [[], Validators.required]
    });
  }

  private passwordMatchValidator(g: FormGroup) {
    return g.get('newPassword')?.value === g.get('confirmPassword')?.value
      ? null : { mismatch: true };
  }

  private loadCompanySettings(): void {
    this.isLoading.set(true);
    this.settingsService.getCompanySettings().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.companyForm.patchValue(res.data);
          if (res.data['logo_url']) {
            this.logoPreviewUrl.set(`${environment.apiBaseUrl.replace('/api/v1', '')}${res.data['logo_url']}`);
          }
        }
        this.isLoading.set(false);
      },
      error: (err: any) => {
        console.error('Error loading company settings', err);
        this.snackBar.open('Failed to load settings', 'Close', { duration: 3000 });
        this.isLoading.set(false);
      }
    });
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      if (file.type.match(/image\/(png|jpeg)/)) {
        this.logoFile.set(file);
        const reader = new FileReader();
        reader.onload = () => {
          this.logoPreviewUrl.set(reader.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        this.snackBar.open('Please select a valid JPG or PNG image.', 'Close', { duration: 3000 });
      }
    }
  }

  saveCompanySettings(): void {
    if (this.companyForm.invalid) return;
    this.isSavingCompany.set(true);
    
    this.settingsService.updateCompanySettings(this.companyForm.value).subscribe({
      next: () => {
        const file = this.logoFile();
        if (file) {
          this.settingsService.uploadCompanyLogo(file).subscribe({
            next: (res) => {
              this.isSavingCompany.set(false);
              this.snackBar.open('Company settings and logo updated successfully', 'Close', { duration: 3000 });
              this.logoFile.set(null); // clear after successful upload
            },
            error: (err: any) => {
              console.error('Error uploading logo', err);
              this.isSavingCompany.set(false);
              this.snackBar.open('Settings updated, but logo upload failed', 'Close', { duration: 3000 });
            }
          });
        } else {
          this.isSavingCompany.set(false);
          this.snackBar.open('Company settings updated successfully', 'Close', { duration: 3000 });
        }
      },
      error: (err: any) => {
        console.error('Error updating company settings', err);
        this.isSavingCompany.set(false);
        this.snackBar.open(err.error?.message || 'Failed to update settings', 'Close', { duration: 3000 });
      }
    });
  }

  updatePassword(): void {
    if (this.passwordForm.invalid) return;

    this.isSavingPassword.set(true);
    const { currentPassword, newPassword } = this.passwordForm.value;

    this.authService.updatePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        this.isSavingPassword.set(false);
        this.passwordForm.reset();
        this.snackBar.open('Password updated successfully', 'Close', { duration: 3000 });
      },
      error: (err: any) => {
        this.isSavingPassword.set(false);
        this.snackBar.open(err.error?.message || 'Failed to update password', 'Close', { duration: 3000 });
      }
    });
  }

  private loadNotificationSettings(): void {
    this.notificationService.getSettings().subscribe({
      next: (res) => {
        if (res.status === 'success' && res.data) {
          this.notificationForm.patchValue(res.data);
        }
      },
      error: () => {}
    });
  }

  saveNotificationSettings(): void {
    this.isSavingNotifications.set(true);
    this.notificationService.updateSettings(this.notificationForm.value).subscribe({
      next: (res) => {
        this.isSavingNotifications.set(false);
        this.snackBar.open('Notification settings updated', 'Close', { duration: 3000 });
      },
      error: (err) => {
        this.isSavingNotifications.set(false);
        this.snackBar.open(err.error?.message || 'Failed to update notification settings', 'Close', { duration: 3000 });
      }
    });
  }

  private loadTemplates(): void {
    this.notificationService.getTemplates().subscribe({
      next: (res) => {
        if (res.status === 'success' && res.data) {
          this.templates.set(res.data);
        }
      },
      error: () => {}
    });
  }

  openTemplateDialog(template?: any): void {
    const dialogRef = this.dialog.open(TemplateDialogComponent, {
      width: '500px',
      data: template || null
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadTemplates();
      }
    });
  }

  deleteTemplate(id: string): void {
    if (confirm('Are you sure you want to delete this template?')) {
      this.notificationService.deleteTemplate(id).subscribe({
        next: () => {
          this.snackBar.open('Template deleted', 'Close', { duration: 3000 });
          this.loadTemplates();
        },
        error: () => this.snackBar.open('Failed to delete template', 'Close', { duration: 3000 })
      });
    }
  }

  sendBroadcast(): void {
    if (this.broadcastForm.invalid) return;

    this.isSendingBroadcast.set(true);
    this.notificationService.broadcastNotification(this.broadcastForm.value).subscribe({
      next: (res) => {
        this.isSendingBroadcast.set(false);
        this.broadcastForm.reset();
        this.snackBar.open(`Announcement sent to ${res.data?.count || 0} users!`, 'Close', { duration: 4000 });
      },
      error: (err) => {
        this.isSendingBroadcast.set(false);
        this.snackBar.open(err.error?.message || 'Failed to send announcement', 'Close', { duration: 4000 });
      }
    });
  }
}
