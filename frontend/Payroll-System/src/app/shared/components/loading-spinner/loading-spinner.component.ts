import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

export type SpinnerMode = 'overlay' | 'inline';
export type SpinnerColor = 'primary' | 'accent' | 'warn';

/**
 * LoadingSpinnerComponent
 *
 * A generic, configurable loading spinner for use across all feature modules.
 *
 * Usage — Full-screen overlay (mode-based):
 *   <app-loading-spinner [isLoading]="isLoading" mode="overlay" />
 *
 * Usage — Fullscreen regardless of mode:
 *   <app-loading-spinner [isLoading]="isLoading" [fullscreen]="true" />
 *
 * Usage — Inline inside a card/section:
 *   <app-loading-spinner [isLoading]="isLoading" mode="inline" [diameter]="36" />
 */
@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  imports: [CommonModule, MatProgressSpinnerModule],
  templateUrl: './loading-spinner.component.html',
  styleUrls: ['./loading-spinner.component.scss']
})
export class LoadingSpinnerComponent {
  /** Controls whether the spinner is shown */
  @Input() isLoading: boolean = false;

  /** 'overlay' = full-screen backdrop, 'inline' = inside parent container */
  @Input() mode: SpinnerMode = 'overlay';

  /**
   * When true, forces full-screen display regardless of the 'mode' input.
   * Useful when the component is used standalone (e.g., in a route resolver).
   */
  @Input() fullscreen: boolean = false;

  /** Angular Material spinner color */
  @Input() color: SpinnerColor = 'primary';

  /** Diameter of the spinner in pixels */
  @Input() diameter: number = 50;

  /**
   * Optional loading message displayed below the spinner.
   * Supports long messages — text wraps with a max-width constraint.
   */
  @Input() message: string = '';

  /** Derived helper used in template to determine overlay rendering */
  get isOverlay(): boolean {
    return this.fullscreen || this.mode === 'overlay';
  }
}
