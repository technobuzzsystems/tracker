import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { DmsService } from '../../../core/services/dms.service';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-employee-documents',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './employee-documents.html',
  styleUrl: './employee-documents.scss'
})
export class EmployeeDocuments implements OnInit {
  pendingVerifications: any[] = [];
  toastMessage = '';
  
  showModal = false;
  selectedDoc: any = null;
  verificationRemarks = '';
  isSubmitting = false;

  private auth = inject(AuthService);

  constructor(private dmsService: DmsService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadPendingVerifications();
  }

  loadPendingVerifications() {
    this.dmsService.getPendingVerifications().subscribe({
      next: (res: any) => {
        if (res.success) {
          this.pendingVerifications = res.data;
          this.cdr.detectChanges();
        }
      }
    });
  }

  showToast(msg: string) {
    this.toastMessage = msg;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.toastMessage = '';
      this.cdr.detectChanges();
    }, 3000);
  }

  openVerifyModal(doc: any) {
    this.selectedDoc = doc;
    this.verificationRemarks = '';
    this.showModal = true;
    this.isSubmitting = false;
    this.cdr.detectChanges();
  }

  closeModal() {
    this.showModal = false;
    this.selectedDoc = null;
    this.cdr.detectChanges();
  }

  getDocumentUrl(filePath: string): string {
    if (!filePath) return '';
    // Prefer authenticated DMS download when we have a document id
    if (this.selectedDoc?.id) {
      // UI may open this in a new tab — append JWT as query token (backend accepts it)
      const token = this.auth.getToken();
      const base = `${environment.apiBaseUrl}/dms/download/${this.selectedDoc.id}`;
      return token ? `${base}?token=${encodeURIComponent(token)}` : base;
    }
    const parts = filePath.split(/[\\/]/);
    const filename = parts[parts.length - 1];
    const origin = (environment as any).socketUrl || environment.apiBaseUrl.replace(/\/api\/v1\/?$/, '') || '';
    const token = this.auth.getToken();
    const url = `${origin}/api/v1/uploads/documents/${filename}`.replace(/([^:]\/)\/+/g, '$1');
    return token ? `${url}?token=${encodeURIComponent(token)}` : url;
  }

  submitVerification(status: string) {
    if (!this.selectedDoc) return;
    
    // Optionally enforce remarks for rejection
    if (status === 'Rejected' && !this.verificationRemarks.trim()) {
      alert('Remarks are required when rejecting a document.');
      return;
    }

    this.isSubmitting = true;
    this.dmsService.verifyDocument(this.selectedDoc.id, status, this.verificationRemarks).subscribe({
      next: (res: any) => {
        this.isSubmitting = false;
        if (res.success) {
          this.closeModal();
          this.loadPendingVerifications();
          this.showToast(`Document ${status.toLowerCase()} successfully!`);
        }
      },
      error: (err: any) => {
        this.isSubmitting = false;
        alert(err.error?.message || 'Failed to verify document.');
      }
    });
  }
}
