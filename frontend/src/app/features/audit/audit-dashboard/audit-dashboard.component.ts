import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuditService, AuditMetrics } from '../../../core/services/audit.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-audit-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, PageHeaderComponent],
  templateUrl: './audit-dashboard.html',
  styleUrls: ['./audit-dashboard.scss']
})
export class AuditDashboardComponent implements OnInit {
  metrics: AuditMetrics = { totalActivities: 0, failedActions: 0, todaysActivities: 0 };
  isLoading = true;
  recentActivities: any[] = [];

  constructor(private auditService: AuditService) {}

  ngOnInit(): void {
    this.loadMetrics();
    this.loadRecentActivities();
  }

  loadMetrics(): void {
    this.auditService.getAuditMetrics().subscribe({
      next: (res: any) => {
        this.metrics = res.data;
        this.isLoading = false;
      },
      error: (err: any) => {
        console.error('Failed to load audit metrics', err);
        this.isLoading = false;
      }
    });
  }

  loadRecentActivities(): void {
    this.auditService.getAuditLogs({ page: 1, limit: 5 }).subscribe({
      next: (res: any) => {
        const colors = ['#4f46e5', '#3b82f6', '#a855f7', '#10b981', '#f59e0b'];
        this.recentActivities = (res.data?.logs || []).map((log: any, index: number) => {
          let details = log.action;
          let mockFn = null;
          let mockLn = null;

          if (log.new_value) {
            try {
              const parsed = JSON.parse(log.new_value);
              if (parsed.manual_details) {
                details = parsed.manual_details;
                mockFn = parsed.mock_fn;
                mockLn = parsed.mock_ln;
              } else {
                details = Object.keys(parsed).join(', ') + ' updated';
              }
            } catch (e) {
              details = log.new_value;
            }
          }

          const fn = log.first_name || mockFn || 'System';
          const ln = log.last_name || mockLn || 'User';

          return {
            time: new Date(log.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
            userInitials: (fn.charAt(0) + ln.charAt(0)).toUpperCase(),
            user: `${fn} ${ln}`,
            module: log.module,
            action: log.action,
            details: details.substring(0, 50) + (details.length > 50 ? '...' : ''),
            status: log.status,
            ip: log.ip_address || '-',
            color: colors[index % colors.length]
          };
        });
      },
      error: (err: any) => {
        console.error('Failed to load recent activities', err);
      }
    });
  }
}
