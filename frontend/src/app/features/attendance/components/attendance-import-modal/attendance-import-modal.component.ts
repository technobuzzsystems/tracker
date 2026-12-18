import {
  Component,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';

import { AttendanceService } from '../../services/attendance.service';
import {
  AttendanceImportPreviewData,
  AttendanceImportRow,
  AttendanceImportConfirmData,
  ImportModalState
} from '../../models/attendance.model';

/**
 * Checks whether a date value from the backend preview is a raw Excel serial number.
 *
 * Excel serials are pure positive integers (e.g. 46205 = 2026-07-01).
 * The backend SHOULD normalize these before sending the preview, but may not
 * always do so. When a serial is detected:
 *   - it is displayed as-is with a ⚠ warning
 *   - Confirm Import is blocked for the affected rows
 *
 * Do NOT silently convert serials to calendar dates — the conversion is
 * timezone-sensitive and error-prone at the frontend layer.
 */
export function isExcelSerialDate(value: string | number | undefined | null): boolean {
  if (value === null || value === undefined || value === '') return false;
  const str = String(value).trim();
  return /^\d+$/.test(str) && Number(str) > 0;
}

/**
 * Formats an attendance date value for display.
 *
 * CONTRACT: The backend should return YYYY-MM-DD for all attendance dates.
 *
 * TEMPORARY WORKAROUND (backend serialization bug):
 *   PostgreSQL DATE columns may be returned as ISO timestamps
 *   (e.g. '2026-06-30T18:30:00.000Z') due to Sequelize/pg serialization.
 *   Splitting on 'T' gives the UTC date portion — which in IST (+5:30)
 *   would be one day BEHIND the intended attendance date (e.g. '2026-06-30'
 *   instead of '2026-07-01').
 *
 *   Therefore: this function does NOT perform any date arithmetic or timezone
 *   conversion. It extracts the date portion from the ISO string for display
 *   only, clearly documented as a temporary measure. The correct fix is for
 *   the backend to SELECT date::text AS date.
 *
 *   Returns null if the value is a numeric Excel serial (handled separately).
 */
export function formatAttendanceDateDisplay(value: string | number | undefined | null): string | null {
  if (value === null || value === undefined || value === '') return '—';
  if (isExcelSerialDate(value)) return null; // Caller must show warning

  const str = String(value).trim();

  // Already YYYY-MM-DD — preferred format after backend fix
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  // TEMPORARY: ISO timestamp — extract date portion (NOT timezone-safe,
  // but avoids silent wrong-date display; backend fix is the real solution)
  if (str.includes('T')) {
    return str.split('T')[0];
  }

  // Unknown format — return as-is
  return str;
}

// ─── Component ───────────────────────────────────────────────────────────────

@Component({
  selector: 'app-attendance-import-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatTooltipModule
  ],
  templateUrl: './attendance-import-modal.component.html',
  styleUrls: ['./attendance-import-modal.component.scss']
})
export class AttendanceImportModalComponent {
  private attendanceService = inject(AttendanceService);
  private snackBar = inject(MatSnackBar);
  private dialogRef = inject(MatDialogRef<AttendanceImportModalComponent>);
  private cdr = inject(ChangeDetectorRef);

  // ─── State machine ───────────────────────────────────────────────────
  readonly modalState = signal<ImportModalState>('INITIAL');

