import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ReimbursementService, ExpenseClaim } from '../../services/reimbursement.service';
import { environment } from '../../../../../environments/environment';
import { AuthService } from '../../../../core/services/auth.service';

@Component({
  selector: 'app-expense-list',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  templateUrl: './expense-list.html',
  styleUrls: ['./expense-list.scss']
})
export class ExpenseList implements OnInit {
  private reimbursementService = inject(ReimbursementService);
  private cdr = inject(ChangeDetectorRef);
  private auth = inject(AuthService);
  
  claims: ExpenseClaim[] = [];
  isLoading = true;

  totalClaimed = 0;
  pendingAmount = 0;

  selectedClaim: ExpenseClaim | null = null;
  showDetailModal = false;

  ngOnInit(): void {
    this.fetchClaims();
  }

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

  fetchClaims(): void {
    this.reimbursementService.getMyClaims().subscribe({
      next: (res) => {
        try {
          if (res.success && res.data) {
            this.claims = res.data;
            this.calculateMetrics();
          }
        } catch (e) {
          console.error('Error calculating metrics:', e);
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error fetching claims', err);
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  calculateMetrics(): void {
    if (!Array.isArray(this.claims)) {
      if (this.claims && (this.claims as any).claims) {
        this.claims = (this.claims as any).claims; // Fallback if backend wrapper is still there
      } else {
        this.claims = [];
      }
    }
    this.totalClaimed = this.claims.reduce((sum, c) => sum + Number(c.amount_claimed), 0);
    this.pendingAmount = this.claims
      .filter(c => c.status === 'Submitted' || c.status === 'Under Review')
      .reduce((sum, c) => sum + Number(c.amount_claimed), 0);
  }

  getStatusClass(status: string): string {
    const s = status.toLowerCase();
    if (s.includes('approved') || s.includes('paid')) return 'status-success';
    if (s.includes('rejected') || s.includes('cancelled')) return 'status-danger';
    return 'status-warning';
  }

  getFileUrl(filePath: string, claimId?: string): string {
    if (claimId) {
      const token = this.auth.getToken();
      const base = `${environment.apiBaseUrl}/reimbursement/claims/${claimId}/receipt`;
      return token ? `${base}?token=${encodeURIComponent(token)}` : base;
    }
    if (!filePath) return '#';
    const normalizedPath = filePath.replace(/\\/g, '/');
    const uploadsIndex = normalizedPath.indexOf('uploads/');
    const relativePath = uploadsIndex !== -1 ? normalizedPath.substring(uploadsIndex) : filePath;
    const origin = (environment as any).socketUrl || environment.apiBaseUrl.replace(/\/api\/v1\/?$/, '') || '';
    const token = this.auth.getToken();
    const url = `${origin}/api/v1/${relativePath}`.replace(/([^:]\/)\/+/g, '$1');
    return token ? `${url}?token=${encodeURIComponent(token)}` : url;
  }
}
