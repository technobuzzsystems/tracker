import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ShiftService } from '../../services/shift.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Shift } from '../../models/shift.models';

@Component({
  selector: 'app-shift-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  template: `
    <div class="shifts-page">
      <!-- Header -->
      <div class="page-header">
        <div class="page-header__left">
          <h1 class="page-title">
            <span class="page-title__icon">⏰</span>
            Shift Management
          </h1>
          <p class="page-subtitle">Create, manage and assign work shifts across your organization</p>
        </div>
        <div class="page-header__actions">
          <button class="btn btn--outline" (click)="loadAssignments()">
            <span>👥</span> View Assignments
          </button>
          <button class="btn btn--primary" routerLink="/shifts/new">
            <span>+</span> Create Shift
          </button>
        </div>
      </div>

      <!-- Stats Cards -->
      <div class="stats-row">
        <div class="stat-card stat-card--blue">
          <div class="stat-card__icon">📋</div>
          <div class="stat-card__body">
            <div class="stat-card__value">{{ totalShifts() }}</div>
            <div class="stat-card__label">Total Shifts</div>
          </div>
        </div>
        <div class="stat-card stat-card--green">
          <div class="stat-card__icon">✅</div>
          <div class="stat-card__body">
            <div class="stat-card__value">{{ activeShifts() }}</div>
            <div class="stat-card__label">Active Shifts</div>
          </div>
        </div>
        <div class="stat-card stat-card--purple">
          <div class="stat-card__icon">🌙</div>
          <div class="stat-card__body">
            <div class="stat-card__value">{{ nightShifts() }}</div>
            <div class="stat-card__label">Night Shifts</div>
          </div>
        </div>
        <div class="stat-card stat-card--orange">
          <div class="stat-card__icon">👥</div>
          <div class="stat-card__body">
            <div class="stat-card__value">{{ totalAssignments() }}</div>
            <div class="stat-card__label">Assignments</div>
          </div>
        </div>
      </div>

      <!-- Tabs -->
      <div class="tabs">
        <button class="tab-btn" [class.tab-btn--active]="activeTab() === 'shifts'" (click)="activeTab.set('shifts')">
          Shift Templates
        </button>
        <button class="tab-btn" [class.tab-btn--active]="activeTab() === 'assignments'" (click)="loadAssignments()">
          Shift Assignments
        </button>
      </div>

      <!-- Search & Filter -->
      <div class="filters-bar">
        <div class="search-box">
          <span class="search-box__icon">🔍</span>
          <input
            type="text"
            class="search-box__input"
            placeholder="Search shifts..."
            [(ngModel)]="searchTerm"
            (input)="onSearch()"
          />
        </div>
        <select class="filter-select" [(ngModel)]="filterActive" (change)="loadShifts()">
          <option value="">All Status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <button class="btn btn--sm btn--ghost" (click)="clearFilters()">Clear</button>
      </div>

      <!-- ─── SHIFTS TABLE ─── -->
      <div *ngIf="activeTab() === 'shifts'">
        <div class="table-card" *ngIf="!loading(); else loadingTpl">
          <table class="data-table" *ngIf="shifts().length > 0; else emptyTpl">
            <thead>
              <tr>
                <th>Shift Name</th>
                <th>Type</th>
                <th>Timing</th>
                <th>Break</th>
                <th>Weekly Off</th>
                <th>Grace</th>
                <th>Overtime</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let shift of shifts()">
                <td>
                  <div class="shift-name">
                    <span class="shift-badge shift-badge--{{ shift.shiftType }}">{{ getShiftIcon(shift.shiftType) }}</span>
                    <div>
                      <div class="fw-600">{{ shift.name }}</div>
                      <div class="text-muted text-sm">{{ shift.branchName || 'Company-wide' }}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <span class="type-chip type-chip--{{ shift.shiftType }}">{{ shift.shiftType | titlecase }}</span>
                </td>
                <td>
                  <div class="timing">
                    <span class="time-badge">{{ formatTime(shift.startTime) }}</span>
                    <span class="time-sep">→</span>
                    <span class="time-badge">{{ formatTime(shift.endTime) }}</span>
                  </div>
                </td>
                <td>{{ shift.breakDurationMinutes }} min</td>
                <td>
                  <div class="weekly-off-tags">
                    <span class="day-tag" *ngFor="let day of shift.weeklyOff">{{ day | slice:0:3 | titlecase }}</span>
                  </div>
                </td>
                <td>{{ shift.graceTimeMinutes }} min</td>
                <td>
                  <span class="ot-badge" [class.ot-badge--on]="shift.overtimeEnabled">
                    {{ shift.overtimeEnabled ? '✓ ON' : '✗ OFF' }}
                  </span>
                </td>
                <td>
                  <span class="status-pill" [class.status-pill--active]="shift.isActive" [class.status-pill--inactive]="!shift.isActive">
                    {{ shift.isActive ? 'Active' : 'Inactive' }}
                  </span>
                </td>
                <td>
                  <div class="action-btns">
                    <button class="action-btn action-btn--assign" title="Assign to employee" [routerLink]="['/shifts/assign']" [queryParams]="{shiftId: shift.id, shiftName: shift.name}">
                      👤
                    </button>
                    <button class="action-btn action-btn--edit" title="Edit" [routerLink]="['/shifts', shift.id, 'edit']">
                      ✏️
                    </button>
                    <button class="action-btn action-btn--delete" title="Delete" (click)="confirmDelete(shift)">
                      🗑️
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <!-- Pagination -->
          <div class="pagination" *ngIf="pagination().totalPages > 1">
            <button class="page-btn" [disabled]="pagination().page <= 1" (click)="changePage(pagination().page - 1)">‹</button>
            <span class="page-info">Page {{ pagination().page }} of {{ pagination().totalPages }}</span>
            <button class="page-btn" [disabled]="pagination().page >= pagination().totalPages" (click)="changePage(pagination().page + 1)">›</button>
          </div>
        </div>
      </div>

      <!-- ─── ASSIGNMENTS TABLE ─── -->
      <div *ngIf="activeTab() === 'assignments'">
        <div class="table-card" *ngIf="!loading(); else loadingTpl">
          <table class="data-table" *ngIf="assignments().length > 0; else emptyAssignTpl">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Shift</th>
                <th>Timing</th>
                <th>Effective From</th>
                <th>Effective To</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let a of assignments()">
                <td>
                  <div class="fw-600">{{ a.employeeName }}</div>
                  <div class="text-muted text-sm">{{ a.employeeCode }}</div>
                </td>
                <td class="fw-600">{{ a.shiftName }}</td>
                <td>
                  <span *ngIf="a.startTime">{{ formatTime(a.startTime) }} → {{ formatTime(a.endTime!) }}</span>
                </td>
                <td>{{ a.effectiveFrom | date:'dd MMM yyyy' }}</td>
                <td>{{ a.effectiveTo ? (a.effectiveTo | date:'dd MMM yyyy') : '—' }}</td>
                <td>
                  <span class="status-pill" [class.status-pill--active]="a.isActive" [class.status-pill--inactive]="!a.isActive">
                    {{ a.isActive ? 'Active' : 'Inactive' }}
                  </span>
                </td>
                <td>
                  <button class="action-btn action-btn--delete" title="Remove" (click)="removeAssignment(a.id)">🗑️</button>
                </td>
              </tr>
            </tbody>
          </table>
          <ng-template #emptyAssignTpl>
            <div class="empty-state">
              <div class="empty-state__icon">👥</div>
              <div class="empty-state__title">No assignments yet</div>
              <div class="empty-state__subtitle">Assign shifts to employees from the Shifts tab</div>
            </div>
          </ng-template>
        </div>
      </div>

      <!-- Error -->
      <div class="alert alert--error" *ngIf="error()">{{ error() }}</div>

      <!-- Delete Confirm Modal -->
      <div class="modal-overlay" *ngIf="deleteTarget()" (click)="deleteTarget.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal__icon">⚠️</div>
          <h3 class="modal__title">Delete Shift</h3>
          <p class="modal__body">Are you sure you want to delete <strong>{{ deleteTarget()?.name }}</strong>? This cannot be undone.</p>
          <div class="modal__actions">
            <button class="btn btn--ghost" (click)="deleteTarget.set(null)">Cancel</button>
            <button class="btn btn--danger" (click)="deleteShift()">Delete</button>
          </div>
        </div>
      </div>
    </div>

    <ng-template #loadingTpl>
      <div class="loading-state">
        <div class="spinner"></div>
        <p>Loading...</p>
      </div>
    </ng-template>

    <ng-template #emptyTpl>
      <div class="empty-state">
        <div class="empty-state__icon">⏰</div>
        <div class="empty-state__title">No shifts found</div>
        <div class="empty-state__subtitle">Create your first shift template to get started</div>
        <button class="btn btn--primary" routerLink="/shifts/new">Create Shift</button>
      </div>
    </ng-template>
  `,
  styles: [`
    :host { display: block; font-family: 'Inter', sans-serif; }

    .shifts-page { padding: 24px; max-width: 1400px; margin: 0 auto; }

    /* Header */
    .page-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; gap: 16px; flex-wrap: wrap; }
    .page-title { font-size: 28px; font-weight: 700; color: #1e293b; margin: 0; display: flex; align-items: center; gap: 10px; }
    .page-title__icon { font-size: 32px; }
    .page-subtitle { color: #64748b; margin: 4px 0 0; font-size: 14px; }
    .page-header__actions { display: flex; gap: 10px; align-items: center; }

    /* Stats */
    .stats-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-bottom: 28px; }
    .stat-card { display: flex; align-items: center; gap: 16px; background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 1px 4px rgba(0,0,0,.06), 0 0 0 1px rgba(0,0,0,.04); }
    .stat-card__icon { font-size: 32px; width: 52px; height: 52px; border-radius: 14px; display: flex; align-items: center; justify-content: center; }
    .stat-card--blue .stat-card__icon { background: #dbeafe; }
    .stat-card--green .stat-card__icon { background: #dcfce7; }
    .stat-card--purple .stat-card__icon { background: #f3e8ff; }
    .stat-card--orange .stat-card__icon { background: #ffedd5; }
    .stat-card__value { font-size: 26px; font-weight: 700; color: #1e293b; }
    .stat-card__label { font-size: 12px; color: #64748b; margin-top: 2px; font-weight: 500; }

    /* Tabs */
    .tabs { display: flex; gap: 4px; margin-bottom: 20px; background: #f1f5f9; padding: 4px; border-radius: 12px; width: fit-content; }
    .tab-btn { padding: 8px 20px; border: none; background: transparent; border-radius: 10px; cursor: pointer; font-size: 14px; font-weight: 500; color: #64748b; transition: all .2s; }
    .tab-btn--active { background: #fff; color: #6366f1; font-weight: 600; box-shadow: 0 1px 4px rgba(0,0,0,.1); }

    /* Filters */
    .filters-bar { display: flex; gap: 12px; margin-bottom: 20px; align-items: center; flex-wrap: wrap; }
    .search-box { display: flex; align-items: center; background: #fff; border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 8px 14px; gap: 8px; flex: 1; min-width: 240px; }
    .search-box__input { border: none; outline: none; font-size: 14px; flex: 1; background: transparent; }
    .filter-select { border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 9px 14px; font-size: 14px; background: #fff; cursor: pointer; outline: none; }

    /* Table */
    .table-card { background: #fff; border-radius: 16px; box-shadow: 0 1px 4px rgba(0,0,0,.06), 0 0 0 1px rgba(0,0,0,.04); overflow-x: auto; overflow-y: hidden; position: relative; }
    .data-table { width: 100%; min-width: 900px; border-collapse: collapse; }
    .data-table th { background: #f8fafc; padding: 14px 16px; text-align: left; font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: .5px; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .data-table td { padding: 14px 16px; border-bottom: 1px solid #f1f5f9; font-size: 14px; color: #334155; vertical-align: middle; white-space: nowrap; }
    .data-table tr:last-child td { border-bottom: none; }
    .data-table tr:hover td { background: #f8fafc; }

    /* Shift name cell */
    .shift-name { display: flex; align-items: center; gap: 12px; }
    .shift-badge { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 16px; flex-shrink: 0; }
    .shift-badge--general { background: #dbeafe; }
    .shift-badge--morning { background: #fef9c3; }
    .shift-badge--evening { background: #fce7f3; }
    .shift-badge--night { background: #ede9fe; }
    .shift-badge--custom { background: #f1f5f9; }

    /* Type chip */
    .type-chip { padding: 3px 10px; border-radius: 20px; font-size: 12px; font-weight: 600; }
    .type-chip--general { background: #dbeafe; color: #1d4ed8; }
    .type-chip--morning { background: #fef9c3; color: #a16207; }
    .type-chip--evening { background: #fce7f3; color: #9d174d; }
    .type-chip--night { background: #ede9fe; color: #6d28d9; }
    .type-chip--custom { background: #f1f5f9; color: #475569; }

    /* Timing */
    .timing { display: flex; align-items: center; gap: 6px; }
    .time-badge { background: #f1f5f9; border-radius: 6px; padding: 3px 8px; font-size: 13px; font-weight: 600; color: #334155; }
    .time-sep { color: #94a3b8; font-size: 12px; }

    /* Weekly off */
    .weekly-off-tags { display: flex; gap: 4px; flex-wrap: wrap; }
    .day-tag { background: #f0fdf4; color: #15803d; border-radius: 6px; padding: 2px 7px; font-size: 11px; font-weight: 600; }

    /* OT badge */
    .ot-badge { font-size: 12px; font-weight: 600; padding: 3px 8px; border-radius: 6px; background: #f1f5f9; color: #94a3b8; }
    .ot-badge--on { background: #dcfce7; color: #15803d; }

    /* Status pill */
    .status-pill { padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; }
    .status-pill--active { background: #dcfce7; color: #15803d; }
    .status-pill--inactive { background: #fef2f2; color: #dc2626; }

    /* Action buttons */
    .action-btns { display: flex; gap: 6px; }
    .action-btn { width: 32px; height: 32px; border: none; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 14px; transition: all .15s; }
    .action-btn--assign { background: #ede9fe; }
    .action-btn--assign:hover { background: #ddd6fe; }
    .action-btn--edit { background: #dbeafe; }
    .action-btn--edit:hover { background: #bfdbfe; }
    .action-btn--delete { background: #fef2f2; }
    .action-btn--delete:hover { background: #fecaca; }

    /* Pagination */
    .pagination { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 16px; border-top: 1px solid #f1f5f9; }
    .page-btn { border: 1.5px solid #e2e8f0; background: #fff; border-radius: 8px; padding: 6px 12px; cursor: pointer; font-size: 16px; }
    .page-btn:disabled { opacity: .4; cursor: not-allowed; }
    .page-info { font-size: 14px; color: #64748b; }

    /* Buttons */
    .btn { padding: 9px 18px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; border: none; display: inline-flex; align-items: center; gap: 6px; transition: all .2s; text-decoration: none; }
    .btn--primary { background: #6366f1; color: #fff; }
    .btn--primary:hover { background: #4f46e5; }
    .btn--outline { background: #fff; color: #6366f1; border: 1.5px solid #6366f1; }
    .btn--outline:hover { background: #eef2ff; }
    .btn--ghost { background: #f1f5f9; color: #475569; }
    .btn--ghost:hover { background: #e2e8f0; }
    .btn--danger { background: #dc2626; color: #fff; }
    .btn--danger:hover { background: #b91c1c; }
    .btn--sm { padding: 6px 12px; font-size: 13px; }

    /* Empty State */
    .empty-state { padding: 60px 24px; text-align: center; }
    .empty-state__icon { font-size: 48px; margin-bottom: 12px; }
    .empty-state__title { font-size: 18px; font-weight: 600; color: #334155; margin-bottom: 6px; }
    .empty-state__subtitle { color: #64748b; font-size: 14px; margin-bottom: 20px; }

    /* Loading */
    .loading-state { padding: 60px; text-align: center; color: #64748b; }
    .spinner { width: 36px; height: 36px; border: 3px solid #e2e8f0; border-top-color: #6366f1; border-radius: 50%; animation: spin .7s linear infinite; margin: 0 auto 12px; }
    @keyframes spin { to { transform: rotate(360deg); } }

    /* Alert */
    .alert { padding: 12px 18px; border-radius: 10px; margin-top: 16px; font-size: 14px; }
    .alert--error { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }

    /* Modal */
    .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.45); display: flex; align-items: center; justify-content: center; z-index: 1000; }
    .modal { background: #fff; border-radius: 20px; padding: 32px; max-width: 420px; width: 90%; text-align: center; }
    .modal__icon { font-size: 40px; margin-bottom: 12px; }
    .modal__title { font-size: 20px; font-weight: 700; color: #1e293b; margin: 0 0 8px; }
    .modal__body { color: #64748b; font-size: 14px; margin-bottom: 24px; }
    .modal__actions { display: flex; gap: 10px; justify-content: center; }

    /* Utility */
    .fw-600 { font-weight: 600; }
    .text-muted { color: #94a3b8; }
    .text-sm { font-size: 12px; }
  `]
})
export class ShiftListComponent implements OnInit {
  private shiftService = inject(ShiftService);
  private router = inject(Router);
  private authService = inject(AuthService);

  activeTab = signal<'shifts' | 'assignments'>('shifts');
  shifts = signal<Shift[]>([]);
  assignments = signal<any[]>([]);
  loading = signal(false);
  error = signal<string | null>(null);
  deleteTarget = signal<Shift | null>(null);
  pagination = signal({ page: 1, limit: 50, total: 0, totalPages: 1 });

  searchTerm = '';
  filterActive = '';

  // Stats
  totalShifts = computed(() => this.shifts().length);
  activeShifts = computed(() => this.shifts().filter(s => s.isActive).length);
  nightShifts = computed(() => this.shifts().filter(s => s.shiftType === 'night').length);
  totalAssignments = signal(0);

  ngOnInit() {
    this.loadShifts();
  }

  loadShifts() {
    this.activeTab.set('shifts');
    this.loading.set(true);
    this.error.set(null);

    const filters: any = { page: this.pagination().page, limit: 50 };
    if (this.searchTerm) filters.search = this.searchTerm;
    if (this.filterActive) filters.isActive = this.filterActive;

    this.shiftService.getAllShifts(filters).subscribe({
      next: (res) => {
        this.shifts.set(res.data.shifts);
        this.pagination.set(res.data.pagination);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to load shifts');
        this.loading.set(false);
      }
    });
  }

  loadAssignments() {
    this.activeTab.set('assignments');
    this.loading.set(true);
    this.error.set(null);

    this.shiftService.getAllAssignments({ limit: 100 }).subscribe({
      next: (res) => {
        this.assignments.set(res.data.assignments);
        this.totalAssignments.set(res.data.pagination.total);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to load assignments');
        this.loading.set(false);
      }
    });
  }

  onSearch() {
    clearTimeout((this as any)._searchTimer);
    (this as any)._searchTimer = setTimeout(() => this.loadShifts(), 350);
  }

  clearFilters() {
    this.searchTerm = '';
    this.filterActive = '';
    this.loadShifts();
  }

  changePage(page: number) {
    this.pagination.update(p => ({ ...p, page }));
    this.loadShifts();
  }

  confirmDelete(shift: Shift) {
    this.deleteTarget.set(shift);
  }

  deleteShift() {
    const target = this.deleteTarget();
    if (!target) return;
    this.shiftService.deleteShift(target.id).subscribe({
      next: () => {
        this.deleteTarget.set(null);
        this.loadShifts();
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to delete shift');
        this.deleteTarget.set(null);
      }
    });
  }

  removeAssignment(id: string) {
    if (!confirm('Remove this shift assignment?')) return;
    this.shiftService.removeAssignment(id).subscribe({
      next: () => this.loadAssignments(),
      error: (err) => this.error.set(err?.error?.message || 'Failed to remove assignment')
    });
  }

  getShiftIcon(type: string): string {
    const icons: Record<string, string> = {
      general: '🏢', morning: '🌅', evening: '🌆', night: '🌙', custom: '⚙️'
    };
    return icons[type] || '⏰';
  }

  formatTime(time: string): string {
    if (!time) return '';
    const [h, m] = time.split(':');
    const hour = parseInt(h);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${m} ${ampm}`;
  }
}
