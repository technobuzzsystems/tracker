import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { LeaveService } from '../../../leave/services/leave.service';

interface MonthlyBalance {
  monthName: string;
  monthNumber: number;
  accrued: number;
  taken: number;
  closingBalance: number;
}

interface YearlyLeaveData {
  year: number;
  totalAccrued: number;
  totalTaken: number;
  currentBalance: number;
  monthly: MonthlyBalance[];
}

@Component({
  selector: 'app-ess-leave-balances',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    PageHeaderComponent
  ],
  templateUrl: './ess-leave-balances.component.html',
  styleUrls: ['./ess-leave-balances.component.scss']
})
export class EssLeaveBalancesComponent implements OnInit {
  private leaveService = inject(LeaveService);

  isLoading = signal<boolean>(true);
  error = signal<string | null>(null);
  yearlyData = signal<YearlyLeaveData | null>(null);
  currentYear = new Date().getFullYear();

  ngOnInit(): void {
    this.loadBalances(this.currentYear);
  }

  get currentMonthBalance(): MonthlyBalance | null {
    const data = this.yearlyData();
    if (!data) return null;
    const currentMonth = new Date().getMonth() + 1; // 1-12
    return data.monthly.find(m => m.monthNumber === currentMonth) || null;
  }

  loadBalances(year: number): void {
    this.isLoading.set(true);
    this.error.set(null);
    this.leaveService.getMonthlyBalances(year).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.yearlyData.set(res.data);
        } else {
          this.error.set('Failed to load leave balances.');
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'An error occurred while loading leave balances.');
        this.isLoading.set(false);
      }
    });
  }

  onRefresh(): void {
    this.loadBalances(this.currentYear);
  }
}
