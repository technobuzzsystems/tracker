import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuditService, AuditLog } from '../../../core/services/audit.service';
import { debounceTime } from 'rxjs/operators';
import { Subject } from 'rxjs';

@Component({
  selector: 'app-audit-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './audit-list.html',
  styleUrls: ['./audit-list.scss']
})
export class AuditListComponent implements OnInit {
  logs: AuditLog[] = [];
  isLoading = false;
  
  // Pagination
  currentPage = 1;
  pageSize = 10;
  totalLogs = 0;
  totalPages = 0;
  Math = Math;

  // Filters
  filters = {
    module: '',
    action: '',
    status: '',
    userId: '',
    startDate: '',
    endDate: ''
  };

  private searchSubject = new Subject<void>();

  constructor(
    private auditService: AuditService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.searchSubject.pipe(
      debounceTime(500)
    ).subscribe(() => {
      this.currentPage = 1;
      this.loadLogs();
      this.updateUrl();
    });
  }

  ngOnInit(): void {
    // Read query params only once on init to avoid double loading
    const params = this.route.snapshot.queryParams;
    this.filters.module = params['module'] || '';
    this.filters.action = params['action'] || '';
    this.filters.status = params['status'] || '';
    this.filters.userId = params['userId'] || '';
    this.filters.startDate = params['startDate'] || '';
    this.filters.endDate = params['endDate'] || '';
    this.currentPage = params['page'] ? +params['page'] : 1;
    this.pageSize = params['limit'] ? +params['limit'] : 10;
    
    this.loadLogs();
  }

  loadLogs(): void {
    this.isLoading = true;
    this.logs = []; // Clear old data while loading
    const query = {
      page: this.currentPage,
      limit: this.pageSize,
      ...this.filters
    };

    this.auditService.getAuditLogs(query).subscribe({
      next: (res: any) => {
        this.logs = res.data.logs;
        this.totalLogs = res.data.pagination.total;
        this.totalPages = res.data.pagination.totalPages;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('Failed to load audit logs', err);
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  onModuleChange(): void {
    // Clear other filters when module is selected
    this.filters.action = '';
    this.filters.status = '';
    this.filters.startDate = '';
    this.filters.endDate = '';
    this.currentPage = 1;
    this.loadLogs();
    this.updateUrl();
  }

  onSearch(): void {
    this.searchSubject.next();
  }
  
  onDropdownChange(): void {
    this.currentPage = 1;
    this.loadLogs();
    this.updateUrl();
  }

  resetFilters(): void {
    this.filters = {
      module: '',
      action: '',
      status: '',
      userId: '',
      startDate: '',
      endDate: ''
    };
    this.currentPage = 1;
    this.updateUrl();
    this.loadLogs();
  }

  changePage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.updateUrl();
      this.loadLogs();
    }
  }

  updateUrl(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        ...this.filters,
        page: this.currentPage,
        limit: this.pageSize
      },
      queryParamsHandling: 'merge'
    });
  }

  selectedLog: AuditLog | null = null;

  viewDetails(log: AuditLog): void {
    this.selectedLog = log;
    this.cdr.detectChanges();
  }

  closeDetails(): void {
    this.selectedLog = null;
    this.cdr.detectChanges();
  }

  getParsedData(val: any): { key: string, value: any }[] {
    if (!val) return [];
    try {
      const parsed = typeof val === 'string' ? JSON.parse(val) : val;
      if (typeof parsed !== 'object' || parsed === null) {
        return [{ key: 'Value', value: parsed }];
      }
      return Object.keys(parsed)
        .filter(key => key !== 'id' && key !== 'password' && !key.endsWith('_at') && !key.endsWith('_by')) // Hide internal/technical fields
        .map(key => ({
          key: this.formatKey(key),
          value: this.formatValue(parsed[key])
        }));
    } catch (e) {
      return [{ key: 'Data', value: val }];
    }
  }

  formatKey(key: string): string {
    return key
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  formatValue(val: any): string {
    if (val === null || val === undefined || val === '') return '-';
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  }

  exportCSV(): void {
    const query = { ...this.filters, page: 1, limit: 10000 };
    this.auditService.getAuditLogs(query).subscribe((res: any) => {
      const data = res.data.logs;
      if (data.length === 0) return;

      const headers = ['Date', 'User', 'Role', 'Module', 'Action', 'Status', 'IP Address', 'Device', 'Record ID'];
      const csvData = data.map((log: any) => {
        const d = new Date(log.created_at);
        const formattedDate = `${d.getFullYear()}-${(d.getMonth()+1).toString().padStart(2,'0')}-${d.getDate().toString().padStart(2,'0')} ${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
        return [
          formattedDate,
          `${log.first_name} ${log.last_name}`,
          log.role,
          log.module,
          log.action,
          log.status,
          log.ip_address,
          log.device,
          log.record_id
        ];
      });

      let csvContent = "data:text/csv;charset=utf-8,";
      csvContent += headers.join(",") + "\r\n";
      csvData.forEach((row: any[]) => {
        csvContent += row.map((cell: any) => `"${cell || ''}"`).join(",") + "\r\n";
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `audit-logs-${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
  }
}
