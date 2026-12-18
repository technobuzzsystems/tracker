import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ReimbursementService, ExpenseClaim } from '../../../ess/services/reimbursement.service';
import { environment } from '../../../../../environments/environment';
import { AuthService } from '../../../../core/services/auth.service';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-admin-expense-list',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, PageHeaderComponent],
  templateUrl: './admin-expense-list.html',
  styleUrls: ['./admin-expense-list.scss']
})
export class AdminExpenseList implements OnInit {
  private reimbursementService = inject(ReimbursementService);
  private cdr = inject(ChangeDetectorRef);
  private auth = inject(AuthService);
  
  claims: ExpenseClaim[] = [];
  categories: any[] = [];
  isLoading = true;
  isLoadingCategories = true;

  pendingCount = 0;
  totalPendingAmount = 0;

  ngOnInit(): void {
    this.fetchPendingClaims();
    this.fetchCategories();
  }

  fetchCategories(): void {
    this.reimbursementService.getCategories().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.categories = res.data;
        }
        this.isLoadingCategories = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error fetching categories', err);
        this.isLoadingCategories = false;
        this.cdr.detectChanges();
      }
    });
  }

  addCategory(name: string, description: string): void {
    if (!name) return;
    this.reimbursementService.createCategory({ name, description }).subscribe({
      next: (res) => {
        if (res.success) {
          this.fetchCategories();
        }
      },
      error: (err) => {
        console.error('Error adding category', err);
      }
    });
  }

  deleteCategory(id: string): void {
    if (confirm('Are you sure you want to delete this category?')) {
      this.reimbursementService.deleteCategory(id).subscribe({
        next: (res) => {
          this.fetchCategories();
        },
        error: (err) => {
          console.error('Error deleting category', err);
        }
      });
    }
  }

  fetchPendingClaims(): void {
    this.reimbursementService.getPendingClaims().subscribe({
      next: (res) => {
        try {
          if (res.success && res.data) {
            this.claims = res.data;
            this.calculateMetrics();
          }
        } catch (e) {
          console.error('Error calculating admin metrics:', e);
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error fetching admin claims', err);
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  calculateMetrics(): void {
    if (!Array.isArray(this.claims)) {
      if (this.claims && (this.claims as any).claims) {
        this.claims = (this.claims as any).claims;
      } else {
        this.claims = [];
      }
    }
    const pendingClaims = this.claims.filter(c => c.status === 'Submitted' || c.status === 'Under Review');
    this.pendingCount = pendingClaims.length;
    this.totalPendingAmount = pendingClaims.reduce((sum, c) => sum + Number(c.amount_claimed), 0);
  }

  approveClaim(claimId: string): void {
    if (confirm('Are you sure you want to approve this claim?')) {
      this.reimbursementService.approveClaim(claimId, { status: 'Approved' }).subscribe(() => {
        this.fetchPendingClaims();
      });
    }
  }

  rejectClaim(claimId: string): void {
    const reason = prompt('Please provide a rejection reason:');
    if (reason !== null) {
      this.reimbursementService.approveClaim(claimId, { status: 'Rejected', notes: reason }).subscribe(() => {
        this.fetchPendingClaims();
      });
    }
  }

  getStatusClass(status: string): string {
    const s = status.toLowerCase();
    if (s.includes('approved') || s.includes('paid')) return 'status-success';
    if (s.includes('rejected') || s.includes('cancelled')) return 'status-danger';
    return 'status-warning';
  }

  selectedClaim: ExpenseClaim | null = null;
  showDetailModal = false;

  openClaimDetail(claim: ExpenseClaim): void {
    this.selectedClaim = claim;
    this.showDetailModal = true;
    this.cdr.detectChanges();
  }

  closeClaimDetail(): void {
    this.showDetailModal = false;
    this.selectedClaim = null;
    this.cdr.detectChanges();
  }

  getReceiptUrl(claim: ExpenseClaim): string {
    if (!claim) return '';
    const token = this.auth.getToken();
    const base = `${environment.apiBaseUrl}/reimbursement/claims/${claim.id}/receipt`;
    return token ? `${base}?token=${encodeURIComponent(token)}` : base;
  }

  isPdfFile(filePath?: string): boolean {
    if (!filePath) return false;
    return filePath.toLowerCase().endsWith('.pdf');
  }

  getFileUrl(filePath: string, claimId?: string): string {
    if (claimId) {
      const token = this.auth.getToken();
      const base = `${environment.apiBaseUrl}/reimbursement/claims/${claimId}/receipt`;
      return token ? `${base}?token=${encodeURIComponent(token)}` : base;
    }
    if (!filePath) return '#';
    // If it's an absolute path, extract just the uploads/... part
    const normalizedPath = filePath.replace(/\\/g, '/');
    const uploadsIndex = normalizedPath.indexOf('uploads/');
    const relativePath = uploadsIndex !== -1 ? normalizedPath.substring(uploadsIndex) : filePath;
    const origin = (environment as any).socketUrl || environment.apiBaseUrl.replace(/\/api\/v1\/?$/, '') || '';
    const token = this.auth.getToken();
    const url = `${origin}/api/v1/${relativePath}`.replace(/([^:]\/)\/+/g, '$1');
    return token ? `${url}?token=${encodeURIComponent(token)}` : url;
  }
}
