import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-chart-placeholder',
  standalone: true,
  imports: [CommonModule, RouterModule, MatCardModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-card class="chart-placeholder-card" [routerLink]="link() ? link() : null" [class.chart-placeholder-card--clickable]="!!link()">
      <mat-card-header>
        <mat-card-title>{{ title() }}</mat-card-title>
      </mat-card-header>
      <mat-card-content class="chart-placeholder-card__content">
        <div class="chart-placeholder-card__placeholder">
          <mat-icon class="chart-placeholder-card__icon">insert_chart</mat-icon>
          <p class="chart-placeholder-card__text">{{ message() }}</p>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: [`
    .chart-placeholder-card {
      height: 100%;
      min-height: 300px;
      border-radius: 12px;
      transition: transform 0.2s ease, box-shadow 0.2s ease;

      &--clickable {
        cursor: pointer;
        &:hover {
          transform: translateY(-4px);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
        }
      }
      
      &__content {
        height: calc(100% - 72px); // subtract header height
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
      }
      
      &__placeholder {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        background-color: var(--mat-sys-surface-variant, #f5f5f5);
        border: 2px dashed var(--mat-sys-outline, #e0e0e0);
        border-radius: 8px;
        color: var(--mat-sys-on-surface-variant, #757575);
      }
      
      &__icon {
        font-size: 48px;
        width: 48px;
        height: 48px;
        margin-bottom: 16px;
        color: var(--mat-sys-outline, #bdbdbd);
      }
      
      &__text {
        font-size: 16px;
        font-weight: 500;
        margin: 0;
        text-align: center;
      }
    }
  `]
})
export class ChartPlaceholderComponent {
  title = input<string>('Overview Chart');
  message = input<string>('Chart Data Visualization Coming Soon');
  link = input<string>('');
}
