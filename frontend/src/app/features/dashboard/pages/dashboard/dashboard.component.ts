import { Component, OnInit, inject, signal, ChangeDetectionStrategy, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartData } from 'chart.js';
import { forkJoin } from 'rxjs';

import { AuthService } from '../../../../core/services/auth.service';
import { DashboardService } from '../../services/dashboard.service';
import { DashboardSummaryData, DashboardActivity, DashboardChartsData } from '../../models/dashboard.models';
import { EssDashboardComponent } from '../../components/ess-dashboard/ess-dashboard.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule, 
    MatProgressSpinnerModule, 
    MatButtonModule,
    BaseChartDirective,
    RouterModule,
    MatCardModule,
    MatIconModule,
    EssDashboardComponent
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DashboardComponent implements OnInit {
  private dashboardService = inject(DashboardService);
  private authService = inject(AuthService);

  isEmployee = computed(() => this.authService.getCurrentUser()()?.role?.toLowerCase() === 'employee');

  // State signals
  summary = signal<DashboardSummaryData | null>(null);
  activities = signal<DashboardActivity[]>([]);
  
  attendanceChartData = signal<ChartData<'doughnut'> | null>(null);
  payrollChartData = signal<ChartData<'bar'> | null>(null);
  departmentChartData = signal<ChartData<'doughnut'> | null>(null);
  
  isLoading = signal<boolean>(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    if (!this.isEmployee()) {
      this.loadDashboardData();
    }
  }

  loadDashboardData(): void {
    this.isLoading.set(true);
    this.error.set(null);

    forkJoin({
      summary: this.dashboardService.getSummary(),
      activities: this.dashboardService.getActivities(),
      charts: this.dashboardService.getChartsData()
    }).subscribe({
      next: (responses) => {
        if (responses.summary.success) {
          this.summary.set(responses.summary.data);
        } else {
          this.error.set(responses.summary.message || 'Failed to load dashboard summary');
        }

        if (responses.activities.success) {
          this.activities.set(responses.activities.data);
        }

        if (responses.charts.success) {
          this.setupAttendanceChart(responses.charts.data.attendance);
          this.setupPayrollChart(responses.charts.data.payrollCost);
          this.setupDepartmentChart(responses.charts.data.departmentDistribution);
        }

        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set('An error occurred while fetching dashboard data.');
        this.isLoading.set(false);
        console.error('Dashboard data fetch error:', err);
      }
    });
  }

  // General chart options for doughnuts
  public doughnutChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom' }
    }
  };

  private setupAttendanceChart(data: DashboardChartsData['attendance']): void {
    if (!data || !data.data || data.data.length === 0) {
      this.attendanceChartData.set(null);
      return;
    }

    this.attendanceChartData.set({
      labels: data.labels,
      datasets: [{
        data: data.data,
        backgroundColor: ['#4caf50', '#f44336', '#ff9800', '#2196f3'],
        hoverBackgroundColor: ['#43a047', '#e53935', '#fb8c00', '#1e88e5'],
      }]
    });
  }

  private setupDepartmentChart(data: DashboardChartsData['departmentDistribution']): void {
    if (!data || !data.data || data.data.length === 0) {
      this.departmentChartData.set(null);
      return;
    }

    // Generate colors dynamically
    const colors = ['#1e88e5', '#8e24aa', '#fb8c00', '#e53935', '#43a047', '#00acc1', '#3949ab'];
    
    this.departmentChartData.set({
      labels: data.labels,
      datasets: [{
        data: data.data,
        backgroundColor: colors.slice(0, data.data.length),
      }]
    });
  }

  // Payroll Bar Chart Config
  public payrollChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom' }
    }
  };

  private setupPayrollChart(data: DashboardChartsData['payrollCost']): void {
    if (!data || !data.gross || data.gross.length === 0) {
      this.payrollChartData.set(null);
      return;
    }

    this.payrollChartData.set({
      labels: data.labels,
      datasets: [
        {
          label: 'Gross Salary',
          data: data.gross,
          backgroundColor: '#2196f3',
          hoverBackgroundColor: '#1e88e5'
        },
        {
          label: 'Net Salary',
          data: data.net,
          backgroundColor: '#4caf50',
          hoverBackgroundColor: '#43a047'
        }
      ]
    });
  }
}
