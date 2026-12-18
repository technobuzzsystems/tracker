import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DmsService } from '../../../core/services/dms.service';

@Component({
  selector: 'app-my-documents',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './my-documents.html',
  styleUrl: './my-documents.scss'
})
export class MyDocuments implements OnInit {
  documents: any[] = [];
  documentTypes: any[] = [];
  
  showUploadModal = false;
  selectedFile: File | null = null;
  selectedTypeId: string = '';
  isUploading = false;
  uploadError = '';
  uploadSuccess = '';
  toastMessage = '';

  systemDocuments = [
    { id: 'payslip',              name: 'Latest Salary Slip',             requiresYear: false },
    { id: 'form16',               name: 'Form 16 (Official)',              requiresYear: true  },
    { id: 'tax-summary',          name: 'Annual Tax Summary',              requiresYear: true  },
    { id: 'tds-summary',          name: 'TDS Summary Certificate',         requiresYear: true  },
    { id: 'annual-salary',        name: 'Annual Salary Statement',         requiresYear: true  },
    { id: 'pf-statement',         name: 'PF Contribution Statement',       requiresYear: true  },
    { id: 'pf-annual-statement',  name: 'PF Annual Statement',             requiresYear: true  },
    { id: 'uan-details',          name: 'UAN Details',                     requiresYear: false },
    { id: 'pf-nominee',           name: 'PF Nominee Details',              requiresYear: false },
    { id: 'pt-statement',         name: 'Professional Tax (PT) Report',    requiresYear: true  },
    { id: 'esic-statement',       name: 'ESIC Contribution Statement',     requiresYear: true  },
    { id: 'esic-card',            name: 'ESIC IP Number Card/Details',     requiresYear: false },
    { id: 'loan-statement',       name: 'Loan Statement',                  requiresYear: true  },
    { id: 'reimbursement',        name: 'Reimbursement Statement',         requiresYear: true  }
  ];

  showSystemDocModal = false;
  selectedSystemDoc: any = null;
  selectedYear: number = 2026; // Default to current financial year
  years: number[] = [2023, 2024, 2025, 2026, 2027];
  isDownloadingSys = false;
  
  constructor(private dmsService: DmsService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadDocumentTypes();
    // Assuming a 'me' endpoint or we send an empty employeeId to let backend infer it
    this.loadMyDocuments();
  }

  loadDocumentTypes() {
    this.dmsService.getDocumentTypes().subscribe({
      next: (res: any) => {
        if (res.success) {
          this.documentTypes = res.data;
        }
      }
    });
  }

  loadMyDocuments() {
    // Backend will infer employee from JWT if we send 'me' or adjust the route
    this.dmsService.getEmployeeDocuments('me').subscribe({
      next: (res: any) => {
        if (res.success) {
          this.documents = res.data.filter((doc: any) => {
            const name = (doc.type_name || '').toLowerCase();
            return !name.includes('form 16') && !name.includes('form16');
          });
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

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      this.selectedFile = file;
    }
  }

  openUploadModal() {
    this.showUploadModal = true;
    this.uploadError = '';
    this.uploadSuccess = '';
    this.selectedFile = null;
    this.selectedTypeId = '';
  }

  closeUploadModal() {
    this.showUploadModal = false;
  }

  uploadDocument() {
    if (!this.selectedFile || !this.selectedTypeId) {
      this.uploadError = 'Please select a document type and a file.';
      return;
    }

    this.isUploading = true;
    this.uploadError = '';

    // We pass 'me' as employeeId and the backend will handle mapping user_id -> employee_id
    this.dmsService.uploadEmployeeDocument('me', Number(this.selectedTypeId), this.selectedFile).subscribe({
      next: (res: any) => {
        this.isUploading = false;
        if (res.success) {
          this.closeUploadModal();
          this.loadMyDocuments();
          this.showToast('Document uploaded successfully!');
        }
      },
      error: (err: any) => {
        this.isUploading = false;
        this.uploadError = err.error?.message || 'Failed to upload document.';
      }
    });
  }

  downloadDocument(id: number, fileName: string) {
    this.dmsService.downloadDocument(id).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || `document_${id}.pdf`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        this.showToast('Document downloaded successfully!');
      },
      error: (err) => {
        console.error('Download failed', err);
        this.uploadError = 'Failed to download document.';
        this.cdr.detectChanges();
      }
    });
  }

  openSystemDocModal(doc: any) {
    if (!doc.requiresYear) {
      this.executeSystemDownload(doc, null);
      return;
    }
    this.selectedSystemDoc = doc;
    this.showSystemDocModal = true;
  }

  closeSystemDocModal() {
    this.showSystemDocModal = false;
    this.selectedSystemDoc = null;
  }

  downloadSystemDoc() {
    if (this.selectedSystemDoc) {
      this.executeSystemDownload(this.selectedSystemDoc, this.selectedYear ? this.selectedYear.toString() : null);
      this.closeSystemDocModal();
    }
  }

  executeSystemDownload(doc: any, year: string | null) {
    this.isDownloadingSys = true;
    this.showToast(`Generating ${doc.name}...`);
    this.dmsService.downloadSystemDocument(doc.id, year || undefined).subscribe({
      next: (blob: Blob) => {
        this.isDownloadingSys = false;
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${doc.id}_${year || 'latest'}.pdf`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        this.showToast(`${doc.name} downloaded successfully!`);
      },
      error: (err) => {
        this.isDownloadingSys = false;
        console.error('Download failed', err);
        this.showToast(`Failed to download ${doc.name}`);
      }
    });
  }
}
