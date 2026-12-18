import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/** Controls the overall size of the icon/image and internal spacing */
export type EmptyStateSize = 'small' | 'medium' | 'large';

/** Material button color theme for action buttons */
export type EmptyStateButtonColor = 'primary' | 'accent' | 'warn';

/** Material button appearance variant */
export type EmptyStateButtonVariant = 'flat' | 'stroked' | 'raised' | 'icon';

/**
 * EmptyStateComponent
 *
 * A fully generic, presentation-only component displayed when a list,
 * table, or section has no data to show.
 *
 * Supports:
 *  - Material icon or custom image/illustration
 *  - Primary and secondary configurable action buttons
 *  - Optional ng-content slot for injecting feature-specific extras
 *  - Size variants (small, medium, large)
 *  - Optional fade-in animation
 *
 * Usage — No Employees:
 *   <app-empty-state
 *     title="No Employees Found"
 *     description="Add your first employee to get started."
 *     icon="person_off"
 *     primaryActionLabel="Add Employee"
 *     (primaryActionClick)="openAddDialog()" />
 *
 * Usage — No Search Results:
 *   <app-empty-state
 *     title="No Results Found"
 *     description="Try adjusting your search or filters."
 *     icon="search_off"
 *     size="small" />
 *
 * Usage — With custom projected content:
 *   <app-empty-state title="No Payroll Records" icon="receipt_long">
 *     <p class="hint-text">Contact your HR administrator for assistance.</p>
 *   </app-empty-state>
 */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule],
  templateUrl: './empty-state.component.html',
  styleUrls: ['./empty-state.component.scss']
})
export class EmptyStateComponent {
  // ─── Content Inputs ───────────────────────────────────────────────

  /**
   * Main heading displayed prominently below the icon/image.
   * @default 'No Data Found'
   */
  @Input() title: string = 'No Data Found';

  /**
   * Supporting descriptive text below the title.
   * Supports long text — wraps gracefully on small screens.
   */
  @Input() description: string = '';

  /**
   * Angular Material icon name used when no imageSrc is provided.
   * See: https://fonts.google.com/icons
   * @default 'inbox'
   */
  @Input() icon: string = 'inbox';

  /**
   * Optional URL to a custom illustration or image.
   * When provided, the image is shown instead of the Material icon.
   */
  @Input() imageSrc: string = '';

  /**
   * Alt text for the image. Required for accessibility when imageSrc is set.
   */
  @Input() imageAlt: string = 'Empty state illustration';

  // ─── Layout & Appearance Inputs ───────────────────────────────────

  /**
   * Controls the size of the icon/image and overall vertical spacing.
   * - 'small'  → compact, ideal for inline table placeholders
   * - 'medium' → standard, suitable for list/card placeholders
   * - 'large'  → prominent, suitable for full-page empty states
   * @default 'medium'
   */
  @Input() size: EmptyStateSize = 'medium';

  /**
   * When true, applies a subtle fade-in + slide-up CSS animation
   * to the entire component on render.
   * @default true
   */
  @Input() showAnimation: boolean = true;

  // ─── Primary Action Button Inputs ─────────────────────────────────

  /**
   * Label text for the primary action button.
   * The button is hidden when this is empty or not provided.
   */
  @Input() primaryActionLabel: string = '';

  /**
   * Material color theme for the primary action button.
   * @default 'primary'
   */
  @Input() primaryButtonColor: EmptyStateButtonColor = 'primary';

  /**
   * Visual variant for the primary action button.
   * @default 'flat'
   */
  @Input() primaryButtonVariant: EmptyStateButtonVariant = 'flat';

  // ─── Secondary Action Button Inputs ───────────────────────────────

  /**
   * Label text for the secondary action button.
   * The button is hidden when this is empty or not provided.
   */
  @Input() secondaryActionLabel: string = '';

  /**
   * Material color theme for the secondary action button.
   * @default 'primary'
   */
  @Input() secondaryButtonColor: EmptyStateButtonColor = 'primary';

  /**
   * Visual variant for the secondary action button.
   * Typically 'stroked' to visually distinguish it from the primary button.
   * @default 'stroked'
   */
  @Input() secondaryButtonVariant: EmptyStateButtonVariant = 'stroked';

  // ─── Outputs ──────────────────────────────────────────────────────

  /**
   * Emitted when the user clicks the primary action button.
   * The parent component handles the actual action (e.g., open dialog, navigate).
   */
  @Output() primaryActionClick = new EventEmitter<void>();

  /**
   * Emitted when the user clicks the secondary action button.
   */
  @Output() secondaryActionClick = new EventEmitter<void>();

  // ─── Template Helpers ─────────────────────────────────────────────

  onPrimaryClick(): void {
    this.primaryActionClick.emit();
  }

  onSecondaryClick(): void {
    this.secondaryActionClick.emit();
  }
}
