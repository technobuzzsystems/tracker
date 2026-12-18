import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ReportsService, ReportData } from '../../../../core/services/reports.service';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-mis-reports',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, PageHeaderComponent, MatButtonModule, MatIconModule],
  templateUrl: './mis-reports.component.html',
  styleUrls: ['./mis-reports.component.scss']
})
export class MisReportsComponent implements OnInit {
  private reportsService = inject(ReportsService);
  private route = inject(ActivatedRoute);

  reportType = signal<string>('EMPLOYEE_MASTER');
  month = signal<number>(new Date().getMonth() + 1);
  year = signal<number>(new Date().getFullYear());
  
  reportData = signal<ReportData | null>(null);
  loading = signal<boolean>(false);
  error = signal<string | null>(null);

  months = [
    { value: 1, label: 'January' }, { value: 2, label: 'February' },
    { value: 3, label: 'March' }, { value: 4, label: 'April' },
    { value: 5, label: 'May' }, { value: 6, label: 'June' },
    { value: 7, label: 'July' }, { value: 8, label: 'August' },
    { value: 9, label: 'September' }, { value: 10, label: 'October' },
    { value: 11, label: 'November' }, { value: 12, label: 'December' }
  ];

  years = [2024, 2025, 2026, 2027];

  ngOnInit() {
    this.route.queryParams.subscribe(params => {
      if (params['type']) {
        this.reportType.set(params['type']);
      }
    });
  }

  generateReport() {
    this.loading.set(true);
    this.error.set(null);
    this.reportData.set(null);

    this.reportsService.generateReport(this.reportType(), this.month(), this.year()).subscribe({
      next: (res) => {
        if (res.status === 'success') {
          this.reportData.set(res.data);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.message || 'Failed to generate report');
        this.loading.set(false);
      }
    });
  }

  exportCSV() {
    const data = this.reportData();
    if (data) {
      this.reportsService.exportToCSV(data);
    }
  }
}
