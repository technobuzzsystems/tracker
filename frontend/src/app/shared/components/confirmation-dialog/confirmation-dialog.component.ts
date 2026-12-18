import {
  Component,
  Inject,
  TemplateRef,
  signal,
  computed,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  MatDialogRef,
  MAT_DIALOG_DATA,
  MatDialogModule
} from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// ─── Supporting Types ──────────────────────────────────────────────────────────

/** Controls the visual style of the dialog icon area */
export type DialogType = 'info' | 'warning' | 'danger' | 'success';

/** Material button color */
export type DialogButtonColor = 'primary' | 'accent' | 'warn';

/**
 * Maps a semantic dialog size to a CSS width value.
 * Callers can always override this via MatDialogConfig.width.
 */
export type DialogSize = 'small' | 'medium' | 'large';

export const DIALOG_SIZE_MAP: Record<DialogSize, string> = {
  small:  '360px',
  medium: '440px',
  large:  '560px'
};

// ─── Data Interface ────────────────────────────────────────────────────────────

/**
 * ConfirmationDialogData
 *
 * Passed via MAT_DIALOG_DATA when opening the dialog.
 * All fields except `title` and `message` are optional with sensible defaults.
 *
 * ─── Usage Examples ────────────────────────────────────────────────────────────
 *
 * 1. Delete Employee:
 *    {
 *      title: 'Delete Employee',
 *      message: 'Are you sure you want to delete John Doe? This cannot be undone.',
 *      details: 'All associated payroll records will also be permanently removed.',
 *      icon: 'delete_forever',
 *      type: 'danger',
 *      confirmButtonLabel: 'Yes, Delete',
 *      confirmButtonColor: 'warn',
 *      dialogSize: 'medium'
 *    }
 *
 * 2. Logout:
 *    {
 *      title: 'Sign Out',
 *      message: 'Are you sure you want to sign out of your account?',
 *      icon: 'logout',
 *      type: 'warning',
 *      confirmButtonLabel: 'Sign Out',
 *      cancelButtonLabel: 'Stay Signed In'
 *    }
 *
 * 3. Approve Leave:
 *    {
 *      title: 'Approve Leave Request',
 *      message: 'You are about to approve the leave request from Sarah Connor (3 days).',
 *      icon: 'check_circle',
 *      type: 'success',
 *      confirmButtonLabel: 'Approve',
 *      confirmButtonColor: 'primary'
 *    }
 *
 * 4. Reject Leave:
 *    {
 *      title: 'Reject Leave Request',
 *      message: 'Are you sure you want to reject this leave request?',
 *      details: 'The employee will be notified automatically.',
 *      icon: 'cancel',
 *      type: 'danger',
 *      confirmButtonLabel: 'Reject',
 *      confirmButtonColor: 'warn'
 *    }
 *
 * 5. Run Payroll:
 *    {
 *      title: 'Run Monthly Payroll',
 *      message: 'You are about to run payroll for December 2025 for 148 employees.',
 *      details: 'Total estimated payout: ₹42,50,000. This action cannot be reversed.',
 *      icon: 'payments',
 *      type: 'warning',
 *      confirmButtonLabel: 'Run Payroll',
 *      cancelButtonLabel: 'Review First',
 *      dialogSize: 'large'
 *    }
 */
export interface ConfirmationDialogData {
  // ── Core Content ──────────────────────────────────────────────────────────
  /** Dialog heading */
  title: string;

  /** Main descriptive message shown to the user */
  message: string;

  /**
   * Optional supplementary details rendered below the message.
   * Accepts a plain string or a TemplateRef<unknown> for rich content.
   *
   * String: 'This will also remove 3 related records.'
   * TemplateRef: pass this.myTemplate from the calling component
   */
  details?: string | TemplateRef<unknown>;

  // ── Appearance ────────────────────────────────────────────────────────────
  /** Material icon name (e.g. 'delete_forever', 'logout', 'check_circle') */
  icon?: string;

  /** Controls the color theme of the dialog icon area */
  type?: DialogType;

  /**
   * Semantic size of the dialog.
   * Maps to: small=360px, medium=440px, large=560px.
   * Always overridable by passing MatDialogConfig.width.
   * @default 'medium'
   */
  dialogSize?: DialogSize;

  // ── Button Configuration ──────────────────────────────────────────────────
  /** @default 'Confirm' */
  confirmButtonLabel?: string;

