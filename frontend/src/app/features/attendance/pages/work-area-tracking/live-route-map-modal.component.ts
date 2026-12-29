import {
  Component,
  Input,
  Output,
  EventEmitter,
  AfterViewInit,
  OnChanges,
  SimpleChanges,
  OnDestroy,
  ElementRef,
  ViewChild,
  signal,
  computed,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import * as L from 'leaflet';
import { AssignedWorkAreaRoute, WorkAreaTrackingService } from '../../services/work-area-tracking.service';
import { EmployeeOverviewModalComponent } from '../../../tracker-portal/components/employee-overview-modal.component';

@Component({
  selector: 'app-live-route-map-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatSnackBarModule, EmployeeOverviewModalComponent],
  template: `
    <div class="live-map-backdrop" (click)="close.emit()">
      <div class="live-map-modal" (click)="$event.stopPropagation()">
        <!-- Header -->
        <div class="lm-head">
          <div class="lm-title">
            <div class="lm-ico"><mat-icon>map</mat-icon></div>
            <div>
              <h3>Live Employee &amp; Assigned Routes Map</h3>
              <small>
                Green = Inside Assigned Route &nbsp;•&nbsp; Amber = Checking Exit &nbsp;•&nbsp; Red = Outside Assigned Route
              </small>
            </div>
          </div>

          <div class="lm-head-actions">
            @if (lastRefreshedAt()) {
              <span style="font-size:0.72rem;color:#cbd5e1;font-weight:600;padding:0 6px;white-space:nowrap;">
                Updated {{ lastRefreshedAt() }}
              </span>
            }
            <button type="button" class="btn-lm-action" (click)="fitAllBounds()">
              <mat-icon>center_focus_strong</mat-icon> Fit All
            </button>
            <button type="button" class="btn-lm-action btn-lm-refresh" (click)="onManualRefresh($event)">
              <mat-icon>refresh</mat-icon> {{ refreshing() ? 'Refreshing...' : 'Refresh Live' }}
            </button>
            <button type="button" class="close-btn" (click)="close.emit()">
              <mat-icon>close</mat-icon>
            </button>
          </div>
        </div>

        <!-- Filter Bar & Status Chips -->
        <div class="lm-filter-bar">
          <div class="emp-chips-row">
            <button
              type="button"
              class="emp-filter-chip"
              [class.active]="zoneFilter() === 'ALL' && selectedEmployeeId() === 'ALL'"
              (click)="setZoneFilter('ALL')">
              All Live ({{ sessions.length }})
            </button>
            <button
              type="button"
              class="emp-filter-chip chip-green"
              [class.active]="zoneFilter() === 'INSIDE'"
              (click)="setZoneFilter('INSIDE')">
              <span class="status-dot dot-green"></span>
              Inside ({{ insideCount() }})
            </button>
            <button
              type="button"
              class="emp-filter-chip chip-red"
              [class.active]="zoneFilter() === 'OUTSIDE'"
              (click)="setZoneFilter('OUTSIDE')">
              <span class="status-dot dot-red"></span>
              Outside / Verifying ({{ outsideCount() }})
            </button>
            <button
              type="button"
              class="emp-filter-chip chip-gray"
              [class.active]="zoneFilter() === 'OFFLINE'"
              (click)="setZoneFilter('OFFLINE')">
              <span class="status-dot dot-gray"></span>
              Offline 5m+ ({{ offlineCount() }})
            </button>
          </div>

          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <label class="toggle-idle-routes">
              <input type="checkbox" [ngModel]="showMovementTrail()" (ngModelChange)="toggleMovementTrail($event)" />
              <span>Show live movement path</span>
            </label>
            <label class="toggle-idle-routes">
              <input type="checkbox" [ngModel]="showUnstartedRoutes()" (ngModelChange)="toggleUnstartedRoutes($event)" />
              <span>Show non-tracking routes too</span>
            </label>
          </div>
        </div>

        <!-- Map Area -->
        <div class="lm-body">
          <div #liveMapContainer class="live-map-canvas"></div>

          <!-- Legend Overlay -->
          <div class="lm-legend">
            <div class="leg-item">
              <span class="leg-swatch leg-green"></span>
              <span><b>Green Route &amp; Pin:</b> Inside Assigned Route</span>
            </div>
            <div class="leg-item">
              <span class="leg-swatch leg-red"></span>
              <span><b>Red Route &amp; Pin:</b> Outside Assigned Route (Alert)</span>
            </div>
            @if (showUnstartedRoutes()) {
              <div class="leg-item">
                <span class="leg-swatch leg-blue"></span>
                <span><b>Blue Dashed:</b> Assigned (Tracking Not Started)</span>
              </div>
            }
          </div>

          @if (visibleSessions().length === 0 && !showUnstartedRoutes()) {
            <div class="no-live-overlay">
              <mat-icon>location_off</mat-icon>
              <strong>No Active Live Tracking Sessions</strong>
              <p>Turn on "Show non-tracking routes too" above to inspect assigned routes, or wait for an employee to Start Tracking from ESS.</p>
            </div>
          }

          <!-- Mobile collapsible toggle pill (keeps 85%+ of map visible on mobile!) -->
          @if (!selectedSession() && filteredSessions().length > 0) {
            <button type="button" class="mob-list-fab" (click)="mobileListOpen.set(!mobileListOpen())">
              <mat-icon>{{ mobileListOpen() ? 'expand_more' : 'groups' }}</mat-icon>
              <span>{{ mobileListOpen() ? 'Hide List' : 'Employees (' + filteredSessions().length + ')' }}</span>
            </button>
          }

          @if (selectedSession(); as sel) {
            <div class="lm-side-card lm-detail-card">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">
                <div>
                  <button type="button" (click)="openEmpProfile(sel.employee_id)"
                          style="border:none;background:transparent;padding:0;margin:0;text-align:left;cursor:pointer;font-weight:800;font-size:14px;color:#0f172a;text-decoration:underline;text-decoration-color:#94a3b8;">
                    {{ sel.employee_name }} ↗
                  </button>
                  <div style="color:#64748b;font-size:11px;">{{ sel.employee_code }} • Sup: <b>{{ sel.supervisor_name || 'Admin' }}</b></div>
                </div>
                <button type="button" (click)="selectEmployee('ALL')" style="border:none;background:#f1f5f9;border-radius:6px;padding:2px 7px;cursor:pointer;font-weight:700;color:#475569;">← All</button>
              </div>

              @if (isOfflineSession(sel)) {
                <div style="background:#f1f5f9;border:1px solid #94a3b8;border-radius:8px;padding:8px 10px;margin-bottom:10px;color:#334155;font-size:11.5px;font-weight:700;">
                  ⚪ OFFLINE • No GPS signal for {{ sel.offline_minutes || 5 }} min (app closed or no network)
                </div>
              }

              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
                <span style="padding:3px 9px;border-radius:999px;font-weight:800;font-size:11px;"
                      [style.background]="getZoneState(sel) === 'outside' ? '#fee2e2' : (getZoneState(sel) === 'checking' ? '#fef3c7' : '#dcfce7')"
                      [style.color]="getZoneState(sel) === 'outside' ? '#b91c1c' : (getZoneState(sel) === 'checking' ? '#b45309' : '#15803d')">
                  {{ getZoneState(sel) === 'outside' ? '🚨 OUTSIDE ROUTE' : (getZoneState(sel) === 'checking' ? '⚠️ OUTSIDE (VERIFYING)' : '✅ INSIDE ROUTE') }}
                </span>
                <span style="font-weight:700;color:#475569;">{{ sel.last_distance_m ?? 0 }} m away</span>
              </div>

              @if (getZoneState(sel) !== 'inside') {
                <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:8px 10px;margin-bottom:10px;">
                  <div style="font-size:11px;color:#991b1b;font-weight:700;">⏱️ Time Outside: {{ formatOutsideDuration(sel) }}</div>
                  <div style="font-size:11px;color:#7f1d1d;margin-top:2px;">Reason: <b>{{ sel.active_exit_reason || 'Reason Pending' }}</b></div>
                  <button type="button" [disabled]="assigningPath()" (click)="assignCurrentPath(sel)"
                          style="margin-top:8px;width:100%;border:none;background:linear-gradient(135deg,#16a34a,#059669);color:#fff;padding:7px 10px;border-radius:8px;font-size:11.5px;font-weight:800;cursor:pointer;">
                    {{ assigningPath() ? 'Assigning Path...' : '✅ Assign This Path (Make Inside)' }}
                  </button>
                </div>
              }

              <div style="margin-bottom:8px;">
                <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;margin-bottom:2px;">📍 Exact Current Location</div>
                <div style="font-weight:600;line-height:1.4;">{{ sel.last_address || (sel.last_lat + ', ' + sel.last_lng) }}</div>
                @if (sel.last_lat && sel.last_lng) {
                  <div style="font-size:11px;color:#64748b;margin-top:2px;">
                    {{ sel.last_lat }}, {{ sel.last_lng }}
                    <a [href]="'https://www.google.com/maps?q=' + sel.last_lat + ',' + sel.last_lng" target="_blank" style="margin-left:6px;color:#2563eb;font-weight:600;text-decoration:none;">Open Map ↗</a>
                  </div>
                }
              </div>

              <div style="display:flex;justify-content:space-between;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:8px;">
                <span>Last Ping: <b>{{ sel.last_ping_at ? (sel.last_ping_at | date:'shortTime') : '—' }}</b></span>
                <span>{{ sel.device_name || 'Unknown' }}</span>
              </div>

              @if (sel.before_work_photo || sel.after_work_photo) {
                <div style="margin-top:10px;border-top:1px solid #e2e8f0;padding-top:8px;">
                  <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;margin-bottom:6px;">📸 Work Location Photos</div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                    @if (sel.before_work_photo) {
                      <div>
                        <div style="font-size:10px;font-weight:700;color:#1d4ed8;margin-bottom:2px;">Before Work {{ sel.before_work_at ? '(' + (sel.before_work_at | date:'shortTime') + ')' : '' }}</div>
                        <img [src]="sel.before_work_photo" alt="Before Work" style="width:100%;height:70px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;" />
                        @if (sel.before_work_address || sel.before_work_lat) {
                          <div style="font-size:9.5px;color:#475569;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                            📍 {{ sel.before_work_address || (sel.before_work_lat + ', ' + sel.before_work_lng) }}
                          </div>
                        }
                      </div>
                    }
                    @if (sel.after_work_photo) {
                      <div>
                        <div style="font-size:10px;font-weight:700;color:#15803d;margin-bottom:2px;">After Work {{ sel.after_work_at ? '(' + (sel.after_work_at | date:'shortTime') + ')' : '' }}</div>
                        <img [src]="sel.after_work_photo" alt="After Work" style="width:100%;height:70px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;" />
                        @if (sel.after_work_address || sel.after_work_lat) {
                          <div style="font-size:9.5px;color:#475569;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                            📍 {{ sel.after_work_address || (sel.after_work_lat + ', ' + sel.after_work_lng) }}
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              }

              @if (sel.live_trail && sel.live_trail.length > 0) {
                <div style="margin-top:10px;border-top:1px solid #e2e8f0;padding-top:8px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;">
                    <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;">
                      🛵 Live Path ({{ sel.live_trail.length }} pts)
                    </div>
                    <span style="font-size:10.5px;font-weight:700;color:#0f172a;background:#f1f5f9;padding:2px 7px;border-radius:999px;">
                      {{ formatWalked(sel.total_walked_m) }} walked
                    </span>
                  </div>
                  <div style="display:flex;gap:6px;margin-bottom:7px;">
                    <button type="button" (click)="toggleReplay(sel)"
                            style="flex:1;border:none;border-radius:8px;padding:6px 8px;font-size:11px;font-weight:800;cursor:pointer;color:#fff;"
                            [style.background]="isReplaying() ? '#dc2626' : '#0ea5e9'">
                      {{ isReplaying() ? '⏹ Stop Replay' : '▶ Replay Path' }}
                    </button>
                    <button type="button" (click)="fitEmployeePath(sel)"
                            style="border:1px solid #cbd5e1;background:#f8fafc;color:#334155;border-radius:8px;padding:6px 9px;font-size:11px;font-weight:700;cursor:pointer;">
                      Fit Path
                    </button>
                  </div>
                  @if (replayStatusText()) {
                    <div style="font-size:11px;background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;border-radius:7px;padding:4px 7px;margin-bottom:6px;font-weight:700;">
                      {{ replayStatusText() }}
                    </div>
                  }
                  <div style="font-size:10.5px;color:#475569;margin-bottom:5px;display:flex;justify-content:space-between;">
                    <span>🟢 Start: <b>{{ sel.live_trail[0].recorded_at | date:'shortTime' }}</b></span>
                    <span style="color:#dc2626;">🚨 Out: <b>{{ sel.outside_points_count || 0 }}</b> pts</span>
                  </div>
                  <div style="max-height:135px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;">
                    @for (pt of getCompactTrailHistory(sel.live_trail); track $index) {
                      <div (click)="focusPoint(pt)"
                           style="cursor:pointer;font-size:11px;padding:4px 7px;border-radius:6px;background:#f8fafc;border-left:3px solid;"
                           [style.borderLeftColor]="pt.is_outside ? '#dc2626' : '#16a34a'">
                        <div style="display:flex;justify-content:space-between;font-weight:600;color:#0f172a;">
                          <span>{{ pt.is_outside ? '🚨 Outside' : '✅ Inside' }} • {{ Math.round(pt.distance_from_area_m || 0) }}m</span>
                          <span style="color:#64748b;">{{ pt.recorded_at | date:'hh:mm:ss a' }}</span>
                        </div>
                        <div style="color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          {{ pt.address || (pt.latitude + ', ' + pt.longitude) }}
                        </div>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          } @else if (filteredSessions().length > 0) {
            <div class="lm-side-card lm-list-card" [class.mob-open]="mobileListOpen()">
              <div style="font-weight:800;font-size:13px;margin-bottom:8px;border-bottom:1px solid #e2e8f0;padding-bottom:6px;display:flex;justify-content:space-between;align-items:center;">
                <span>Live Employees ({{ filteredSessions().length }})</span>
                <button type="button" class="mob-close-sheet" (click)="mobileListOpen.set(false)">✕</button>
                <span class="desk-hint" style="font-size:11px;color:#64748b;font-weight:600;">Click to inspect</span>
              </div>
              <input type="text" [(ngModel)]="empSearch" placeholder="Search name / code / supervisor..."
                     style="width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:6px 9px;font-size:12px;margin-bottom:8px;" />
              <div style="display:flex;flex-direction:column;gap:6px;">
                @for (s of pagedFilteredSessions(); track s.id) {
                  <button type="button" (click)="selectEmployee(s.employee_id); mobileListOpen.set(false)"
                          style="text-align:left;width:100%;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;cursor:pointer;background:#f8fafc;display:flex;flex-direction:column;gap:3px;"
                          [style.borderLeft]="'4px solid ' + (isOfflineSession(s) ? '#64748b' : (getZoneState(s) === 'outside' ? '#dc2626' : (getZoneState(s) === 'checking' ? '#d97706' : getSupervisorColor(s.supervisor_id).main)))">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong style="font-size:12.5px;color:#0f172a;">{{ s.employee_name }}</strong>
                      @if (isOfflineSession(s)) {
                        <span style="font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;background:#e2e8f0;color:#334155;">
                          OFFLINE {{ s.offline_minutes || 5 }}m
                        </span>
                      } @else {
                        <span style="font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;"
                              [style.background]="getZoneState(s) === 'outside' ? '#fee2e2' : (getZoneState(s) === 'checking' ? '#fef3c7' : '#dcfce7')"
                              [style.color]="getZoneState(s) === 'outside' ? '#b91c1c' : (getZoneState(s) === 'checking' ? '#b45309' : '#15803d')">
                          {{ getZoneState(s) === 'outside' ? 'OUTSIDE' : (getZoneState(s) === 'checking' ? 'CHECKING' : 'INSIDE') }}
                        </span>
                      }
                    </div>
                    <div style="font-size:11px;color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      📍 {{ s.last_address || (s.last_lat + ', ' + s.last_lng) }}
                    </div>
                    @if (!isOfflineSession(s) && getZoneState(s) !== 'inside') {
                      <div style="font-size:10.5px;color:#b91c1c;font-weight:700;">
                        ⏱️ Outside: {{ formatOutsideDuration(s) }} • {{ s.last_distance_m ?? 0 }}m
                      </div>
                    }
                  </button>
                }
              </div>
              @if (filteredSessions().length > listPageSize) {
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding-top:6px;border-top:1px solid #e2e8f0;font-size:11px;">
                  <button type="button" (click)="listPage.set(Math.max(1, listPage() - 1))" [disabled]="listPage() <= 1" style="padding:3px 8px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer;">Prev</button>
                  <span>Page {{ listPage() }} / {{ listTotalPages() }}</span>
                  <button type="button" (click)="listPage.set(Math.min(listTotalPages(), listPage() + 1))" [disabled]="listPage() >= listTotalPages()" style="padding:3px 8px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer;">Next</button>
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>
    @if (profileEmployeeId()) {
      <app-employee-overview-modal
        [employeeId]="profileEmployeeId()!"
        (close)="profileEmployeeId.set(null)"
        (changed)="refreshRequested.emit()">
      </app-employee-overview-modal>
    }
  `,
  styles: [`
    .live-map-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.78);
      z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 0;
    }
    .live-map-modal {
      background: #fff; width: 100vw; max-width: 100vw; height: 100vh;
      border-radius: 0; overflow: hidden; display: flex; flex-direction: column;
      box-shadow: none;
    }
    .lm-head {
      padding: 13px 20px; background: #0f172a; color: #fff;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;
    }
    .lm-title { display: flex; align-items: center; gap: 12px; }
    .lm-ico {
      width: 40px; height: 40px; border-radius: 11px;
      background: linear-gradient(135deg, #16a34a, #0ea5e9); color: #fff;
      display: flex; align-items: center; justify-content: center;
    }
    .lm-title h3 { margin: 0; font-size: 1.05rem; font-weight: 700; color: #f8fafc; }
    .lm-title small { color: #cbd5e1; font-size: 0.78rem; }
    .lm-head-actions { display: flex; align-items: center; gap: 8px; }
    .btn-lm-action {
      border: 1px solid rgba(255,255,255,0.22); background: rgba(255,255,255,0.1);
      color: #fff; padding: 7px 12px; border-radius: 9px; font-size: 0.8rem; font-weight: 600;
      display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
    }
    .btn-lm-action:hover { background: rgba(255,255,255,0.2); }
    .btn-lm-action mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .btn-lm-refresh { background: #4f46e5; border-color: #6366f1; }
    .close-btn {
      border: none; background: rgba(255,255,255,0.16); color: #fff;
      width: 34px; height: 34px; border-radius: 50%; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
    }

    .lm-filter-bar {
      padding: 10px 18px; background: #f8fafc; border-bottom: 1px solid #e2e8f0;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;
    }
    .emp-chips-row { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
    .emp-filter-chip {
      border: 1px solid #cbd5e1; background: #fff; color: #334155;
      padding: 6px 12px; border-radius: 20px; font-size: 0.79rem; font-weight: 600;
      display: inline-flex; align-items: center; gap: 6px; cursor: pointer; transition: all 0.15s;
    }
    .emp-filter-chip.active {
      background: #0f172a; color: #fff; border-color: #0f172a;
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.22);
    }
    .emp-filter-chip.chip-green:not(.active) { border-color: #86efac; background: #f0fdf4; color: #166534; }
    .emp-filter-chip.chip-red:not(.active) { border-color: #fca5a5; background: #fef2f2; color: #991b1b; }
    .emp-filter-chip.chip-gray:not(.active) { border-color: #94a3b8; background: #f1f5f9; color: #334155; }
    .status-dot { width: 8px; height: 8px; border-radius: 50%; }
    .dot-green { background: #16a34a; }
    .dot-red { background: #dc2626; }
    .dot-gray { background: #64748b; }

    /* Side cards (desktop floating panel, mobile collapsible bottom sheet!) */
    .lm-side-card {
      position: absolute; top: 12px; right: 12px; z-index: 1000;
      width: 292px; max-height: calc(100% - 24px); overflow-y: auto;
      background: #fff; border: 1px solid #cbd5e1; border-radius: 14px;
      box-shadow: 0 10px 28px rgba(15,23,42,0.18); padding: 12px;
      font-family: Inter, sans-serif; font-size: 12px; color: #0f172a;
    }
    .lm-detail-card { width: 306px; padding: 14px; }
    .mob-list-fab { display: none; }
    .mob-close-sheet { display: none; border: none; background: #f1f5f9; border-radius: 50%; width: 26px; height: 26px; font-weight: 800; color: #334155; cursor: pointer; }

    .toggle-idle-routes {
      display: inline-flex; align-items: center; gap: 6px; font-size: 0.8rem;
      font-weight: 600; color: #475569; cursor: pointer; user-select: none;
    }

    .lm-body { flex: 1; position: relative; min-height: 360px; }
    .live-map-canvas { width: 100%; height: 100%; }

    .lm-legend {
      position: absolute; bottom: 14px; left: 14px; z-index: 600;
      background: rgba(255, 255, 255, 0.96); border: 1px solid #e2e8f0;
      border-radius: 12px; padding: 9px 14px; display: flex; flex-wrap: wrap; gap: 14px;
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.15); font-size: 0.77rem; color: #334155;
    }
    .leg-item { display: flex; align-items: center; gap: 7px; }
    .leg-swatch { width: 14px; height: 14px; border-radius: 4px; display: inline-block; }
    .leg-green { background: #16a34a; border: 2px solid #14532d; }
    .leg-red { background: #dc2626; border: 2px solid #7f1d1d; }
    .leg-blue { background: rgba(56, 189, 248, 0.25); border: 2px dashed #0284c7; }

    .no-live-overlay {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
      z-index: 650; background: rgba(255,255,255,0.96); padding: 24px 28px;
      border-radius: 16px; text-align: center; max-width: 380px;
      box-shadow: 0 14px 36px rgba(15, 23, 42, 0.2); border: 1px solid #e2e8f0;
    }
    .no-live-overlay mat-icon { font-size: 40px; width: 40px; height: 40px; color: #94a3b8; }
    .no-live-overlay strong { display: block; margin-top: 8px; color: #0f172a; }
    .no-live-overlay p { margin: 6px 0 0; font-size: 0.82rem; color: #64748b; }

    @media (max-width: 768px) {
      .live-map-modal { width: 100vw; height: 100vh; height: 100dvh; border-radius: 0; }
      .lm-head { padding: 10px 12px; gap: 6px; }
      .lm-ico { width: 32px; height: 32px; border-radius: 9px; }
      .lm-title h3 { font-size: 0.9rem; }
      .lm-title small { display: none; }
      .btn-lm-action { padding: 5px 9px; font-size: 0.74rem; }
      .lm-filter-bar { padding: 7px 10px; gap: 6px; flex-wrap: nowrap; overflow-x: auto; -webkit-overflow-scrolling: touch; }
      .emp-chips-row { flex-wrap: nowrap; }
      .emp-filter-chip { white-space: nowrap; padding: 5px 10px; font-size: 0.73rem; }
      .toggle-idle-routes { white-space: nowrap; font-size: 0.73rem; }
      .lm-legend { left: 8px; right: 8px; bottom: 8px; padding: 5px 10px; gap: 8px; font-size: 0.67rem; }
      /* Keep 85%+ of map visible on mobile: list collapses to a sleek bottom pill! */
      .lm-list-card {
        display: none; top: auto; left: 8px; right: 8px; bottom: 44px;
        width: auto; max-height: 52vh; border-radius: 16px;
      }
      .lm-list-card.mob-open { display: block; }
      .lm-detail-card {
        top: auto; left: 8px; right: 8px; bottom: 44px;
        width: auto; max-height: 48vh; border-radius: 16px;
      }
      .mob-list-fab {
        display: inline-flex; align-items: center; gap: 6px;
        position: absolute; right: 12px; bottom: 52px; z-index: 950;
        border: none; background: #0f172a; color: #fff;
        padding: 9px 15px; border-radius: 999px; font-size: 0.8rem; font-weight: 800;
        box-shadow: 0 8px 22px rgba(15,23,42,0.35); cursor: pointer;
      }
      .mob-list-fab mat-icon { font-size: 18px; width: 18px; height: 18px; }
      .mob-close-sheet { display: inline-flex; align-items: center; justify-content: center; }
      .desk-hint { display: none; }
    }
  `]
})
export class LiveRouteMapModalComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('liveMapContainer', { static: true }) mapContainer!: ElementRef<HTMLDivElement>;

  @Input() sessions: any[] = [];
  @Input() allRoutes: AssignedWorkAreaRoute[] = [];
  @Input() initialEmployeeId: string = 'ALL';

  @Output() close = new EventEmitter<void>();
  @Output() refreshRequested = new EventEmitter<void>();

  selectedEmployeeId = signal<string>('ALL');
  showUnstartedRoutes = signal<boolean>(false);
  showMovementTrail = signal<boolean>(true);
  isReplaying = signal<boolean>(false);
  replayStatusText = signal<string>('');
  Math = Math;

  private map!: L.Map;
  private layerGroup!: L.LayerGroup;
  private autoRefreshTimer: any;
  private replayTimer: any;
  private replayMarker: L.Marker | null = null;
  private hasFittedOnce = false;

  visibleSessions = computed(() => {
    const sel = this.selectedEmployeeId();
    if (sel === 'ALL') return this.filteredSessions();
    return (this.sessions || []).filter((s) => String(s.employee_id) === String(sel));
  });

  ngAfterViewInit(): void {
    this.selectedEmployeeId.set(this.initialEmployeeId || 'ALL');
    setTimeout(() => {
      this.initMap();
      this.renderMapLayers(true);
    }, 50);

    // Auto-refresh live positions every 30 seconds while map is open
    this.autoRefreshTimer = setInterval(() => {
      this.refreshRequested.emit();
    }, 30000);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['initialEmployeeId'] && this.initialEmployeeId) {
      this.selectedEmployeeId.set(this.initialEmployeeId);
    }
    if (changes['sessions']) {
      this.lastRefreshedAt.set(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }
    if (this.map && this.layerGroup) {
      this.renderMapLayers(!this.hasFittedOnce);
    }
  }

  ngOnDestroy(): void {
    this.stopReplay();
    if (this.autoRefreshTimer) {
      clearInterval(this.autoRefreshTimer);
      this.autoRefreshTimer = null;
    }
    if (this.map) {
      this.map.remove();
    }
  }

  private trackingService = inject(WorkAreaTrackingService);
  private snackBar = inject(MatSnackBar);

  zoneFilter = signal<'ALL' | 'INSIDE' | 'OUTSIDE' | 'OFFLINE'>('ALL');
  mobileListOpen = signal(false);
  profileEmployeeId = signal<string | null>(null);
  assigningPath = signal(false);

  openEmpProfile(empId: string | null | undefined): void {
    if (!empId) return;
    this.profileEmployeeId.set(empId);
  }

  assignCurrentPath(sel: any): void {
    if (!sel?.id || this.assigningPath()) return;
    const pts = Array.isArray(sel.live_trail) ? sel.live_trail.length : 0;
    const ok = confirm(
      `Assign ${sel.employee_name}'s current walked path (${pts} GPS pts) as their official route for today?\n\nThey will immediately turn INSIDE ROUTE with all inside properties.`
    );
    if (!ok) return;
    this.assigningPath.set(true);
    this.trackingService.assignCurrentPathAsRoute(sel.id, { radiusM: 120 }).subscribe({
      next: (r) => {
        this.assigningPath.set(false);
        this.snackBar.open(r?.message || 'Current path assigned! Employee is now INSIDE.', 'OK', { duration: 5000 });
        this.refreshRequested.emit();
      },
      error: (e) => {
        this.assigningPath.set(false);
        this.snackBar.open(e?.error?.message || 'Failed to assign current path.', 'OK', { duration: 4000 });
      }
    });
  }
  empSearch = '';
  listPage = signal(1);
  readonly listPageSize = 25;
  refreshing = signal(false);
  lastRefreshedAt = signal('');

  isOfflineSession(s: any): boolean {
    if (s?.is_offline === true || s?.signal_status === 'offline') return true;
    const refMs = s?.last_ping_at ? new Date(s.last_ping_at).getTime() : 0;
    return refMs > 0 && (Date.now() - refMs) >= 300000;
  }

  getZoneState(s: any): 'outside' | 'checking' | 'inside' {
    const z = String(s?.current_zone_status || '').toLowerCase();
    const g = String(s?.gps_state || '').toLowerCase();
    if (z === 'outside' || g === 'outside') return 'outside';
    if (z === 'checking' || g === 'checking_location') return 'checking';
    return 'inside';
  }

  onManualRefresh(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    this.refreshing.set(true);
    this.refreshRequested.emit();
    setTimeout(() => {
      this.refreshing.set(false);
      this.lastRefreshedAt.set(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      if (this.map && this.layerGroup) {
        this.renderMapLayers(false);
      }
    }, 600);
  }

  insideCount(): number {
    return this.sessions.filter((s: any) => !this.isOfflineSession(s) && this.getZoneState(s) === 'inside').length;
  }

  outsideCount(): number {
    return this.sessions.filter((s: any) => !this.isOfflineSession(s) && this.getZoneState(s) !== 'inside').length;
  }

  offlineCount(): number {
    return this.sessions.filter((s: any) => this.isOfflineSession(s)).length;
  }

  filteredSessions(): any[] {
    const zf = this.zoneFilter();
    const q = (this.empSearch || '').trim().toLowerCase();
    return this.sessions.filter((s: any) => {
      if (zf === 'OFFLINE' && !this.isOfflineSession(s)) return false;
      if (zf === 'INSIDE' && (this.isOfflineSession(s) || this.getZoneState(s) !== 'inside')) return false;
      if (zf === 'OUTSIDE' && (this.isOfflineSession(s) || this.getZoneState(s) === 'inside')) return false;
      if (q) {
        const hay = `${s.employee_name || ''} ${s.employee_code || ''} ${s.supervisor_name || ''} ${s.last_address || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  listTotalPages(): number {
    return Math.max(1, Math.ceil(this.filteredSessions().length / this.listPageSize));
  }

  pagedFilteredSessions(): any[] {
    const page = Math.min(this.listPage(), this.listTotalPages());
    const start = (page - 1) * this.listPageSize;
    return this.filteredSessions().slice(start, start + this.listPageSize);
  }

  setZoneFilter(filter: 'ALL' | 'INSIDE' | 'OUTSIDE' | 'OFFLINE'): void {
    this.zoneFilter.set(filter);
    this.listPage.set(1);
    this.selectedEmployeeId.set('ALL');
    this.renderMapLayers(true);
  }

  selectedSession = computed(() => {
    const id = this.selectedEmployeeId();
    if (!id || id === 'ALL') return null;
    return this.sessions.find((s: any) => s.employee_id === id) || null;
  });

  formatOutsideDuration(s: any): string {
    let mins = Number(s?.active_exit_duration || 0);
    if (!mins && s?.active_exit_time) {
      const diffMs = Date.now() - new Date(s.active_exit_time).getTime();
      if (diffMs > 0) mins = Math.floor(diffMs / 60000);
    }
    if (mins < 1) return 'Just now (< 1 min)';
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return hrs > 0 ? `${hrs}h ${rem}m` : `${rem} min`;
  }

  selectEmployee(empId: string): void {
    this.stopReplay();
    this.selectedEmployeeId.set(empId);
    this.renderMapLayers(true);
  }

  toggleUnstartedRoutes(val: boolean): void {
    this.showUnstartedRoutes.set(Boolean(val));
    this.renderMapLayers(true);
  }

  toggleMovementTrail(val: boolean): void {
    this.showMovementTrail.set(Boolean(val));
    this.renderMapLayers(false);
  }

  formatWalked(meters: number | null | undefined): string {
    const m = Math.max(0, Number(meters || 0));
    if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
    return `${Math.round(m)} m`;
  }

  getCompactTrailHistory(trail: any[]): any[] {
    if (!Array.isArray(trail) || trail.length === 0) return [];
    const rev = trail.slice().reverse();
    const out: any[] = [];
    for (const pt of rev) {
      if (out.length === 0) {
        out.push(pt);
        continue;
      }
      const prev = out[out.length - 1];
      const latDiff = Math.abs(Number(pt.latitude) - Number(prev.latitude));
      const lngDiff = Math.abs(Number(pt.longitude) - Number(prev.longitude));
      const statusChanged = Boolean(pt.is_outside) !== Boolean(prev.is_outside);
      if (statusChanged || latDiff > 0.00004 || lngDiff > 0.00004 || out.length < 3) {
        out.push(pt);
      }
      if (out.length >= 30) break;
    }
    return out;
  }

  focusPoint(pt: any): void {
    if (!this.map || !Number.isFinite(Number(pt?.latitude)) || !Number.isFinite(Number(pt?.longitude))) return;
    this.map.setView([Number(pt.latitude), Number(pt.longitude)], Math.max(this.map.getZoom(), 18), { animate: true });
    L.popup()
      .setLatLng([Number(pt.latitude), Number(pt.longitude)])
      .setContent(`<div style="font-family:Inter,sans-serif;font-size:12px;">
        <b>${pt.is_outside ? '🚨 OUTSIDE' : '✅ INSIDE'}</b> • ${Math.round(Number(pt.distance_from_area_m || 0))}m<br/>
        <b>Time:</b> ${new Date(pt.recorded_at).toLocaleTimeString('en-IN')}<br/>
        ${this.escapeHtml(pt.address || `${pt.latitude}, ${pt.longitude}`)}
      </div>`)
      .openOn(this.map);
  }

  fitEmployeePath(sel: any): void {
    if (!this.map || !Array.isArray(sel?.live_trail) || sel.live_trail.length === 0) return;
    const b = L.latLngBounds([]);
    for (const pt of sel.live_trail) {
      if (Number.isFinite(Number(pt.latitude)) && Number.isFinite(Number(pt.longitude))) {
        b.extend([Number(pt.latitude), Number(pt.longitude)]);
      }
    }
    if (Number.isFinite(Number(sel.last_lat)) && Number.isFinite(Number(sel.last_lng))) {
      b.extend([Number(sel.last_lat), Number(sel.last_lng)]);
    }
    if (b.isValid()) this.map.fitBounds(b, { padding: [70, 70], maxZoom: 18 });
  }

  stopReplay(): void {
    if (this.replayTimer) {
      clearInterval(this.replayTimer);
      this.replayTimer = null;
    }
    if (this.replayMarker && this.map) {
      this.map.removeLayer(this.replayMarker);
      this.replayMarker = null;
    }
    this.isReplaying.set(false);
    this.replayStatusText.set('');
  }

  toggleReplay(sel: any): void {
    if (this.isReplaying()) {
      this.stopReplay();
      return;
    }
    const pts: any[] = Array.isArray(sel?.live_trail) ? sel.live_trail.filter((p: any) => Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude))) : [];
    if (pts.length === 0 || !this.map) return;

    this.fitEmployeePath(sel);
    this.isReplaying.set(true);
    let idx = 0;
    const moveIcon = L.divIcon({
      className: 'replay-pin',
      html: `<div style="background:#0ea5e9;color:#fff;width:28px;height:28px;border-radius:50%;border:3px solid #fff;display:flex;align-items:center;justify-content:center;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,0.4);">🛵</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    this.replayMarker = L.marker([Number(pts[0].latitude), Number(pts[0].longitude)], { icon: moveIcon, zIndexOffset: 2000 }).addTo(this.map);

    const step = () => {
      if (idx >= pts.length) {
        this.replayStatusText.set('✅ Replay finished — at live position!');
        clearInterval(this.replayTimer);
        this.replayTimer = null;
        setTimeout(() => this.stopReplay(), 2000);
        return;
      }
      const p = pts[idx];
      this.replayMarker?.setLatLng([Number(p.latitude), Number(p.longitude)]);
      const tm = p.recorded_at ? new Date(p.recorded_at).toLocaleTimeString('en-IN') : '';
      this.replayStatusText.set(`${idx + 1}/${pts.length} • ${tm} • ${p.is_outside ? '🚨 Outside' : '✅ Inside'} (${Math.round(Number(p.distance_from_area_m || 0))}m)`);
      idx++;
    };
    step();
    const delayMs = pts.length > 100 ? 120 : 280;
    this.replayTimer = setInterval(step, delayMs);
  }

  private initMap(): void {
    this.map = L.map(this.mapContainer.nativeElement, {
      center: [18.5204, 73.8567],
      zoom: 13,
      zoomControl: true
    });

    L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
      maxZoom: 20,
      attribution: '&copy; Google Maps'
    }).addTo(this.map);

    this.layerGroup = L.layerGroup().addTo(this.map);
    setTimeout(() => this.map.invalidateSize(), 150);
  }

  private readonly SUPERVISOR_PALETTE = [
    { main: '#16a34a', fill: '#22c55e', bg: '#f0fdf4' }, // Green
    { main: '#9333ea', fill: '#a855f7', bg: '#faf5ff' }, // Purple
    { main: '#d97706', fill: '#f59e0b', bg: '#fffbeb' }, // Amber/Orange
    { main: '#0284c7', fill: '#0ea5e9', bg: '#f0f9ff' }, // Sky Blue
    { main: '#db2777', fill: '#ec4899', bg: '#fdf2f8' }, // Pink
    { main: '#0d9488', fill: '#14b8a6', bg: '#f0fdfa' }  // Teal
  ];

  getSupervisorColor(supervisorId: string | null | undefined): { main: string; fill: string; bg: string } {
    if (!supervisorId) return this.SUPERVISOR_PALETTE[0];
    let hash = 0;
    for (let i = 0; i < supervisorId.length; i++) {
      hash = ((hash << 5) - hash + supervisorId.charCodeAt(i)) | 0;
    }
    return this.SUPERVISOR_PALETTE[Math.abs(hash) % this.SUPERVISOR_PALETTE.length];
  }

  private createEmployeeBadgeIcon(
    name: string,
    zoneState: 'outside' | 'checking' | 'inside',
    distanceM: number,
    deviceChanged: boolean,
    insideColor = '#16a34a',
    isSingleSelected = false
  ): L.DivIcon {
    const isOutside = zoneState === 'outside';
    const isChecking = zoneState === 'checking';
    const bg = isOutside ? '#dc2626' : (isChecking ? '#d97706' : insideColor);
    const parts = (name || 'E').trim().split(/\s+/);
    const initials = (parts.length > 1 ? (parts[0][0] + parts[parts.length - 1][0]) : (parts[0] || 'E').slice(0, 2)).toUpperCase();
    const statusText = isOutside
      ? `OUT ${Math.round(distanceM || 0)}m`
      : (isChecking ? `CHK ${Math.round(distanceM || 0)}m` : 'IN');

    // Clean Google-Maps-style Teardrop Location Pin SVG!
    const pinSvg = `
      <svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.45));display:block;">
        <path d="M18 1C8.6 1 1 8.5 1 17.8C1 29.8 18 42.5 18 42.5C18 42.5 35 29.8 35 17.8C35 8.5 27.4 1 18 1Z" fill="${bg}" stroke="#ffffff" stroke-width="2.5"/>
        <circle cx="18" cy="17.5" r="11" fill="rgba(255,255,255,0.2)"/>
        <text x="18" y="21.5" text-anchor="middle" fill="#ffffff" font-family="Inter,Arial,sans-serif" font-size="11" font-weight="800">${this.escapeHtml(initials)}</text>
      </svg>
    `;

    // Show compact name label ONLY when zoomed to 1 employee — keeps multi-employee clusters super clean!
    const labelHtml = isSingleSelected
      ? `<div style="position:absolute;bottom:46px;left:50%;transform:translateX(-50%);background:${bg};color:#fff;border:1.5px solid #fff;border-radius:8px;padding:2px 8px;white-space:nowrap;font-family:Inter,sans-serif;font-size:11px;font-weight:700;box-shadow:0 3px 10px rgba(0,0,0,0.3);">
           ${deviceChanged ? '📱⚠️ ' : ''}${this.escapeHtml(name)} • ${statusText}
         </div>`
      : (deviceChanged ? `<div style="position:absolute;top:-5px;right:-5px;font-size:12px;">⚠️</div>` : '');

    return L.divIcon({
      className: 'emp-location-pin-marker',
      html: `<div style="position:relative;width:36px;height:44px;cursor:pointer;">${labelHtml}${pinSvg}</div>`,
      iconSize: [36, 44],
      iconAnchor: [18, 42],
      popupAnchor: [0, -40]
    });
  }

  private createRouteLabelIcon(routeName: string, empName: string, color: string, bg: string): L.DivIcon {
    return L.divIcon({
      className: 'route-zone-tag',
      html: `
        <div style="
          transform:translate(-50%,-50%);
          background:${bg};color:${color};border:1.5px solid ${color};
          border-radius:8px;padding:2px 8px;white-space:nowrap;
          font-family:Inter,sans-serif;font-size:11px;font-weight:700;
          box-shadow:0 2px 8px rgba(15,23,42,0.16);
        ">
          📍 ${this.escapeHtml(routeName)} <span style="opacity:0.8;font-weight:600;">(${this.escapeHtml(empName)})</span>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
  }

  private escapeHtml(str: string): string {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  renderMapLayers(fitBounds = false): void {
    if (!this.map || !this.layerGroup) return;
    this.layerGroup.clearLayers();

    const bounds = L.latLngBounds([]);
    const activeEmpIds = new Set<string>();
    const pinQueue: any[] = [];
    const sessionsToDraw = this.visibleSessions();

    for (const s of sessionsToDraw) {
      activeEmpIds.add(String(s.employee_id));
      const zoneState = this.getZoneState(s);
      const isOutside = zoneState === 'outside';
      const isChecking = zoneState === 'checking';

      // Supervisor-specific color for Inside Assigned Route, SLATE GRAY for Offline (5m+), AMBER for Checking, RED for Outside!
      const isOffline = this.isOfflineSession(s);
      const supColor = this.getSupervisorColor(s.supervisor_id);
      const mainColor = isOffline ? '#64748b' : (isOutside ? '#dc2626' : (isChecking ? '#d97706' : supColor.main));
      const fillColor = isOffline ? '#94a3b8' : (isOutside ? '#ef4444' : (isChecking ? '#f59e0b' : supColor.fill));
      const labelBg = isOffline ? '#f1f5f9' : (isOutside ? '#fef2f2' : (isChecking ? '#fffbeb' : supColor.bg));

      // Determine all routes assigned to this employee (from session enrichment OR fallback to allRoutes)
      const empRoutes: any[] =
        Array.isArray(s.assigned_routes) && s.assigned_routes.length > 0
          ? s.assigned_routes
          : (this.allRoutes || []).filter((r) => String(r.employee_id) === String(s.employee_id));

      const routeCenters: L.LatLngExpression[] = [];
      let nearestCenter: [number, number] | null = null;
      let nearestDist = Infinity;

      const empLat = Number(s.last_lat);
      const empLng = Number(s.last_lng);
      const hasEmpPos = Number.isFinite(empLat) && Number.isFinite(empLng);

      // 1. Draw ALL Assigned Route Paths & Circles for this employee in GREEN (inside) or RED (outside)
      for (const rt of empRoutes) {
        const lat = Number(rt.latitude);
        const lng = Number(rt.longitude);
        const rad = Math.max(20, Number(rt.radius_m) || 250);
        const pathPts: [number, number][] = Array.isArray(rt.path_points)
          ? rt.path_points
              .map((p: any) => [Number(p.lat), Number(p.lng)] as [number, number])
              .filter((p: [number, number]) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
          : [];

        if (rt.route_type === 'path' && pathPts.length >= 2) {
          pathPts.forEach((pt) => bounds.extend(pt));
          const midPt = pathPts[Math.floor(pathPts.length / 2)];
          routeCenters.push(midPt);
          if (hasEmpPos) {
            const d = Math.hypot(empLat - midPt[0], empLng - midPt[1]);
            if (d < nearestDist) {
              nearestDist = d;
              nearestCenter = midPt;
            }
          }

          // Translucent corridor buffer along the finger-drawn route
          L.polyline(pathPts, {
            color: fillColor,
            weight: Math.min(42, Math.max(14, Math.round(rad / 10))),
            opacity: isOutside ? 0.2 : 0.26,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(this.layerGroup);

          // Bold Green/Red centerline
          const pathLine = L.polyline(pathPts, {
            color: mainColor,
            weight: 5,
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(this.layerGroup);

          pathLine.bindPopup(`
            <div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.45;">
              <strong style="color:${mainColor};font-size:13px;">✍️ ${this.escapeHtml(rt.route_name)}</strong><br/>
              <b>Employee:</b> ${this.escapeHtml(s.employee_name)} (${this.escapeHtml(s.employee_code || '')})<br/>
              <b>Status:</b> <span style="color:${mainColor};font-weight:700;">${isOutside ? '🚨 OUTSIDE DRAWN ROUTE' : '✅ ON DRAWN ROUTE'}</span><br/>
              <b>Corridor Tolerance:</b> ±${rad}m (${pathPts.length} points)
            </div>
          `);

          L.marker(midPt, {
            icon: this.createRouteLabelIcon(`✍️ ${rt.route_name}`, s.employee_name, mainColor, labelBg),
            interactive: false
          }).addTo(this.layerGroup);
          continue;
        }

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        routeCenters.push([lat, lng]);
        bounds.extend([lat, lng]);

        if (hasEmpPos) {
          const d = Math.hypot(empLat - lat, empLng - lng);
          if (d < nearestDist) {
            nearestDist = d;
            nearestCenter = [lat, lng];
          }
        }

        const circle = L.circle([lat, lng], {
          radius: rad,
          color: mainColor,
          fillColor: fillColor,
          fillOpacity: isOutside ? 0.16 : 0.22,
          weight: 3
        }).addTo(this.layerGroup);

        circle.bindPopup(`
          <div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.45;">
            <strong style="color:${mainColor};font-size:13px;">${this.escapeHtml(rt.route_name)}</strong><br/>
            <b>Employee:</b> ${this.escapeHtml(s.employee_name)} (${this.escapeHtml(s.employee_code || '')})<br/>
            <b>Status:</b> <span style="color:${mainColor};font-weight:700;">${isOutside ? '🚨 OUTSIDE ROUTE' : (isChecking ? '⚠️ OUTSIDE (VERIFYING)' : '✅ INSIDE ROUTE')}</span><br/>
            <b>Allowed Radius:</b> ${rad}m<br/>
            <b>Rule:</b> ${rt.coverage_mode === 'inside_route' ? '<span style="color:#059669;font-weight:700;">◉ Inside Route (Circle + sub-routes)</span>' : (rt.is_included_sub_route ? '<span style="color:#0284c7;font-weight:700;">↳ Sub-route inside circle</span>' : '<span style="color:#334155;font-weight:700;">● On Route (Exact only)</span>')}
          </div>
        `);

        // Permanent Route + Employee Name Label at route center
        L.marker([lat, lng], {
          icon: this.createRouteLabelIcon(rt.route_name, s.employee_name, mainColor, labelBg),
          interactive: false
        }).addTo(this.layerGroup);

        // Draw any Waypoints / Stops on this route
        const wps = Array.isArray(rt.waypoints) ? rt.waypoints : [];
        const wpPoints: L.LatLngExpression[] = [[lat, lng]];
        for (const wp of wps) {
          const wLat = Number(wp.latitude);
          const wLng = Number(wp.longitude);
          if (!Number.isFinite(wLat) || !Number.isFinite(wLng)) continue;
          wpPoints.push([wLat, wLng]);
          bounds.extend([wLat, wLng]);

          L.circle([wLat, wLng], {
            radius: Math.max(20, Number(wp.radius_m) || 200),
            color: mainColor,
            fillColor: fillColor,
            fillOpacity: 0.14,
            dashArray: '4 4',
            weight: 2
          })
            .addTo(this.layerGroup)
            .bindTooltip(`Stop: ${wp.name} (${s.employee_name})`, { direction: 'top' });
        }
        if (wpPoints.length > 1) {
          L.polyline(wpPoints, {
            color: mainColor,
            weight: 3,
            opacity: 0.8,
            dashArray: '6 6'
          }).addTo(this.layerGroup);
        }
      }

      // 2. Connect multiple assigned routes of this employee with a bold route corridor line (GREEN or RED)
      if (routeCenters.length > 1) {
        L.polyline(routeCenters, {
          color: mainColor,
          weight: 4.5,
          opacity: 0.85
        }).addTo(this.layerGroup);
      }

      // 3. Draw Delivery-Boy Style Glowing Live GPS Movement Trail (Green = Inside, Red = Outside!)
      const isSingleView = this.selectedEmployeeId() !== 'ALL';
      const trail: any[] = Array.isArray(s.live_trail) ? s.live_trail : [];
      if (this.showMovementTrail() && trail.length > 0 && isSingleView) {
        // Start pin where the employee began today's tracking
        const startPt = trail[0];
        if (Number.isFinite(Number(startPt.latitude)) && Number.isFinite(Number(startPt.longitude))) {
          bounds.extend([Number(startPt.latitude), Number(startPt.longitude)]);
          const startTime = startPt.recorded_at ? new Date(startPt.recorded_at).toLocaleTimeString('en-IN') : '';
          L.marker([Number(startPt.latitude), Number(startPt.longitude)], {
            icon: L.divIcon({
              className: 'trail-start-pin',
              html: `<div style="background:#059669;color:#fff;font-size:10px;font-weight:800;padding:2px 6px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);white-space:nowrap;">▶ START ${startTime}</div>`,
              iconSize: [88, 22],
              iconAnchor: [44, 11]
            }),
            zIndexOffset: 400
          })
            .addTo(this.layerGroup)
            .bindPopup(`<div style="font-family:Inter,sans-serif;font-size:12px;">
              <b>▶ Tracking Started (${this.escapeHtml(s.employee_name || '')})</b><br/>
              <b>Time:</b> ${startTime}<br/>
              <b>Location:</b> ${this.escapeHtml(startPt.address || `${startPt.latitude}, ${startPt.longitude}`)}
            </div>`);
        }

        if (trail.length > 1) {
          for (let i = 1; i < trail.length; i++) {
            const prev = trail[i - 1];
            const curr = trail[i];
            const pLat = Number(prev.latitude), pLng = Number(prev.longitude);
            const cLat = Number(curr.latitude), cLng = Number(curr.longitude);
            if (!Number.isFinite(pLat) || !Number.isFinite(cLat)) continue;
            const segOut = Boolean(curr.is_outside || prev.is_outside);

            // White outer casing stroke so path stands out vividly on satellite map
            L.polyline([[pLat, pLng], [cLat, cLng]], {
              color: '#ffffff',
              weight: segOut ? 8 : 7,
              opacity: 0.82
            }).addTo(this.layerGroup);

            // Inner status-colored movement path
            L.polyline([[pLat, pLng], [cLat, cLng]], {
              color: segOut ? '#dc2626' : '#16a34a',
              weight: segOut ? 4.5 : 4,
              opacity: 0.98,
              dashArray: segOut ? '10 6' : undefined
            }).addTo(this.layerGroup);

            bounds.extend([cLat, cLng]);
          }
        }

        // Clickable timestamped breadcrumb dots along the movement trail (skip tight <4m jitter)
        let lastDotLat = -999, lastDotLng = -999;
        for (let i = 1; i < trail.length - 1; i++) {
          const pt = trail[i];
          const lat = Number(pt.latitude), lng = Number(pt.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          const prevPt = trail[i - 1];
          const statusChanged = Boolean(pt.is_outside) !== Boolean(prevPt.is_outside);
          const movedEnough = Math.abs(lat - lastDotLat) > 0.00004 || Math.abs(lng - lastDotLng) > 0.00004;
          if (!statusChanged && !movedEnough) continue;
          lastDotLat = lat;
          lastDotLng = lng;
          const tm = pt.recorded_at ? new Date(pt.recorded_at).toLocaleTimeString('en-IN') : '';
          L.circleMarker([lat, lng], {
            radius: statusChanged ? 6 : 4.5,
            color: '#ffffff',
            weight: 1.5,
            fillColor: pt.is_outside ? '#dc2626' : '#16a34a',
            fillOpacity: 1
          })
            .addTo(this.layerGroup)
            .bindPopup(`<div style="font-family:Inter,sans-serif;font-size:12px;">
              <b>${pt.is_outside ? '🚨 OUTSIDE PATH' : '✅ INSIDE PATH'}</b><br/>
              <b>Employee:</b> ${this.escapeHtml(s.employee_name || '')}<br/>
              <b>Time:</b> ${tm}<br/>
              <b>Distance:</b> ${Math.round(Number(pt.distance_from_area_m || 0))} m<br/>
              <b>Location:</b> ${this.escapeHtml(pt.address || `${lat}, ${lng}`)}<br/>
              <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" style="color:#2563eb;font-weight:700;">Open Google Maps ↗</a>
            </div>`);
        }
      }

      // 4. If OUTSIDE or CHECKING, draw a clear dashed deviation line from nearest assigned route to current position
      if ((isOutside || isChecking) && hasEmpPos && nearestCenter) {
        L.polyline([nearestCenter, [empLat, empLng]], {
          color: isOutside ? '#dc2626' : '#d97706',
          weight: 3.5,
          dashArray: '8 6',
          opacity: 0.95
        }).addTo(this.layerGroup);
      }

      // 5. Collect Employee Live Pins and smart-spread overlapping pins in a neat ring (zero overlap!)
      if (hasEmpPos) {
        bounds.extend([empLat, empLng]);
        pinQueue.push({ s, empRoutes, empLat, empLng, zoneState, isOutside, isChecking, mainColor, supColor });
      }
    }

    // Group nearby pins (< ~35m apart) so multiple workers at the exact same site fan out cleanly!
    const isSingleViewAll = this.selectedEmployeeId() !== 'ALL';
    const clusters: any[][] = [];
    for (const item of pinQueue) {
      let placed = false;
      for (const cl of clusters) {
        const ref = cl[0];
        if (Math.abs(item.empLat - ref.empLat) < 0.00032 && Math.abs(item.empLng - ref.empLng) < 0.00032) {
          cl.push(item);
          placed = true;
          break;
        }
      }
      if (!placed) clusters.push([item]);
    }

    for (const cl of clusters) {
      const n = cl.length;
      if (n > 1) {
        L.circleMarker([cl[0].empLat, cl[0].empLng], {
          radius: 5, color: '#ffffff', weight: 2, fillColor: '#0f172a', fillOpacity: 0.9
        }).addTo(this.layerGroup).bindTooltip(`${n} employees at this location`, { direction: 'bottom' });
      }
      const zoom = this.map?.getZoom() || 15;
      const spreadDeg = Math.max(0.00022, 0.00065 * Math.pow(2, 16 - zoom));
      const ringDist = n <= 6 ? spreadDeg : spreadDeg * 1.4;

      cl.forEach((item, idx) => {
        const { s, empRoutes, empLat, empLng, zoneState, isOutside, isChecking, mainColor, supColor } = item;
        let plotLat = empLat;
        let plotLng = empLng;
        if (n > 1) {
          const angle = (2 * Math.PI * idx) / n - Math.PI / 2;
          plotLat = empLat + Math.sin(angle) * ringDist;
          plotLng = empLng + Math.cos(angle) * (ringDist * 1.15);
          L.polyline([[empLat, empLng], [plotLat, plotLng]], {
            color: '#ffffff', weight: 2.5, opacity: 0.85, dashArray: '3 3'
          }).addTo(this.layerGroup);
          L.polyline([[empLat, empLng], [plotLat, plotLng]], {
            color: mainColor, weight: 1.5, opacity: 0.95, dashArray: '3 3'
          }).addTo(this.layerGroup);
        }

        const pingTime = s.last_ping_at ? new Date(s.last_ping_at).toLocaleTimeString('en-IN') : 'Just now';
        const reasonLine = isOutside
          ? `<br/><b>Reason:</b> ${s.active_exit_reason ? this.escapeHtml(s.active_exit_reason) : '<span style="color:#dc2626;">Reason Pending</span>'}`
          : (isChecking ? `<br/><b>Status Note:</b> <span style="color:#b45309;">Verifying exit from route...</span>` : '');
        const devWarn = s.device_changed
          ? `<br/><span style="color:#b45309;font-weight:700;">⚠️ Different Device Detected!</span>`
          : '';
        const popupEmoji = isOutside ? '🚨' : (isChecking ? '⚠️' : '✅');
        const popupStatusLabel = isOutside
          ? 'OUTSIDE ASSIGNED ROUTE'
          : (isChecking ? 'OUTSIDE (VERIFYING)' : 'INSIDE ASSIGNED ROUTE');

        const tooltipPhoto = s.check_in_photo || s.registered_face_photo || '';
        const tooltipAvatarHtml = tooltipPhoto
          ? `<img src="${tooltipPhoto}" alt="" style="width:42px;height:42px;border-radius:50%;object-fit:cover;object-position:center top;border:2px solid ${mainColor};flex-shrink:0;" />`
          : '';
        const tooltipHtml = `<div style="display:flex;align-items:center;gap:8px;font-family:Inter,sans-serif;padding:2px 1px;">
          ${tooltipAvatarHtml}
          <div style="line-height:1.25;">
            <div style="font-weight:800;font-size:12.5px;color:#0f172a;">${popupEmoji} ${this.escapeHtml(s.employee_name)}</div>
            <div style="font-size:11px;font-weight:700;color:${mainColor};">${popupStatusLabel} • ${Math.round(Number(s.last_distance_m || 0))}m</div>
          </div>
        </div>`;

        const marker = L.marker([plotLat, plotLng], {
          icon: this.createEmployeeBadgeIcon(
            s.employee_name || 'Employee',
            zoneState,
            Number(s.last_distance_m || 0),
            Boolean(s.device_changed),
            supColor.main,
            isSingleViewAll
          ),
          zIndexOffset: isOutside ? 1000 + idx : (isChecking ? 900 + idx : 500 + idx)
        })
          .addTo(this.layerGroup)
          .bindTooltip(tooltipHtml, {
            direction: 'top', offset: [0, -42], opacity: 0.98
          })
          .bindPopup(`
            <div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.5;min-width:210px;">
              <div style="font-weight:800;font-size:13.5px;color:${mainColor};margin-bottom:4px;">
                ${popupEmoji} ${this.escapeHtml(s.employee_name)} (${this.escapeHtml(s.employee_code || '')})
              </div>
              <b>Status:</b> <span style="color:${mainColor};font-weight:700;">${popupStatusLabel}</span><br/>
              <b>Supervisor:</b> ${this.escapeHtml(s.supervisor_name || 'Admin')}<br/>
              <b>Assigned Routes:</b> ${empRoutes.map((r: any) => this.escapeHtml(r.route_name)).join(', ') || 'Assigned Area'}<br/>
              <b>Distance:</b> ${Math.round(Number(s.last_distance_m || 0))} m<br/>
              <b>Location:</b> ${this.escapeHtml(s.last_address || `${empLat}, ${empLng}`)}<br/>
              <b>Device:</b> ${this.escapeHtml(s.device_name || 'Unknown')}${devWarn}${reasonLine}<br/>
              <b>Last Ping:</b> ${pingTime}
            </div>
          `);
        marker.on('click', () => this.selectEmployee(s.employee_id));
      });
    }

    // Optional: Show assigned routes of employees who haven't started tracking yet
    if (this.showUnstartedRoutes()) {
      const sel = this.selectedEmployeeId();
      const unstartedByEmp = new Map<string, AssignedWorkAreaRoute[]>();
      for (const rt of this.allRoutes || []) {
        if (activeEmpIds.has(String(rt.employee_id))) continue;
        if (sel !== 'ALL' && String(rt.employee_id) !== String(sel)) continue;
        const key = String(rt.employee_id);
        if (!unstartedByEmp.has(key)) unstartedByEmp.set(key, []);
        unstartedByEmp.get(key)!.push(rt);
      }

      for (const [, empRts] of unstartedByEmp) {
        const pts: L.LatLngExpression[] = [];
        for (const rt of empRts) {
          const lat = Number(rt.latitude);
          const lng = Number(rt.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          pts.push([lat, lng]);
          bounds.extend([lat, lng]);

          L.circle([lat, lng], {
            radius: Math.max(20, Number(rt.radius_m) || 250),
            color: '#0284c7',
            fillColor: '#38bdf8',
            fillOpacity: 0.14,
            dashArray: '6 5',
            weight: 2
          }).addTo(this.layerGroup);

          L.marker([lat, lng], {
            icon: this.createRouteLabelIcon(rt.route_name, `${rt.employee_name || 'Emp'} • Idle`, '#0369a1', '#f0f9ff'),
            interactive: false
          }).addTo(this.layerGroup);
        }
        if (pts.length > 1) {
          L.polyline(pts, {
            color: '#0284c7',
            weight: 2.5,
            dashArray: '6 6',
            opacity: 0.75
          }).addTo(this.layerGroup);
        }
      }
    }

    if (fitBounds && bounds.isValid()) {
      this.map.fitBounds(bounds, { padding: [60, 60], maxZoom: 16 });
      this.hasFittedOnce = true;
    }
  }

  fitAllBounds(): void {
    this.renderMapLayers(true);
  }
}
