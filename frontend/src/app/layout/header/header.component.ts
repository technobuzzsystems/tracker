import { Component, ChangeDetectionStrategy, ChangeDetectorRef, DestroyRef, inject, Input, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { MatBadgeModule } from '@angular/material/badge';
import { MatDividerModule } from '@angular/material/divider';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { RouterModule } from '@angular/router';
import { LayoutService } from '../../core/services/layout.service';
import { AuthService } from '../../core/services/auth.service';
import { SettingsService } from '../../core/services/settings.service';
import { NotificationService, Notification } from '../../core/services/notification.service';
import { RealTimeService } from '../../core/services/real-time';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { CredentialsDialogComponent } from './credentials-dialog.component';

@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatMenuModule,
    MatBadgeModule,
    MatDividerModule,
    MatDialogModule,
    MatSnackBarModule
  ],
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss']
})
export class HeaderComponent implements OnInit {
  public layoutService = inject(LayoutService);
  private authService = inject(AuthService);
  private settingsService = inject(SettingsService);
  private dialog = inject(MatDialog);
  private realTime = inject(RealTimeService);
  private snackBar = inject(MatSnackBar);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);

  @Input() appName = 'Enterprise Payroll';
  @Input() logoIcon = 'account_balance';
  @Input() pageTitle = '';
  public notificationService = inject(NotificationService);
  unreadNotifications = 0;
  notifications: Notification[] = [];

  currentUser = this.authService.getCurrentUser();
  companyName = signal<string | null>(null);

  get isTopLevelAdmin(): boolean {
    const role = this.currentUser()?.role?.toLowerCase() || '';
    return role === 'super_admin' || role === 'super admin' || role === 'company_admin' || role === 'company admin';
  }

  get isEmployee(): boolean {
    return this.currentUser()?.role?.toLowerCase() === 'employee';
  }

  get displayName(): string {
    const role = this.currentUser()?.role;
    if (role === 'SUPER_ADMIN' || role === 'Super Admin') {
      return 'Super Admin';
    }
    return this.companyName() || this.currentUser()?.fullName || 'Company';
  }

  ngOnInit() {
    this.settingsService.getCompanySettings().subscribe({
      next: (res) => {
        if (res.success && res.data && res.data.company_name) {
          this.companyName.set(res.data.company_name);
        }
      },
      error: () => {}
    });

    this.notificationService.unreadCount$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(count => {
        this.unreadNotifications = count;
        this.cdr.markForCheck();
      });

    // Initial fetch
    if (this.currentUser()) {
      this.fetchNotifications();

      // Listen for live Work Area Exit, Device Change & Reason alerts
      if (!this.isEmployee) {
        this.realTime.onWorkAreaAlert()
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((alert: any) => {
            this.fetchNotifications();
            this.snackBar.open(
              alert?.message || alert?.title || 'New Work Area Tracking Alert',
              'View',
              { duration: 7000, horizontalPosition: 'end', verticalPosition: 'top' }
            );
          });
      }
    }
  }

  fetchNotifications() {
    this.notificationService.getMyNotifications(true).subscribe(res => {
      if (res && res.success) {
        this.notifications = res.data;
        this.cdr.markForCheck();
      }
    });
  }

  markAsRead(id: string) {
    this.notificationService.markAsRead(id).subscribe(() => {
      this.fetchNotifications();
    });
  }

  getInitials(): string {
    const role = this.currentUser()?.role;
    if (role === 'SUPER_ADMIN' || role === 'Super Admin') {
      return 'SA';
    }

    const company = this.companyName();
    if (company) {
      const words = company.trim().split(/\s+/);
      if (words.length >= 2) {
        return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase();
      } else if (words.length === 1 && words[0].length >= 2) {
        return `${words[0].charAt(0)}${words[0].charAt(1)}`.toUpperCase();
      } else if (words.length === 1) {
        return words[0].charAt(0).toUpperCase();
      }
    }

    const user = this.currentUser();
    if (!user) return '?';
    return `${user.firstName?.charAt(0) || ''}${user.lastName?.charAt(0) || ''}`.toUpperCase();
  }

  onToggleSidebar(): void {
    this.layoutService.toggleSidebar();
  }

  openSettingsDialog(): void {
    this.dialog.open(CredentialsDialogComponent, {
      width: '400px',
      disableClose: true,
      panelClass: 'app-credentials-dialog'
    });
  }

  logout(): void {
    this.authService.logout();
  }
}
