import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-quick-actions',
  standalone: true,
  imports: [RouterModule, MatCardModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-card class="quick-actions-card">
      <mat-card-header>
        <mat-card-title>Quick Actions</mat-card-title>
      </mat-card-header>
      <mat-card-content class="quick-actions-card__content">
        <div class="quick-actions-card__actions">
          <div class="action-item" routerLink="/employees/add">
            <div class="action-item__icon-bg primary">
              <mat-icon color="primary">person_add</mat-icon>
            </div>
            <span class="action-item__text">Add Employee</span>
          </div>
          <div class="action-item" routerLink="/payroll">
            <div class="action-item__icon-bg accent">
              <mat-icon color="accent">payments</mat-icon>
            </div>
            <span class="action-item__text">Run Payroll</span>
          </div>
          <div class="action-item" routerLink="/leave">
            <div class="action-item__icon-bg warn">
              <mat-icon color="warn">event_available</mat-icon>
            </div>
            <span class="action-item__text">Add Leave</span>
          </div>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: [`
    .quick-actions-card {
      height: 100%;
      border-radius: 12px;
      
      &__content {
        padding-top: 16px;
      }
      
      &__actions {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: 16px;
      }
      
      .action-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 16px;
        border-radius: 12px;
        background-color: var(--mat-sys-surface, #fff);
        border: 1px solid var(--mat-sys-outline-variant, #e0e0e0);
        cursor: pointer;
        transition: all 0.2s ease;
        gap: 12px;

        &:hover {
          transform: translateY(-2px);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
          background-color: var(--mat-sys-surface-container-lowest, #fafafa);
          border-color: var(--mat-sys-outline, #bdbdbd);
        }

        &__icon-bg {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 48px;
          height: 48px;
          border-radius: 50%;
          
          &.primary { background-color: rgba(63, 81, 181, 0.1); }
          &.accent { background-color: rgba(255, 64, 129, 0.1); }
          &.warn { background-color: rgba(244, 67, 54, 0.1); }
        }

        &__text {
          font-size: 14px;
          font-weight: 500;
          color: var(--mat-sys-on-surface, #333);
          text-align: center;
        }
      }
    }
  `]
})
export class QuickActionsComponent {}
