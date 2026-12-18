import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';

// ─── Supporting Interfaces ────────────────────────────────────────────

/**
 * Represents a single item in the breadcrumb trail.
 * The last item in the array is always rendered as plain text (current page).
 */
export interface BreadcrumbItem {
  /** Display label for the breadcrumb */
  label: string;
  /** Optional router path — when provided, the crumb becomes a clickable link */
  route?: string;
  /** Optional Material icon displayed before the label */
  icon?: string;
}

/**
 * Represents a single action button in the header toolbar.
 * Supports multiple buttons with independent labels, icons, and colors.
 */
export interface HeaderActionButton {
  /** Unique identifier used in the emitted action event to distinguish buttons */
  id: string;
  /** Button label text */
  label: string;
  /** Optional Material icon displayed before the label */
  icon?: string;
  /** Material button color */
  color?: 'primary' | 'accent' | 'warn';
  /** Visual variant of the button */
  variant?: 'flat' | 'stroked' | 'raised';
  /** When true, the button is rendered but non-interactive */
  disabled?: boolean;
}

/**
 * Represents an optional status chip shown beside the page title.
 * Useful for entity pages (e.g., Employee Details: Active | Draft | Archived).
 */
export interface StatusChip {
  /** Display text inside the chip */
  label: string;
  /** Controls the chip's color class: 'success' | 'warn' | 'danger' | 'neutral' */
  type: 'success' | 'warn' | 'danger' | 'neutral';
}

/**
 * PageHeaderComponent
 *
 * A fully generic, presentation-only page header used consistently
 * across all feature pages (Employees, Payroll, Reports, etc.).
 *
 * Supports:
 *  - Title, subtitle, and Material icon
 *  - Breadcrumbs with optional icons and route links
 *  - Multiple configurable action buttons
 *  - Optional status chip (Active / Draft / Archived)
 *  - Back and Refresh icon buttons
 *  - Sticky (fixed-position) header mode
 *  - Divider toggle
 *  - Angular ng-content projection via [header-actions] selector
 *
 * Usage — Employee list page:
 *   <app-page-header
 *     title="Employees"
 *     icon="people"
 *     [breadcrumbs]="[{ label: 'Home', route: '/', icon: 'home' }, { label: 'Employees' }]"
 *     [actionButtons]="[{ id: 'add', label: 'Add Employee', icon: 'add', color: 'primary', variant: 'flat' }]"
 *     (action)="onAction($event)">
 *   </app-page-header>
 *
 * Usage — With custom projected controls:
 *   <app-page-header title="Payroll" [breadcrumbs]="crumbs">
 *     <div header-actions>
 *       <mat-form-field>...</mat-form-field>
 *       <button mat-stroked-button>Export CSV</button>
 *     </div>
 *   </app-page-header>
 */
@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatChipsModule,
    MatDividerModule
  ],
  templateUrl: './page-header.component.html',
  styleUrls: ['./page-header.component.scss']
})
export class PageHeaderComponent {
  // ─── Content Inputs ────────────────────────────────────────────────

  /** Main page heading (e.g., 'Employees', 'Payroll Run') */
  @Input() title: string = '';

  /** Optional supporting text displayed below the title */
  @Input() subtitle: string = '';

  /**
   * Material icon name displayed to the left of the title.
   * Hidden when empty.
   */
  @Input() icon: string = '';

  /**
   * Breadcrumb trail for this page.
   * The last item is always non-clickable (current page).
   * Each item can optionally carry its own icon.
   */
  @Input() breadcrumbs: BreadcrumbItem[] = [];

  /**
   * Optional status chip displayed beside the title.
   * Ideal for entity detail pages showing entity state.
   * Example: { label: 'Active', type: 'success' }
   */
  @Input() statusChip: StatusChip | null = null;

  // ─── Visibility & Behavior Inputs ──────────────────────────────────

  /**
   * When true, shows a ← Back icon button on the left.
   * The parent handles navigation via the (back) output.
   */
  @Input() showBackButton: boolean = false;

  /**
   * When true, shows a ↻ Refresh icon button in the toolbar.
   * Disabled automatically when [loading]="true".
   */
  @Input() showRefreshButton: boolean = false;

  /**
   * When true, renders a subtle horizontal divider below the header.
   * @default true
   */
  @Input() showDivider: boolean = true;

  /**
   * When true, the header sticks to the top of the viewport while scrolling.
   * Adds a shadow on scroll to indicate elevation.
   */
  @Input() sticky: boolean = false;

  /**
   * When true, disables the refresh button and all action buttons.
   * Use this during API data fetch operations.
   */
  @Input() loading: boolean = false;

  // ─── Action Button Inputs ───────────────────────────────────────────

  /**
   * Array of action buttons rendered in the header toolbar.
   * Supports multiple buttons with independent ids, labels, icons, colors, and variants.
   *
   * Example:
   *   [
   *     { id: 'add',    label: 'Add Employee', icon: 'add',            color: 'primary', variant: 'flat' },
   *     { id: 'export', label: 'Export',        icon: 'file_download',  color: 'primary', variant: 'stroked' },
   *     { id: 'import', label: 'Import',        icon: 'file_upload',    color: 'accent',  variant: 'stroked' }
   *   ]
   */
  @Input() actionButtons: HeaderActionButton[] = [];

  // ─── Outputs ───────────────────────────────────────────────────────

  /**
   * Emitted when the Back button is clicked.
   * The parent component handles the actual navigation.
   */
  @Output() back = new EventEmitter<void>();

  /**
   * Emitted when the Refresh button is clicked.
   */
  @Output() refresh = new EventEmitter<void>();

  /**
   * Emitted when any action button is clicked.
   * The emitted value is the `id` of the clicked button,
   * so the parent can distinguish between 'add', 'export', 'import', etc.
   */
  @Output() action = new EventEmitter<string>();

  // ─── Template Helpers ───────────────────────────────────────────────

  onBack(): void {
    this.back.emit();
  }

  onRefresh(): void {
    this.refresh.emit();
  }

  onActionClick(buttonId: string): void {
    this.action.emit(buttonId);
  }

  /**
   * Returns true for all breadcrumb items except the last one.
   * The last item represents the current page and should never be a link.
   */
  isLinkCrumb(index: number): boolean {
    return index < this.breadcrumbs.length - 1;
  }

  /** Returns the chip CSS class based on its type */
  getChipClass(type: StatusChip['type']): string {
    return `status-chip status-chip--${type}`;
  }

  /** Returns the Material button directive attribute name for a given variant */
  getButtonVariant(variant: HeaderActionButton['variant'] = 'flat'): string {
    return variant;
  }
}
