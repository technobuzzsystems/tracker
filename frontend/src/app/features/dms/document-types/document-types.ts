import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DmsService } from '../../../core/services/dms.service';

@Component({
  selector: 'app-document-types',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './document-types.html',
  styleUrl: './document-types.scss'
})
export class DocumentTypes implements OnInit {
  documentTypes: any[] = [];
  
  showModal = false;
  isEditing = false;
  isSubmitting = false;
  modalError = '';
  modalSuccess = '';
  toastMessage = '';

  currentType: any = {
    name: '',
    category: 'Personal',
    is_mandatory: false,
    description: ''
  };

  categories = ['Personal', 'Educational', 'Employment', 'Payroll', 'Compliance', 'Company'];

  constructor(private dmsService: DmsService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadDocumentTypes();
  }

  loadDocumentTypes() {
    this.dmsService.getDocumentTypes().subscribe({
      next: (res: any) => {
        if (res.success) {
          this.documentTypes = res.data;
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

  openModal(type?: any) {
    this.showModal = true;
    this.modalError = '';
    this.modalSuccess = '';
    
    if (type) {
      this.isEditing = true;
      this.currentType = { ...type };
    } else {
      this.isEditing = false;
      this.currentType = {
        name: '',
        category: 'Personal',
        is_mandatory: false,
        description: ''
      };
    }
  }

  closeModal() {
    this.showModal = false;
  }

  saveType() {
    if (!this.currentType.name || !this.currentType.category) {
      this.modalError = 'Name and Category are required.';
      return;
    }

    this.isSubmitting = true;
    this.modalError = '';

    const apiCall = this.isEditing 
      ? this.dmsService.updateDocumentType(this.currentType.id, this.currentType)
      : this.dmsService.createDocumentType(this.currentType);

    apiCall.subscribe({
      next: (res: any) => {
        this.isSubmitting = false;
        if (res.success) {
          const msg = this.isEditing ? 'Document type updated successfully!' : 'Document type created successfully!';
          this.closeModal();
          this.loadDocumentTypes();
          
          this.showToast(msg);
        }
      },
      error: (err: any) => {
        this.isSubmitting = false;
        this.modalError = err.error?.message || 'An error occurred while saving.';
      }
    });
  }
}