  /** @default 'Cancel' */
  cancelButtonLabel?: string;

  /** @default 'primary' */
  confirmButtonColor?: DialogButtonColor;

  /** When false, hides the cancel button (use for non-dismissable confirmations) */
  showCancelButton?: boolean;

  /** When false, hides the X icon in the top-right corner */
  showCloseIcon?: boolean;

  // ── Behavior ──────────────────────────────────────────────────────────────
  /**
   * Initial loading state. Can also be controlled after opening
   * via: dialogRef.componentInstance.setLoading(true)
   * @default false
   */
  loading?: boolean;
}

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * ConfirmationDialogComponent
 *
 * A fully generic, reusable Material Dialog for confirming user actions.
 * Opened exclusively via MatDialog.open() — never placed directly in templates.
 *
 * Communication:
 *  - Input:  MAT_DIALOG_DATA (ConfirmationDialogData)
 *  - Output: MatDialogRef.close(true | false)
 *            true  = user confirmed
 *            false = user cancelled or dismissed
 *
 * Real-time loading state (post-open):
 *   const ref = this.dialog.open(ConfirmationDialogComponent, { data });
 *   ref.componentInstance.setLoading(true);   // disable controls after confirm
 *   // then close from calling component after API resolves:
 *   ref.close();
 */
@Component({
  selector: 'app-confirmation-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule
  ],
  templateUrl: './confirmation-dialog.component.html',
  styleUrls: ['./confirmation-dialog.component.scss']
})
export class ConfirmationDialogComponent {

  public dialogRef = inject<MatDialogRef<ConfirmationDialogComponent, boolean>>(MatDialogRef);
  public data = inject<ConfirmationDialogData>(MAT_DIALOG_DATA);

  // ─── Reactive loading state ─────────────────────────────────────────
  /** Internal signal — can be toggled from outside via setLoading() */
  readonly isLoading = signal<boolean>(this.data.loading ?? false);

  /**
   * True once the Confirm button has been clicked at least once.
   * Prevents double-click submissions by disabling the button immediately.
   */
  readonly isConfirmClicked = signal<boolean>(false);

  /** Confirm button is disabled when: loading OR already clicked */
  readonly isConfirmDisabled = computed(
    () => this.isLoading() || this.isConfirmClicked()
  );

  // ─── Resolved data with defaults ────────────────────────────────────
  readonly resolvedData = computed(() => ({
    title:               this.data.title,
    message:             this.data.message,
    details:             this.data.details,
    icon:                this.data.icon ?? '',
    type:                this.data.type ?? 'info',
    confirmButtonLabel:  this.data.confirmButtonLabel ?? 'Confirm',
    cancelButtonLabel:   this.data.cancelButtonLabel ?? 'Cancel',
    confirmButtonColor:  this.data.confirmButtonColor ?? 'primary',
    showCancelButton:    this.data.showCancelButton ?? true,
    showCloseIcon:       this.data.showCloseIcon ?? true
  }));

  constructor() {}

  // ─── Template helpers ────────────────────────────────────────────────

  /** True if details is a TemplateRef (for ngTemplateOutlet rendering) */
  isTemplateRef(value: unknown): value is TemplateRef<unknown> {
    return value instanceof TemplateRef;
  }

  /** True if details is a plain string */
  isString(value: unknown): value is string {
    return typeof value === 'string';
  }

  /** CSS class applied to the icon circle based on dialog type */
  get iconCircleClass(): string {
    return `dialog-icon-circle dialog-icon-circle--${this.resolvedData().type}`;
  }

  // ─── Public API (callable from outside via componentInstance) ────────

  /**
   * Allows the calling component to toggle the loading state after the dialog opens.
   * Example: dialogRef.componentInstance.setLoading(true)
   */
  setLoading(state: boolean): void {
    this.isLoading.set(state);
  }

  // ─── Actions ─────────────────────────────────────────────────────────

  onConfirm(): void {
    if (this.isConfirmDisabled()) return;
    // Immediately mark as clicked to prevent double-submissions
    this.isConfirmClicked.set(true);
    this.isLoading.set(true);
    this.dialogRef.close(true);
  }

  onCancel(): void {
    if (this.isLoading()) return;
    this.dialogRef.close(false);
  }

  onClose(): void {
    if (this.isLoading()) return;
    this.dialogRef.close(false);
  }
}
