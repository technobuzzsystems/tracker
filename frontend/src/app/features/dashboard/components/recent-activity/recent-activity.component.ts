import { Component, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';

@Component({
  selector: 'app-recent-activity',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatListModule, MatIconModule, MatDividerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-card class="recent-activity-card">
      <mat-card-header>
        <mat-card-title>Recent Activity</mat-card-title>
      </mat-card-header>
      <mat-card-content class="recent-activity-card__content">
        <mat-list>
          <mat-list-item class="activity-item">
            <div matListItemAvatar class="activity-avatar primary">JD</div>
            <div matListItemTitle class="activity-title">New employee onboarded</div>
            <div matListItemLine class="activity-desc">John Doe (Engineering)</div>
            <div matListItemMeta class="activity-time">2 hours ago</div>
          </mat-list-item>
          <mat-divider></mat-divider>
          <mat-list-item class="activity-item">
            <div matListItemAvatar class="activity-avatar accent">SYS</div>
            <div matListItemTitle class="activity-title">Payroll processed</div>
            <div matListItemLine class="activity-desc">May 2026 payroll completed</div>
            <div matListItemMeta class="activity-time">1 day ago</div>
          </mat-list-item>
          <mat-divider></mat-divider>
          <mat-list-item class="activity-item">
            <div matListItemAvatar class="activity-avatar warn">JS</div>
            <div matListItemTitle class="activity-title">Leave request approved</div>
            <div matListItemLine class="activity-desc">Jane Smith (Marketing)</div>
            <div matListItemMeta class="activity-time">2 days ago</div>
          </mat-list-item>
        </mat-list>
      </mat-card-content>
    </mat-card>
  `,
  styles: [`
    .recent-activity-card {
      height: 100%;
      border-radius: 12px;
      
      &__content {
        padding-top: 8px;
        
        mat-list-item {
          padding-left: 0 !important;
          padding-right: 0 !important;
        }
      }

      .activity-item {
        padding: 8px 0;
      }

      .activity-avatar {
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 500;
        font-size: 14px;
        color: white;

        &.primary { background-color: #3f51b5; }
        &.accent { background-color: #ff4081; }
        &.warn { background-color: #f44336; }
      }

      .activity-title {
        font-weight: 500;
        color: var(--mat-sys-on-surface, #333);
        margin-bottom: 4px;
      }

      .activity-desc {
        color: var(--mat-sys-on-surface-variant, #666);
      }

      .activity-time {
        font-size: 12px;
        color: var(--mat-sys-outline, #9e9e9e);
        white-space: nowrap;
      }
    }
  `]
})
export class RecentActivityComponent {}