  // ─── File selection ──────────────────────────────────────────────────
  readonly selectedFile = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);

  // ─── Loading flags ───────────────────────────────────────────────────
  readonly isDownloadingTemplate = signal(false);
  readonly isUploading = signal(false);
  readonly isConfirming = signal(false);
  readonly isDownloadingErrors = signal(false);

  // ─── Preview data ────────────────────────────────────────────────────
  readonly previewData = signal<AttendanceImportPreviewData | null>(null);

  /** importSessionId from the latest successful preview. Never persisted to storage. */
  readonly importSessionId = signal<string | null>(null);

  // ─── Confirm result ──────────────────────────────────────────────────
  readonly confirmResult = signal<AttendanceImportConfirmData | null>(null);
  readonly confirmMessage = signal<string>('');

  // ─── Error ───────────────────────────────────────────────────────────
  readonly errorMessage = signal<string | null>(null);

  // ─── Exposed helpers for template ────────────────────────────────────
  readonly isExcelSerial = isExcelSerialDate;
  readonly formatDate = formatAttendanceDateDisplay;

  // ─── Computed guards ─────────────────────────────────────────────────

  /**
   * Returns true if ANY backend-returned row with valid=true has a numeric-only
   * (Excel serial) date — which means Confirm must be blocked.
   */
  readonly hasSerialDateInValidRows = computed(() => {
    const preview = this.previewData();
    if (!preview) return false;
    return preview.rows.some(row => row.valid && isExcelSerialDate(row.date));
  });

  readonly canPreview = computed(() =>
    !!this.selectedFile() &&
    !this.isUploading() &&
    this.modalState() !== 'UPLOADING'
  );

  readonly canConfirm = computed(() => {
    const preview = this.previewData();
    return (
      !!preview &&
      (preview.validRows ?? 0) > 0 &&
      !!this.importSessionId() &&
      !this.isConfirming() &&
      !this.confirmResult() &&
      !this.hasSerialDateInValidRows()
    );
  });

  readonly showErrorReport = computed(() => {
    const preview = this.previewData();
    return !!preview && (preview.invalidRows ?? 0) > 0;
  });

  // ─── Template helpers ─────────────────────────────────────────────────

  getFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  getRowValidityClass(row: AttendanceImportRow): string {
    return row.valid ? 'import-badge import-badge--valid' : 'import-badge import-badge--invalid';
  }

  trackByRowNumber(_index: number, row: AttendanceImportRow): number {
    return row.rowNumber;
  }

  // ─── Template download ────────────────────────────────────────────────

  onDownloadTemplate(): void {
    if (this.isDownloadingTemplate()) return;
    this.isDownloadingTemplate.set(true);

    this.attendanceService.downloadImportTemplate().subscribe({
      next: (blob) => {
        this.triggerBlobDownload(blob, 'attendance-import-template.xlsx');
        this.isDownloadingTemplate.set(false);
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isDownloadingTemplate.set(false);
        this.showSnack('Failed to download template. Please try again.', true);
        this.cdr.markForCheck();
      }
    });
  }

  // ─── File selection ────────────────────────────────────────────────────

  onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // allow re-selecting same file
    this.handleFileSelection(file ?? null);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.setDropActive(false);
    const file = event.dataTransfer?.files[0] ?? null;
    this.handleFileSelection(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.setDropActive(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.setDropActive(false);
  }

  private dropActive = false;
  setDropActive(val: boolean): void {
    this.dropActive = val;
    this.cdr.markForCheck();
  }
  get isDropActive(): boolean { return this.dropActive; }

  private handleFileSelection(file: File | null): void {
    this.fileError.set(null);
    this.previewData.set(null);
    this.importSessionId.set(null);
    this.confirmResult.set(null);
    this.errorMessage.set(null);
    this.modalState.set('INITIAL');

    if (!file) {
      this.selectedFile.set(null);
      return;
    }

    const allowedExtensions = ['.xlsx', '.xls'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!allowedExtensions.includes(ext)) {
      this.fileError.set(`Unsupported file type "${ext}". Please upload a .xlsx or .xls file.`);
      this.selectedFile.set(null);
      return;
    }

    const maxSize = 5 * 1024 * 1024; // 5 MB
    if (file.size > maxSize) {
      this.fileError.set(`File size (${this.getFileSize(file.size)}) exceeds the 5 MB limit.`);
      this.selectedFile.set(null);
      return;
    }

    this.selectedFile.set(file);
    this.modalState.set('FILE_SELECTED');
  }

  onRemoveFile(): void {
    this.selectedFile.set(null);
    this.fileError.set(null);
    this.previewData.set(null);
    this.importSessionId.set(null);
    this.confirmResult.set(null);
    this.errorMessage.set(null);
    this.modalState.set('INITIAL');
  }

  // ─── Preview import ────────────────────────────────────────────────────

  onPreviewImport(): void {
    const file = this.selectedFile();
    if (!file || this.isUploading()) return;

    this.isUploading.set(true);
    this.modalState.set('UPLOADING');
    this.errorMessage.set(null);
    this.previewData.set(null);
    this.importSessionId.set(null);
    this.confirmResult.set(null);

    this.attendanceService.previewAttendanceImport(file).subscribe({
      next: (res) => {
        this.isUploading.set(false);
        if (res.success && res.data) {
          this.previewData.set(res.data);
          this.importSessionId.set(res.data.importSessionId);
          this.modalState.set('PREVIEW_READY');
        } else {
          this.errorMessage.set(res.message || 'Preview failed. Please check the file and try again.');
          this.modalState.set('ERROR');
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isUploading.set(false);
        const msg = err?.error?.message || err?.message || 'Failed to preview file. Please try again.';
        this.errorMessage.set(msg);
        this.modalState.set('ERROR');
        this.cdr.markForCheck();
      }
    });
  }

  // ─── Confirm import ────────────────────────────────────────────────────

  onConfirmImport(): void {
    const sessionId = this.importSessionId();
    if (!this.canConfirm() || !sessionId) return;

    this.isConfirming.set(true);
    this.modalState.set('CONFIRMING');

    this.attendanceService.confirmAttendanceImport(sessionId).subscribe({
      next: (res) => {
        this.isConfirming.set(false);
        if (res.success && res.data) {
          this.confirmResult.set(res.data);
          this.confirmMessage.set(res.message || 'Attendance records imported successfully');
          this.modalState.set('COMPLETED');
          
          // Automatically close modal to trigger list refresh and snackbar
          this.dialogRef.close(true);
        } else {
          this.errorMessage.set(res.message || 'Import confirmation failed. Please try again.');
          this.modalState.set('ERROR');
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isConfirming.set(false);
        const msg = err?.error?.message || err?.message || 'Import confirmation failed.';
        this.errorMessage.set(msg);
        this.modalState.set('ERROR');
        this.cdr.markForCheck();
      }
    });
  }

  // ─── Download error report ─────────────────────────────────────────────

  onDownloadErrors(): void {
    const sessionId = this.importSessionId();
    if (!sessionId || this.isDownloadingErrors()) return;

    this.isDownloadingErrors.set(true);

    this.attendanceService.downloadAttendanceImportErrors(sessionId).subscribe({
      next: (blob) => {
        this.triggerBlobDownload(blob, 'attendance-import-errors.xlsx');
        this.isDownloadingErrors.set(false);
        this.cdr.markForCheck();
      },
      error: () => {
        this.isDownloadingErrors.set(false);
        this.showSnack('Failed to download error report. Please try again.', true);
        this.cdr.markForCheck();
      }
    });
  }

  // ─── Done / Close ──────────────────────────────────────────────────────

  onDone(): void {
    const completed = this.modalState() === 'COMPLETED';
    // Pass true so the parent can refresh the attendance table
    this.dialogRef.close(completed);
  }

  onClose(): void {
    if (this.isUploading() || this.isConfirming()) return;
    this.dialogRef.close(false);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────

  private triggerBlobDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    // Revoke the object URL after a short delay to allow the download to start
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private showSnack(message: string, isError = false): void {
    this.snackBar.open(message, 'Dismiss', {
      duration: 5000,
      panelClass: isError ? ['snack-error'] : ['snack-success'],
      horizontalPosition: 'end',
      verticalPosition: 'top'
    });
  }
}
