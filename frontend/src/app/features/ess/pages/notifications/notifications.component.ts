import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { NotificationService } from '../../../../core/services/notification.service';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatIconModule, MatButtonModule, PageHeaderComponent],
  template: `
    <app-page-header title="My Notifications"></app-page-header>
    <div class="notifications-container">
      <mat-card *ngFor="let notif of notifications()" class="notification-card" [class.unread]="!notif.read_status">
        <mat-card-header>
          <div mat-card-avatar class="notif-icon">
            <mat-icon color="primary">notifications</mat-icon>
          </div>
          <mat-card-title>{{ notif.title }}</mat-card-title>
          <mat-card-subtitle>{{ notif.created_at | date:'medium' }}</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <p>{{ notif.message }}</p>
        </mat-card-content>
        <mat-card-actions align="end" *ngIf="!notif.read_status">
          <button mat-button color="primary" (click)="markAsRead(notif.id)">Mark as Read</button>
        </mat-card-actions>
      </mat-card>
      
      <div *ngIf="notifications().length === 0" class="no-notifications">
        <mat-icon>notifications_none</mat-icon>
        <p>No notifications found.</p>
      </div>
    </div>
  `,
  styles: [`
    .notifications-container { padding: 24px; max-width: 800px; margin: 0 auto; }
    .notification-card { margin-bottom: 16px; border-left: 4px solid transparent; }
    .notification-card.unread { border-left-color: #3f51b5; background-color: #f5f7ff; }
    .notif-icon { display: flex; align-items: center; justify-content: center; background: #e8eaf6; border-radius: 50%; }
    .no-notifications { text-align: center; padding: 48px; color: #757575; }
    .no-notifications mat-icon { font-size: 48px; width: 48px; height: 48px; margin-bottom: 16px; }
  `]
})
export class NotificationsComponent implements OnInit {
  private notificationService = inject(NotificationService);
  notifications = signal<any[]>([]);

  ngOnInit() {
    this.loadNotifications();
  }

  loadNotifications() {
    this.notificationService.getMyNotifications().subscribe({
      next: (res: any) => {
        if (Array.isArray(res)) {
          this.notifications.set(res);
        } else if (res && res.data) {
          this.notifications.set(res.data);
        } else if (res && res.notifications) {
          this.notifications.set(res.notifications);
        } else {
          this.notifications.set([]);
        }
      }
    });
  }

  markAsRead(id: string) {
    this.notificationService.markAsRead(id).subscribe(() => {
      this.loadNotifications();
    });
  }
}
