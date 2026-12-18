import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { ReportsService, DashboardKPIs } from '../../../../core/services/reports.service';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-reports-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, PageHeaderComponent, MatIconModule, MatButtonModule, MatMenuModule],
  templateUrl: './reports-dashboard.component.html',
  styleUrls: ['./reports-dashboard.component.scss']
})
export class ReportsDashboardComponent implements OnInit {
  private reportsService = inject(ReportsService);
  
  kpis = signal<DashboardKPIs | null>(null);
  loading = signal<boolean>(true);

  ngOnInit(): void {
    this.reportsService.getDashboardKPIs().subscribe({
      next: (res) => {
        if (res.status === 'success') {
          this.kpis.set(res.data);
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      }
    });
  }
}
