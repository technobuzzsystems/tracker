import type { SupervisorTeam } from '../../attendance/services/work-area-tracking.service';
import { Component, OnInit, OnDestroy, DestroyRef, inject, signal, computed } from '@angular/core';
import { ALL_TEAMS, matchesTeam, SupervisorFilterComponent } from '../../attendance/pages/work-area-tracking/supervisor-filter.component';
import { CommonModule, DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { WorkAreaTrackingService, AssignedWorkAreaRoute } from '../../attendance/services/work-area-tracking.service';
import { RealTimeService } from '../../../core/services/real-time';
import { LiveRouteMapModalComponent } from '../../attendance/pages/work-area-tracking/live-route-map-modal.component';

@Component({
  selector: 'app-tracker-live-map-page',
  standalone: true,
  imports: [CommonModule, RouterLink, DatePipe, MatIconModule, LiveRouteMapModalComponent, SupervisorFilterComponent],
  template: `
    <div class="tl-page">
      <div class="tl-head">
        <div>
          <h1>Live Monitor &amp; Interactive Map</h1>
          <p>Choose a supervisor to see their team on the map.</p>
        </div>
        <div class="tl-actions">
          <button
            type="button"
            class="btn-ref"
            (click)="toggleAutoRefresh()"
            [title]="autoRefreshEnabled() ? 'Click to pause auto-refresh' : 'Click to resume auto-refresh'">
            <mat-icon>{{ autoRefreshEnabled() ? 'sync' : 'pause_circle' }}</mat-icon>
            {{ autoRefreshEnabled() ? 'Auto: ' + countdown() + 's' : 'Paused' }}
          </button>
          <button type="button" class="btn-map" (click)="openMap('ALL')">
            <mat-icon>map</mat-icon> See Live on Full Map
          </button>
          <button type="button" class="btn-ref" (click)="loadAll()">
            <mat-icon>refresh</mat-icon> Refresh
          </button>
        </div>
      </div>

      <div class="panel-card">
        <div class="team-row">
          <app-supervisor-filter [supervisors]="supervisors()" [sessions]="sessions()"
              [selected]="supervisorId()" (changed)="supervisorId.set($event)" />
          <span aria-live="polite">{{ teamSessions().length }} tracking</span>
        </div>
        @if (teamSessions().length === 0) {
          <div class="empty-box">
            <mat-icon>location_off</mat-icon>
            <h3>{{ supervisorId() === 'ALL' ? 'No employees tracking right now' : 'No one on this team is tracking right now' }}</h3>
            <p>Once an employee starts tracking or starts a Ride from ESS, they appear here live.</p>
            <button type="button" class="btn-map mt-2" (click)="openMap('ALL')">
              <mat-icon>map</mat-icon> Open Map (View Assigned Routes)
            </button>
          </div>
        } @else {
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Assigned / Active Route</th>
                  <th>Zone Status</th>
                  <th>Distance</th>
                  <th>Live Location</th>
                  <th>Device</th>
                  <th>Exit / Reason</th>
                  <th>Last Ping</th>
                  <th style="text-align:right;">Live Map</th>
                </tr>
              </thead>
              <tbody>
                @for (s of teamSessions(); track s.id) {
                  <tr [class.row-alert]="s.current_zone_status === 'outside' || s.current_zone_status === 'checking' || s.gps_state === 'checking_location' || s.device_changed">
                    <td>
                      <strong>{{ s.employee_name }}</strong>
                      <small class="d-block text-muted">Supervisor · {{ s.supervisor_id ? s.supervisor_name : 'Unassigned' }}</small>
                      <small class="d-block text-muted">{{ s.employee_code }} • {{ s.branch_name || 'Main' }}</small>
                    </td>
                    <td>
                      <span class="route-pill">
                        {{ !s.assigned_routes?.length ? 'No route' : s.route_mode === 'all' ? 'All assigned (' + s.assigned_routes.length + ')' : (s.route_name || 'Assigned route') }}
                      </span>
                    </td>
                    <td>
                      <span class="zone-chip" [class.chip-out]="s.current_zone_status === 'outside' || s.gps_state === 'outside'" [class.chip-warn]="s.current_zone_status !== 'outside' && s.gps_state !== 'outside' && (s.current_zone_status === 'checking' || s.gps_state === 'checking_location')" [class.chip-in]="s.current_zone_status !== 'outside' && s.gps_state !== 'outside' && s.current_zone_status !== 'checking' && s.gps_state !== 'checking_location'">
                        {{ !s.assigned_routes?.length ? 'WAITING FOR ROUTE' : (s.current_zone_status === 'outside' || s.gps_state === 'outside') ? '🚨 OUTSIDE' : ((s.current_zone_status === 'checking' || s.gps_state === 'checking_location') ? '⚠️ CHECKING' : '✅ INSIDE') }}
                      </span>
                    </td>
                    <td><strong>{{ s.last_distance_m == null || !s.assigned_routes?.length ? '—' : s.last_distance_m + ' m' }}</strong></td>
                    <td>
                      @if (s.last_lat && s.last_lng) {
                        <a [href]="'https://www.google.com/maps?q=' + s.last_lat + ',' + s.last_lng" target="_blank" class="map-link">
                          📍 {{ s.last_address || (s.last_lat + ', ' + s.last_lng) }} ↗
                        </a>
                      } @else {
                        <span>—</span>
                      }
                    </td>
                    <td>
                      <span class="dev-txt">{{ s.device_name || 'Unknown' }}</span>
                      @if (s.device_changed) {
                        <span class="warn-badge d-block">⚠️ Device Changed!</span>
                      }
                    </td>
                    <td>
                      @if (!s.assigned_routes?.length) {
                        <span class="pending-pill">Assignment needed</span>
                      } @else if (s.current_zone_status === 'outside' || s.gps_state === 'outside' || s.current_zone_status === 'checking' || s.gps_state === 'checking_location') {
                        @if (s.active_exit_reason) {
                          <span class="reason-pill">{{ s.active_exit_reason }}</span>
                        } @else {
                          <span class="pending-pill">{{ (s.current_zone_status === 'outside' || s.gps_state === 'outside') ? 'Reason Pending' : 'Verifying Exit' }}</span>
                        }
                      } @else {
                        <span class="text-muted">—</span>
                      }
                    </td>
                    <td>{{ s.last_ping_at | date:'hh:mm:ss a' }}</td>
                    <td style="text-align:right;">
                      @if (canManageRoutes()) {
                        <a class="btn-row-live edit-routes" routerLink="/tracker/routes" [queryParams]="{worker:s.employee_id}">
                          <mat-icon>alt_route</mat-icon> Manage routes
                        </a>
                      }
                      <button
                        type="button"
                        class="btn-row-live"
                        [class.btn-red]="s.current_zone_status === 'outside'"
                        (click)="openMap(s.employee_id)">
                        <mat-icon>my_location</mat-icon> See Live
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      @if (showMap()) {
        <app-live-route-map-modal
          [sessions]="sessions()"
          [supervisors]="supervisors()"
          [allRoutes]="routes()"
          [initialEmployeeId]="mapEmpId()"
          [parentRefreshes]="true"
          [supervisorId]="supervisorId()"
          (supervisorIdChange)="supervisorId.set($event)"
          (refreshRequested)="loadAll()"
          (close)="showMap.set(false)">
        </app-live-route-map-modal>
      }
    </div>
  `,
  styles: [`
    .team-row { display:flex; align-items:center; gap:10px 16px; flex-wrap:wrap; margin-bottom:16px; }
    .team-row span { color:#047361; font-size:13px; font-weight:700; }
    .tl-page { display: flex; flex-direction: column; gap: 16px; }
    .tl-head {
      background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px;
    }
    .tl-head h1 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    .tl-head p { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; }
    .tl-actions { display: flex; gap: 9px; flex-wrap: wrap; }
    .btn-map {
      border: none; background: linear-gradient(135deg, #16a34a, #059669); color: #fff;
      padding: 9px 16px; border-radius: 10px; font-weight: 700; font-size: 0.84rem;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
    }
    .btn-ref {
      border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; padding: 8px 13px;
      border-radius: 10px; font-weight: 600; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
    }
    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }
    .empty-box { text-align: center; padding: 44px 16px; color: #64748b; }
    .empty-box mat-icon { font-size: 46px; width: 46px; height: 46px; color: #cbd5e1; }
    .empty-box h3 { margin: 10px 0 4px; color: #0f172a; }
    .table-wrap { overflow-x: auto; }
    .data-tbl { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
    .data-tbl th { text-align: left; padding: 10px 12px; background: #f8fafc; color: #64748b; font-size: 0.73rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .data-tbl td { padding: 11px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .row-alert { background: #fff7ed; }
    .route-pill { background: #eef2ff; color: #4338ca; padding: 3px 9px; border-radius: 8px; font-weight: 700; font-size: 0.77rem; }
    .zone-chip { padding: 4px 10px; border-radius: 12px; font-size: 0.73rem; font-weight: 800; white-space: nowrap; }
    .chip-in { background: #dcfce7; color: #15803d; }
    .chip-warn { background: #fef3c7; color: #b45309; }
    .chip-out { background: #fee2e2; color: #b91c1c; }
    .map-link { color: #2563eb; text-decoration: none; font-weight: 600; font-size: 0.8rem; }
    .dev-txt { font-size: 0.79rem; color: #334155; }
    .warn-badge { background: #fef3c7; color: #b45309; border: 1px solid #f59e0b; padding: 2px 6px; border-radius: 6px; font-size: 0.7rem; font-weight: 700; margin-top: 3px; width: fit-content; }
    .reason-pill { background: #e0f2fe; color: #0369a1; padding: 3px 8px; border-radius: 8px; font-size: 0.75rem; font-weight: 600; }
    .pending-pill { background: #fee2e2; color: #dc2626; padding: 3px 8px; border-radius: 8px; font-size: 0.73rem; font-weight: 600; }
    .btn-row-live {
      border: 1px solid #16a34a; background: #f0fdf4; color: #15803d; padding: 5px 10px; border-radius: 8px;
      font-weight: 700; font-size: 0.76rem; display: inline-flex; align-items: center; gap: 4px; cursor: pointer;
    }
    .edit-routes { text-decoration:none; margin:3px; white-space:nowrap; }
    .btn-row-live.btn-red { border-color: #dc2626; background: #fef2f2; color: #b91c1c; }
    .btn-row-live mat-icon { font-size: 15px; width: 15px; height: 15px; }
  `]
})
export class TrackerLiveMapPageComponent implements OnInit, OnDestroy {
  private trackingService = inject(WorkAreaTrackingService);
  private realTime = inject(RealTimeService);
  private destroyRef = inject(DestroyRef);

  sessions = signal<any[]>([]);
  supervisors = signal<SupervisorTeam[]>([]);
  readonly supervisorId = signal<string>(ALL_TEAMS);
  readonly teamSessions = computed(() => this.sessions().filter(s => matchesTeam(s, this.supervisorId())));
  canManageRoutes = signal(false);
  routes = signal<AssignedWorkAreaRoute[]>([]);
  showMap = signal(false);
  mapEmpId = signal('ALL');
  autoRefreshEnabled = signal(true);
  countdown = signal(30);
  Number = Number;
  private tickTimer: any = null;

  ngOnInit(): void {
    this.loadAll();
    this.realTime.onWorkAreaAlert()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadAll());

    // Auto-refresh live map & active positions every 30 seconds
    this.tickTimer = setInterval(() => {
      if (!this.autoRefreshEnabled()) return;
      const next = this.countdown() - 1;
      if (next <= 0) {
        this.countdown.set(30);
        this.loadAll();
      } else {
        this.countdown.set(next);
      }
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  toggleAutoRefresh(): void {
    this.autoRefreshEnabled.update((v) => !v);
    if (this.autoRefreshEnabled()) {
      this.countdown.set(30);
    }
  }

  loadAll(): void {
    this.countdown.set(30);
    this.trackingService.getLiveMonitor().subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.canManageRoutes.set(!!res.data.canManageRoutes);
          this.sessions.set(res.data.activeSessions || []);
          this.supervisors.set(res.data.supervisors || []);
        }
      },
      error: () => {}
    });
    this.trackingService.listRoutes().subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.routes.set(res.data.routes || []);
        }
      },
      error: () => {}
    });
  }

  openMap(empId: string): void {
    this.mapEmpId.set(empId || 'ALL');
    this.loadAll();
    this.showMap.set(true);
  }
}
