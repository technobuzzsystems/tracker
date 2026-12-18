import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { ReimbursementService } from '../../../ess/services/reimbursement.service';

@Component({
  selector: 'app-expense-policy',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './expense-policy.html',
  styleUrls: ['./expense-policy.scss']
})
export class ExpensePolicy implements OnInit {
  private reimbursementService = inject(ReimbursementService);
  
  policies: any[] = [];
  categories: any[] = [];
  isLoading = true;

  ngOnInit(): void {
    this.reimbursementService.getPolicies().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.policies = res.data;
        }
        this.isLoading = false;
      }
    });

    this.reimbursementService.getCategories().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.categories = res.data;
        }
      }
    });
  }
}
