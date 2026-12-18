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
  BiometricImportPreviewData,
  BiometricPunchImportRow,
  BiometricImportConfirmData,
  BiometricProcessingResult,
  ImportModalState
} from '../../models/attendance.model';

@Component({
  selector: 'app-biometric-import-modal',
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
  templateUrl: './biometric-import-modal.component.html',
  styleUrls: ['./biometric-import-modal.component.scss']
})
export class BiometricImportModalComponent {
  private attendanceService = inject(AttendanceService);
  private snackBar = inject(MatSnackBar);
  private dialogRef = inject(MatDialogRef<BiometricImportModalComponent>);
  private cdr = inject(ChangeDetectorRef);

  // ─── State machine ───────────────────────────────────────────────────
  readonly modalState = signal<ImportModalState | 'PROCESSING'>('INITIAL');

  // ─── File selection ──────────────────────────────────────────────────
  readonly selectedFile = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);

  // ─── Loading flags ───────────────────────────────────────────────────
  readonly isDownloadingTemplate = signal(false);
  readonly isUploading = signal(false);
  readonly isConfirming = signal(false);
  readonly isProcessing = signal(false);
  readonly isDownloadingErrors = signal(false);

  // ─── Preview data ────────────────────────────────────────────────────
  readonly previewData = signal<BiometricImportPreviewData | null>(null);
  readonly importSessionId = signal<string | null>(null);

  // ─── Confirm & Process result ──────────────────────────────────────────────────
  readonly confirmResult = signal<BiometricImportConfirmData | null>(null);
  readonly processResult = signal<BiometricProcessingResult | null>(null);
  readonly confirmMessage = signal<string>('');

  // ─── Error ───────────────────────────────────────────────────────────
  readonly errorMessage = signal<string | null>(null);

  // ─── Computed guards ─────────────────────────────────────────────────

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
      !this.confirmResult()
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

  getRowValidityClass(row: BiometricPunchImportRow): string {
    return row.valid ? 'import-badge import-badge--valid' : 'import-badge import-badge--invalid';
  }

  trackByRowNumber(_index: number, row: BiometricPunchImportRow): number {
    return row.rowNumber;
  }

  // ─── Template download ────────────────────────────────────────────────

  onDownloadTemplate(): void {
    if (this.isDownloadingTemplate()) return;
    this.isDownloadingTemplate.set(true);

    this.attendanceService.downloadBiometricTemplate().subscribe({
      next: (blob) => {
        this.triggerBlobDownload(blob, 'biometric-import-template.xlsx');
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
    input.value = ''; 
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
    this.processResult.set(null);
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

    const maxSize = 5 * 1024 * 1024;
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
    this.processResult.set(null);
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

    this.attendanceService.previewBiometricImport(file).subscribe({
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

    this.attendanceService.confirmBiometricImport(sessionId).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.confirmResult.set(res.data);
          this.isConfirming.set(false);
          this.processImportSession(sessionId); // Now process it!
        } else {
          this.isConfirming.set(false);
          this.errorMessage.set(res.message || 'Import confirmation failed. Please try again.');
          this.modalState.set('ERROR');
          this.cdr.markForCheck();
        }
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

  private processImportSession(sessionId: string): void {
    this.isProcessing.set(true);
    this.modalState.set('PROCESSING');
    this.cdr.markForCheck();

    this.attendanceService.processBiometricImport(sessionId).subscribe({
      next: (res) => {
        this.isProcessing.set(false);
        if (res.success && res.data) {
          this.processResult.set(res.data);
          this.confirmMessage.set('Biometric punch logs successfully imported and processed into attendance records.');
          this.modalState.set('COMPLETED');
          
          // Extract the imported month's date from preview data to pass back to the list
          const preview = this.previewData();
          const validRow = preview?.rows?.find(r => r.valid && r.punchDate);
          const importedDate = validRow ? validRow.punchDate : null;

          this.dialogRef.close({ didImport: true, importedDate });
        } else {
          this.errorMessage.set(res.message || 'Processing failed.');
          this.modalState.set('ERROR');
        }
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isProcessing.set(false);
        const msg = err?.error?.message || err?.message || 'Processing failed.';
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

    this.attendanceService.downloadBiometricImportErrors(sessionId).subscribe({
      next: (blob) => {
        this.triggerBlobDownload(blob, 'biometric-import-errors.xlsx');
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
    this.dialogRef.close(completed);
  }

  onClose(): void {
    if (this.isUploading() || this.isConfirming() || this.isProcessing()) return;
    this.dialogRef.close(false);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────

  private triggerBlobDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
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
