import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ComplianceService, PfSummary, PfContribution, ChallanHistory } from '../services/compliance.service';


@Component({
  selector: 'app-epfo',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './epfo.component.html',
  styleUrls: ['./epfo.component.scss']
})
export class EpfoComponent implements OnInit {
  activeTab: 'ecr' | 'summary' | 'challan' = 'ecr';
  
  selectedMonth: number;
  selectedYear: number;
  
  months = [
    { value: 1, label: 'January' }, { value: 2, label: 'February' },
    { value: 3, label: 'March' }, { value: 4, label: 'April' },
    { value: 5, label: 'May' }, { value: 6, label: 'June' },
    { value: 7, label: 'July' }, { value: 8, label: 'August' },
    { value: 9, label: 'September' }, { value: 10, label: 'October' },
    { value: 11, label: 'November' }, { value: 12, label: 'December' }
  ];
  years = [2024, 2025, 2026, 2027];

  pfSummary: PfSummary | null = null;
  pfContributionReport: PfContribution[] = [];
  challanHistory: ChallanHistory[] = [];
  
  // New Challan Form
  showChallanModal = false;
  newChallan: Partial<ChallanHistory> = {
    trrn: '',
    amount: null as unknown as number,
    payment_date: ''
  };

  constructor(
    private complianceService: ComplianceService
  ) {
    const today = new Date();
    // Default to previous month
    let m = today.getMonth(); // 0-11
    let y = today.getFullYear();
    if (m === 0) {
      this.selectedMonth = 12;
      this.selectedYear = y - 1;
    } else {
      this.selectedMonth = m;
      this.selectedYear = y;
    }
  }

  ngOnInit(): void {
    this.loadChallanHistory();
  }

  setTab(tab: 'ecr' | 'summary' | 'challan'): void {
    this.activeTab = tab;
    if (tab === 'summary') {
      this.loadSummary();
    } else if (tab === 'challan') {
      this.loadChallanHistory();
    }
  }

  generateEcr(): void {
    this.complianceService.generateEcr(this.selectedMonth, this.selectedYear).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ECR_${this.selectedMonth}_${this.selectedYear}.txt`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
        alert('ECR File Downloaded successfully!');
      },
      error: async (err) => {
        let errorMsg = 'Failed to generate ECR. Check if payroll is processed.';
        if (err.error instanceof Blob) {
          try {
            const text = await err.error.text();
            const json = JSON.parse(text);
            if (json.message) errorMsg = json.message;
          } catch (e) {}
        }
        alert(errorMsg);
        console.error(err);
      }
    });
  }

  loadSummary(): void {
    this.complianceService.getPfSummary(this.selectedMonth, this.selectedYear).subscribe({
      next: (res) => {
        this.pfSummary = res.data;
      },
      error: (err) => {
        alert('Failed to load PF Summary.');
      }
    });
  }

  loadContributionReport(): void {
    this.complianceService.getPfContributionReport(this.selectedMonth, this.selectedYear).subscribe({
      next: (res) => {
        this.pfContributionReport = res.data;
      },
      error: (err) => {
        alert('Failed to load PF Contribution Report.');
      }
    });
  }

  loadChallanHistory(): void {
    this.complianceService.getChallanHistory().subscribe({
      next: (res) => {
        this.challanHistory = res.data;
      },
      error: (err) => {
        alert('Failed to load Challan History.');
      }
    });
  }

  openChallanModal(): void {
    this.newChallan = {
      wage_month: `${this.selectedMonth}-${this.selectedYear}`,
      trrn: '',
      amount: null as unknown as number,
      payment_date: ''
    };
    this.showChallanModal = true;
  }

  closeChallanModal(): void {
    this.showChallanModal = false;
  }

  saveChallan(): void {
    if (!this.newChallan.trrn || !this.newChallan.amount || !this.newChallan.payment_date) {
      alert('Please fill all fields');
      return;
    }
    
    this.complianceService.saveChallanHistory(this.newChallan).subscribe({
      next: (res) => {
        alert('Challan saved successfully');
        this.closeChallanModal();
        this.loadChallanHistory();
      },
      error: (err) => {
        alert('Failed to save challan.');
      }
    });
  }
}
