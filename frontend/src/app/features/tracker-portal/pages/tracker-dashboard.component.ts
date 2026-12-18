import { Component, OnInit, DestroyRef, inject, signal, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';

import { WorkAreaTrackingService, AssignedWorkAreaRoute } from '../../attendance/services/work-area-tracking.service';
import { RealTimeService } from '../../../core/services/real-time';
import { LiveRouteMapModalComponent } from '../../attendance/pages/work-area-tracking/live-route-map-modal.component';

@Component({
  selector: 'app-tracker-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, DatePipe, MatIconModule, LiveRouteMapModalComponent],
  template: `
    <div class="td-page">
      <!-- Header -->
      <div class="td-header">
        <div>
          <h1>Field Tracking &amp; Rides Dashboard</h1>
          <p>Area-wise employee counts • Live route compliance • Daily ride completion &amp; route time summary</p>
        </div>
        <div class="td-head-actions">
          <input type="date" class="date-inp" [(ngModel)]="selectedDate" (ngModelChange)="loadDashboard()" />
          <button type="button" class="btn-live-map" (click)="openLiveMap('ALL')">
            <mat-icon>map</mat-icon> See Live Map
          </button>
          <button type="button" class="btn-ref" (click)="loadDashboard()">
            <mat-icon>refresh</mat-icon> Refresh
          </button>
        </div>
      </div>

      <!-- KPI Grid -->
      <div class="kpi-grid">
        <div class="kpi-card k-blue">
          <div class="k-ico"><mat-icon>radar</mat-icon></div>
          <div>
            <strong>{{ kpis().activeTrackingCount }}</strong>
            <span>Active Tracking Now</span>
          </div>
        </div>
        <div class="kpi-card k-green">
          <div class="k-ico"><mat-icon>verified_user</mat-icon></div>
          <div>
            <strong>{{ kpis().insideCount }}</strong>
            <span>Inside Route</span>
          </div>
        </div>
        <div class="kpi-card k-red">
          <div class="k-ico"><mat-icon>wrong_location</mat-icon></div>
          <div>
            <strong>{{ kpis().outsideCount }}</strong>
            <span>Outside Route (Alert)</span>
          </div>
        </div>
        <div class="kpi-card k-indigo">
          <div class="k-ico"><mat-icon>two_wheeler</mat-icon></div>
          <div>
            <strong>{{ kpis().totalRidesCompleted }} / {{ kpis().totalRidesTarget }}</strong>
            <span>Rides Completed Today</span>
          </div>
        </div>
        <div class="kpi-card k-emerald">
          <div class="k-ico"><mat-icon>emoji_events</mat-icon></div>
          <div>
            <strong>{{ kpis().employeesCompletedAll }}</strong>
            <span>Completed All Rides</span>
          </div>
        </div>
        <div class="kpi-card k-amber">
          <div class="k-ico"><mat-icon>schedule</mat-icon></div>
          <div>
            <strong>{{ kpis().employeesDelayed }}</strong>
            <span>Delayed / Overdue</span>
          </div>
        </div>
      </div>

      <!-- SECTION 0: TODAY'S PUNCH IN / PUNCH OUT LIVE STATUS BOARD -->
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h3>🕒 Employee Punch In / Punch Out Status ({{ selectedDate }})</h3>
            <small>Live visibility into who Punched In, who Punched Out, and who has not punched in yet</small>
          </div>
          <div class="filter-pills">
            <button type="button" [class.active]="punchFilter() === 'ALL'" (click)="punchFilter.set('ALL')">
              All ({{ todayPunchList().length }})
            </button>
            <button type="button" [class.active]="punchFilter() === 'PUNCHED_IN'" (click)="punchFilter.set('PUNCHED_IN')">
              🟢 Punched In ({{ kpis().punchedInCount || 0 }})
            </button>
            <button type="button" [class.active]="punchFilter() === 'PUNCHED_OUT'" (click)="punchFilter.set('PUNCHED_OUT')">
              ✅ Punched Out ({{ kpis().punchedOutCount || 0 }})
            </button>
            <button type="button" [class.active]="punchFilter() === 'NOT_IN'" (click)="punchFilter.set('NOT_IN')">
              ⚪ Not In ({{ kpis().notPunchedInCount || 0 }})
            </button>
            @if ((kpis().pendingShortcutsCount || 0) > 0) {
              <a routerLink="/tracker/shortcuts" class="link-btn link-amber">🛣️ {{ kpis().pendingShortcutsCount }} Shortcut(s) Pending</a>
            }
            <a routerLink="/tracker/accounts" class="link-btn">🔑 Manage Field Logins</a>
          </div>
        </div>

        @if (filteredPunchList().length === 0) {
          <div class="empty-box">
            <mat-icon>how_to_reg</mat-icon>
            <p>No employees match this Punch In/Out filter.</p>
          </div>
        } @else {
          <div class="punch-chips-grid">
            @for (p of filteredPunchList(); track p.employee_id) {
              <div class="punch-mini-card"
                [class.pm-in]="p.punch_state === 'PUNCHED_IN'"
                [class.pm-out]="p.punch_state === 'PUNCHED_OUT'">
                <div class="pm-top">
                  <div>
                    <strong>{{ p.employee_name }}</strong>
                    <small class="d-block">{{ p.employee_code }} @if (p.branch_name) { • {{ p.branch_name }} }</small>
                  </div>
                  @if (p.punch_state === 'PUNCHED_IN') {
                    <span class="pm-badge b-in">🟢 IN {{ p.check_in }}</span>
                  } @else if (p.punch_state === 'PUNCHED_OUT') {
                    <span class="pm-badge b-out">✅ OUT {{ p.check_out }}</span>
                  } @else {
                    <span class="pm-badge b-idle">⚪ NOT IN</span>
                  }
                </div>
                <div class="pm-foot">
                  @if (p.punch_state === 'PUNCHED_OUT') {
                    <span>IN: {{ p.check_in }} • {{ p.work_hours || 0 }}h</span>
                  } @else if (p.live_tracking) {
                    <button type="button" class="btn-pm-map" [class.btn-pm-red]="p.live_zone_status === 'outside'" (click)="openLiveMap(p.employee_id)">
                      {{ p.live_zone_status === 'outside' ? '🚨 OUTSIDE — See Map' : '📍 TRACKING LIVE — See Map' }}
                    </button>
                  } @else {
                    <span>{{ p.field_username ? ('User: ' + p.field_username) : 'Field login not set' }}</span>
                  }
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- SECTION 1: AREA / ROUTE-WISE EMPLOYEE COUNT -->
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h3>📍 Area / Route-Wise Employee Count ({{ areaCounts().length }} Tracks)</h3>
            <small>Shows how many employees are assigned &amp; currently active on each route/area</small>
          </div>
          <a routerLink="/tracker/routes" class="link-btn">+ Manage Routes</a>
        </div>

        @if (areaCounts().length === 0) {
          <div class="empty-box">
            <mat-icon>alt_route</mat-icon>
            <p>No areas/routes assigned yet. Go to <b>Assign Routes</b> to map work areas for employees.</p>
          </div>
        } @else {
          <div class="area-cards-grid">
            @for (a of areaCounts(); track a.areaName) {
              <div class="area-card" [class.area-alert]="a.outsideCount > 0">
                <div class="area-top">
                  <strong class="area-name">{{ a.areaName }}</strong>
                  <span class="emp-total-pill">{{ a.assignedEmployeesCount }} {{ a.assignedEmployeesCount === 1 ? 'Employee' : 'Employees' }}</span>
                </div>
                <div class="area-stats">
                  <span class="st-chip st-blue">Active: <b>{{ a.activeEmployeesCount }}</b></span>
                  <span class="st-chip st-green">Inside: <b>{{ a.insideCount }}</b></span>
                  <span class="st-chip st-red">Outside: <b>{{ a.outsideCount }}</b></span>
                  @if (a.ridesTarget > 0) {
                    <span class="st-chip st-purple">Rides: <b>{{ a.ridesCompleted }}/{{ a.ridesTarget }}</b></span>
                  }
                </div>
                <div class="area-emp-list">
                  @for (emp of a.employees; track emp.employeeId) {
                    <span
                      class="emp-mini-tag"
                      [class.tag-in]="emp.liveStatus === 'INSIDE'"
                      [class.tag-out]="emp.liveStatus === 'OUTSIDE'"
                      (click)="emp.liveStatus !== 'IDLE' ? openLiveMap(emp.employeeId) : null">
                      <span class="mini-dot"></span>
                      {{ emp.employeeName }} ({{ emp.employeeCode }})
                    </span>
                  }
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- SECTION 2: EMPLOYEE RIDE COMPLETION BOARD -->
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h3>🏍️ Employee Ride Completion Board ({{ selectedDate }})</h3>
            <small>Track who completed all assigned rides within the set time window vs pending or delayed</small>
          </div>
          <div class="filter-pills">
            <button type="button" [class.active]="boardFilter() === 'ALL'" (click)="boardFilter.set('ALL')">
              All ({{ rideBoard().length }})
            </button>
            <button type="button" [class.active]="boardFilter() === 'ALL_COMPLETED'" (click)="boardFilter.set('ALL_COMPLETED')">
              ✅ All Rides Done ({{ kpis().employeesCompletedAll }})
            </button>
            <button type="button" [class.active]="boardFilter() === 'IN_PROGRESS'" (click)="boardFilter.set('IN_PROGRESS')">
              🔄 In Progress ({{ kpis().employeesInProgress }})
            </button>
            <button type="button" [class.active]="boardFilter() === 'DELAYED'" (click)="boardFilter.set('DELAYED')">
              ⏰ Delayed ({{ kpis().employeesDelayed }})
            </button>
            <a routerLink="/tracker/rides" class="link-btn">+ Assign Rides</a>
          </div>
        </div>

        @if (filteredBoard().length === 0) {
          <div class="empty-box">
            <mat-icon>two_wheeler</mat-icon>
            <p>No ride schedules found for this date/filter. Click <b>+ Assign Rides</b> to assign rides &amp; time windows to employees.</p>
          </div>
        } @else {
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Route / Area</th>
                  <th>Allowed Time Window</th>
                  <th>Rides Progress</th>
                  <th>Total Route Time</th>
                  <th>Completion Status</th>
                  <th>Live Zone</th>
                  <th style="text-align:right;">Map</th>
                </tr>
              </thead>
              <tbody>
                @for (r of filteredBoard(); track r.id) {
                  <tr>
                    <td>
                      <strong>{{ r.employee_name }}</strong>
                      <small class="d-block text-muted">{{ r.employee_code }} • {{ r.branch_name || 'Main' }}</small>
                    </td>
                    <td><span class="route-pill">{{ r.route_name }}</span></td>
                    <td>
                      <strong>{{ r.allowed_start_time }} – {{ r.allowed_end_time }}</strong>
                      @if (r.max_minutes_per_ride) {
                        <small class="d-block text-muted">Max {{ r.max_minutes_per_ride }}m / ride</small>
                      }
                    </td>
                    <td>
                      <div class="prog-wrap">
                        <strong>{{ r.completed_rides }} / {{ r.target_rides }} Rides</strong>
                        <div class="prog-bar">
                          <div
                            class="prog-fill"
                            [class.fill-done]="r.all_completed"
                            [class.fill-delay]="r.completion_status === 'DELAYED'"
                            [style.width.%]="(r.completed_rides / (r.target_rides || 1)) * 100">
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <strong>{{ r.total_route_minutes }} min</strong>
                      @if (r.first_started_at) {
                        <small class="d-block text-muted">
                          {{ r.first_started_at | date:'hh:mm a' }}
                          @if (r.last_completed_at) { → {{ r.last_completed_at | date:'hh:mm a' }} }
                        </small>
                      }
                    </td>
                    <td>
                      <span class="status-badge" [ngClass]="'st-' + (r.completion_status || 'NOT_STARTED')">
                        @if (r.completion_status === 'ALL_COMPLETED') { ✅ ALL COMPLETED }
                        @else if (r.completion_status === 'COMPLETED_LATE') { ⚠️ COMPLETED LATE }
                        @else if (r.completion_status === 'IN_PROGRESS') { 🔄 IN PROGRESS }
                        @else if (r.completion_status === 'DELAYED') { ⏰ DELAYED }
                        @else { ⏳ NOT STARTED }
                      </span>
                    </td>
                    <td>
                      @if (r.live_tracking) {
                        <span class="zone-pill" [class.z-out]="r.live_zone_status === 'outside'" [class.z-in]="r.live_zone_status !== 'outside'">
                          {{ r.live_zone_status === 'outside' ? '🚨 OUTSIDE' : '✅ INSIDE' }}
                        </span>
                      } @else {
                        <span class="text-muted">Not Tracking</span>
                      }
                    </td>
                    <td style="text-align:right;">
                      @if (r.live_tracking) {
                        <button type="button" class="btn-see-row" (click)="openLiveMap(r.employee_id)">
                          <mat-icon>my_location</mat-icon> Live
                        </button>
                      } @else {
                        <span class="text-muted">—</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      @if (showLiveMap()) {
        <app-live-route-map-modal
          [sessions]="activeSessions()"
          [allRoutes]="allRoutes()"
          [initialEmployeeId]="liveMapEmpId()"
          (refreshRequested)="loadDashboard()"
          (close)="showLiveMap.set(false)">
        </app-live-route-map-modal>
      }
    </div>
  `,
  styles: [`
    .td-page { display: flex; flex-direction: column; gap: 18px; }
    .td-header {
      background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px;
    }
    .td-header h1 { margin: 0; font-size: 1.3rem; font-weight: 800; color: #0f172a; }
    .td-header p { margin: 3px 0 0; font-size: 0.83rem; color: #64748b; }
    .td-head-actions { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
    .date-inp { padding: 8px 11px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.84rem; font-weight: 600; }
    .btn-live-map {
      border: none; background: linear-gradient(135deg, #16a34a, #059669); color: #fff;
      padding: 9px 15px; border-radius: 10px; font-weight: 700; font-size: 0.83rem;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
    }
    .btn-ref {
      border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; padding: 8px 13px; border-radius: 10px;
      font-weight: 600; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
    }

    .kpi-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 12px; }
    .kpi-card {
      background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px;
      display: flex; align-items: center; gap: 12px;
    }
    .k-ico { width: 42px; height: 42px; border-radius: 11px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .kpi-card strong { display: block; font-size: 1.3rem; font-weight: 800; color: #0f172a; line-height: 1.1; }
    .kpi-card span { font-size: 0.72rem; color: #64748b; font-weight: 600; }
    .k-blue .k-ico { background: #e0f2fe; color: #0284c7; }
    .k-green .k-ico { background: #dcfce7; color: #16a34a; }
    .k-red .k-ico { background: #fee2e2; color: #dc2626; }
    .k-indigo .k-ico { background: #eef2ff; color: #4f46e5; }
    .k-emerald .k-ico { background: #d1fae5; color: #059669; }
    .k-amber .k-ico { background: #fef3c7; color: #d97706; }

    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }
    .panel-head { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
    .panel-head h3 { margin: 0; font-size: 1.02rem; font-weight: 800; color: #0f172a; }
    .panel-head small { color: #64748b; font-size: 0.78rem; }
    .link-btn {
      background: #0f172a; color: #fff; padding: 7px 12px; border-radius: 9px; font-size: 0.78rem;
      font-weight: 700; text-decoration: none; white-space: nowrap;
    }

    .empty-box { text-align: center; padding: 34px 16px; color: #64748b; }
    .empty-box mat-icon { font-size: 42px; width: 42px; height: 42px; color: #cbd5e1; }

    .area-cards-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; }
    .area-card {
      border: 1.5px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; background: #f8fafc;
      display: flex; flex-direction: column; gap: 10px;
    }
    .area-card.area-alert { border-color: #fca5a5; background: #fff7ed; }
    .area-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .area-name { font-size: 0.96rem; font-weight: 800; color: #0f172a; }
    .emp-total-pill { background: #0f172a; color: #fff; padding: 3px 10px; border-radius: 12px; font-size: 0.73rem; font-weight: 700; }
    .area-stats { display: flex; flex-wrap: wrap; gap: 6px; }
    .st-chip { padding: 3px 8px; border-radius: 7px; font-size: 0.73rem; font-weight: 600; }
    .st-blue { background: #e0f2fe; color: #0369a1; }
    .st-green { background: #dcfce7; color: #15803d; }
    .st-red { background: #fee2e2; color: #b91c1c; }
    .st-purple { background: #eef2ff; color: #4338ca; }
    .area-emp-list { display: flex; flex-wrap: wrap; gap: 6px; }
    .emp-mini-tag {
      display: inline-flex; align-items: center; gap: 5px; background: #fff; border: 1px solid #cbd5e1;
      padding: 3px 8px; border-radius: 8px; font-size: 0.73rem; font-weight: 600; color: #334155;
    }
    .mini-dot { width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; }
    .emp-mini-tag.tag-in { border-color: #86efac; background: #f0fdf4; color: #166534; cursor: pointer; }
    .emp-mini-tag.tag-in .mini-dot { background: #16a34a; }
    .emp-mini-tag.tag-out { border-color: #fca5a5; background: #fef2f2; color: #991b1b; cursor: pointer; }
    .emp-mini-tag.tag-out .mini-dot { background: #dc2626; }

    .filter-pills { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
    .filter-pills button {
      border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 6px 11px;
      border-radius: 18px; font-size: 0.76rem; font-weight: 700; cursor: pointer;
    }
    .filter-pills button.active { background: #059669; color: #fff; border-color: #059669; }

    .table-wrap { overflow-x: auto; }
    .data-tbl { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
    .data-tbl th { text-align: left; padding: 10px 12px; background: #f8fafc; color: #64748b; font-size: 0.73rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .data-tbl td { padding: 11px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .route-pill { background: #eef2ff; color: #4338ca; padding: 3px 9px; border-radius: 8px; font-weight: 700; font-size: 0.77rem; }

    .prog-wrap { min-width: 130px; }
    .prog-bar { height: 7px; background: #e2e8f0; border-radius: 6px; overflow: hidden; margin-top: 4px; }
    .prog-fill { height: 100%; background: #0ea5e9; border-radius: 6px; transition: width 0.25s; }
    .prog-fill.fill-done { background: #16a34a; }
    .prog-fill.fill-delay { background: #dc2626; }

    .status-badge { padding: 4px 9px; border-radius: 10px; font-size: 0.72rem; font-weight: 800; white-space: nowrap; }
    .st-ALL_COMPLETED { background: #dcfce7; color: #15803d; }
    .st-COMPLETED_LATE { background: #fef3c7; color: #b45309; }
    .st-IN_PROGRESS { background: #e0f2fe; color: #0369a1; }
    .st-DELAYED { background: #fee2e2; color: #b91c1c; }
    .st-NOT_STARTED { background: #f1f5f9; color: #475569; }

    .zone-pill { padding: 3px 9px; border-radius: 10px; font-size: 0.72rem; font-weight: 700; white-space: nowrap; }
    .z-in { background: #dcfce7; color: #15803d; }
    .z-out { background: #fee2e2; color: #b91c1c; }
    .btn-see-row {
      border: 1px solid #16a34a; background: #f0fdf4; color: #15803d; padding: 5px 9px;
      border-radius: 8px; font-size: 0.75rem; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; cursor: pointer;
    }
    .btn-see-row mat-icon { font-size: 15px; width: 15px; height: 15px; }

    .link-amber { background: #fffbeb !important; border-color: #fde68a !important; color: #b45309 !important; }
    .punch-chips-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; }
    .punch-mini-card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 12px; background: #f8fafc; display: flex; flex-direction: column; gap: 7px; }
    .punch-mini-card.pm-in { border-color: #86efac; background: #f0fdf4; }
    .punch-mini-card.pm-out { border-color: #93c5fd; background: #eff6ff; }
    .pm-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; }
    .pm-top strong { font-size: 0.84rem; color: #0f172a; }
    .pm-top small { font-size: 0.72rem; color: #64748b; }
    .pm-badge { padding: 2px 7px; border-radius: 10px; font-size: 0.68rem; font-weight: 800; white-space: nowrap; }
    .pm-badge.b-in { background: #dcfce7; color: #166534; }
    .pm-badge.b-out { background: #dbeafe; color: #1e40af; }
    .pm-badge.b-idle { background: #e2e8f0; color: #475569; }
    .pm-foot { font-size: 0.74rem; color: #64748b; }
    .btn-pm-map { border: 1px solid #16a34a; background: #fff; color: #15803d; padding: 3px 8px; border-radius: 7px; font-size: 0.71rem; font-weight: 700; cursor: pointer; }
    .btn-pm-map.btn-pm-red { border-color: #dc2626; color: #b91c1c; background: #fef2f2; }

    @media (max-width: 1200px) { .kpi-grid { grid-template-columns: repeat(3, 1fr); } }
    @media (max-width: 640px) { .kpi-grid { grid-template-columns: repeat(2, 1fr); } }
  `]
})
export class TrackerDashboardComponent implements OnInit {
  private trackingService = inject(WorkAreaTrackingService);
  private realTime = inject(RealTimeService);
  private destroyRef = inject(DestroyRef);

  selectedDate = this.getTodayYMD();
  boardFilter = signal<'ALL' | 'ALL_COMPLETED' | 'IN_PROGRESS' | 'DELAYED'>('ALL');
  punchFilter = signal<'ALL' | 'PUNCHED_IN' | 'PUNCHED_OUT' | 'NOT_IN'>('ALL');

  kpis = signal({
    activeTrackingCount: 0,
    insideCount: 0,
    outsideCount: 0,
    deviceAlertCount: 0,
    totalAreasCount: 0,
    totalAssignedRoutes: 0,
    totalSchedulesCount: 0,
    totalRidesTarget: 0,
    totalRidesCompleted: 0,
    employeesCompletedAll: 0,
    employeesInProgress: 0,
    employeesDelayed: 0,
    totalEmployeesCount: 0,
    punchedInCount: 0,
    punchedOutCount: 0,
    notPunchedInCount: 0,
    pendingShortcutsCount: 0
  });
  areaCounts = signal<any[]>([]);
  rideBoard = signal<any[]>([]);
  todayPunchList = signal<any[]>([]);
  activeSessions = signal<any[]>([]);
  allRoutes = signal<AssignedWorkAreaRoute[]>([]);

  showLiveMap = signal(false);
  liveMapEmpId = signal('ALL');

  filteredPunchList = computed(() => {
    const f = this.punchFilter();
    const list = this.todayPunchList();
    return f === 'ALL' ? list : list.filter((p) => p.punch_state === f);
  });

  filteredBoard = computed(() => {
    const f = this.boardFilter();
    const list = this.rideBoard();
    if (f === 'ALL') return list;
    if (f === 'ALL_COMPLETED') return list.filter((r) => r.all_completed);
    if (f === 'IN_PROGRESS') return list.filter((r) => r.completion_status === 'IN_PROGRESS');
    if (f === 'DELAYED') return list.filter((r) => r.completion_status === 'DELAYED' || r.completion_status === 'COMPLETED_LATE');
    return list;
  });

  ngOnInit(): void {
    this.loadDashboard();
    this.loadAllRoutes();
    this.realTime.onWorkAreaAlert()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadDashboard());
  }

  private getTodayYMD(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  loadDashboard(): void {
    this.trackingService.getDashboard(this.selectedDate).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.kpis.set({ ...this.kpis(), ...res.data.kpis });
          this.areaCounts.set(res.data.areaCounts || []);
          this.rideBoard.set(res.data.rideBoard || []);
          this.todayPunchList.set(res.data.todayPunchList || []);
          this.activeSessions.set(res.data.activeSessions || []);
        }
      },
      error: () => {}
    });
  }

  loadAllRoutes(): void {
    this.trackingService.listRoutes().subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.allRoutes.set(res.data.routes || []);
        }
      },
      error: () => {}
    });
  }

  openLiveMap(empId: string): void {
    this.liveMapEmpId.set(empId || 'ALL');
    this.loadDashboard();
    this.loadAllRoutes();
    this.showLiveMap.set(true);
  }
}
