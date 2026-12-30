import type { SupervisorTeam } from '../../services/work-area-tracking.service';
import { Component, OnInit, DestroyRef, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import * as XLSX from 'xlsx';

import {
  WorkAreaTrackingService,
  AssignedWorkAreaRoute
} from '../../services/work-area-tracking.service';
import { EmployeeService } from '../../../employees/services/employee.service';
import { RealTimeService } from '../../../../core/services/real-time';
import { TrackerRoutesPageComponent } from '../../../tracker-portal/pages/tracker-routes-page.component';
import { LiveRouteMapModalComponent } from './live-route-map-modal.component';

@Component({
  selector: 'app-admin-work-area-tracking',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DatePipe,
    MatIconModule,
    MatButtonModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    TrackerRoutesPageComponent,
    LiveRouteMapModalComponent
  ],
  template: `
    <div class="adm-wat-page">
      <!-- Top Header -->
      <div class="adm-header">
        <div class="adm-header-left">
          <div class="adm-icon-box">
            <mat-icon>share_location</mat-icon>
          </div>
          <div>
            <h1>Work Area Tracking &amp; Route Monitor</h1>
            <p>Assign multiple routes per employee • Monitor live GPS boundaries • Out-of-Area Reasons &amp; Device Change Alerts</p>
          </div>
        </div>
        <div class="adm-header-right">
          <button type="button" class="btn-see-live-top" (click)="openLiveMap('ALL')">
            <mat-icon>map</mat-icon> See Live
          </button>
          <button type="button" class="btn-refresh-top" (click)="refreshAll()">
            <mat-icon>refresh</mat-icon> Refresh Live Data
          </button>
        </div>
      </div>

      <!-- Summary KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card kpi-blue">
          <div class="kpi-icon"><mat-icon>radar</mat-icon></div>
          <div>
            <span class="kpi-val">{{ liveSummary().activeTrackingCount }}</span>
            <span class="kpi-lbl">Active Tracking Now</span>
          </div>
        </div>
        <div class="kpi-card kpi-green">
          <div class="kpi-icon"><mat-icon>verified_user</mat-icon></div>
          <div>
            <span class="kpi-val">{{ liveSummary().insideCount }}</span>
            <span class="kpi-lbl">Inside Work Area</span>
          </div>
        </div>
        <div class="kpi-card kpi-red">
          <div class="kpi-icon"><mat-icon>wrong_location</mat-icon></div>
          <div>
            <span class="kpi-val">{{ liveSummary().outsideCount }}</span>
            <span class="kpi-lbl">Outside Area (Alert)</span>
          </div>
        </div>
        <div class="kpi-card kpi-amber">
          <div class="kpi-icon"><mat-icon>phonelink_erase</mat-icon></div>
          <div>
            <span class="kpi-val">{{ liveSummary().deviceAlertCount }}</span>
            <span class="kpi-lbl">Device Change Alerts</span>
          </div>
        </div>
      </div>

      <!-- Navigation Tabs -->
      <div class="wat-tabs">
        <button type="button" class="wat-tab" [class.active]="activeTab() === 'live'" (click)="switchTab('live')">
          <mat-icon>sensors</mat-icon>
          <span>1. Live Monitor ({{ liveSessions().length }})</span>
        </button>
        <button type="button" class="wat-tab" [class.active]="activeTab() === 'routes'" (click)="switchTab('routes')">
          <mat-icon>alt_route</mat-icon>
          <span>2. Assign Routes ({{ routes().length }})</span>
        </button>
        <button type="button" class="wat-tab" [class.active]="activeTab() === 'report'" (click)="switchTab('report')">
          <mat-icon>assessment</mat-icon>
          <span>3. Out-of-Area &amp; Reason Report</span>
        </button>
        <button type="button" class="wat-tab" [class.active]="activeTab() === 'devices'" (click)="switchTab('devices')">
          <mat-icon>smartphone</mat-icon>
          <span>4. Device Change Alerts</span>
          @if (liveSummary().deviceAlertCount > 0) {
            <span class="tab-badge-warn">{{ liveSummary().deviceAlertCount }}</span>
          }
        </button>
      </div>

      <!-- =================================================================== -->
      <!-- TAB 1: LIVE TRACKING MONITOR                                        -->
      <!-- =================================================================== -->
      @if (activeTab() === 'live') {
        <div class="panel-card">
          <div class="panel-head">
            <h3>Employees Currently Tracking (Started from ESS)</h3>
            <div class="panel-head-right">
              <button type="button" class="btn-see-live" (click)="openLiveMap('ALL')">
                <mat-icon>map</mat-icon> See Live on Map
              </button>
              <span class="hint-chip">Auto-updates on live alerts</span>
            </div>
          </div>

          @if (liveSessions().length === 0) {
            <div class="empty-state">
              <mat-icon>location_off</mat-icon>
              <h4>No employees are actively tracking right now</h4>
              <p>Tracking begins automatically once an employee opens <b>ESS → Work Area Tracking</b> and clicks <b>Start Work Area Tracking</b>.</p>
            </div>
          } @else {
            <div class="table-wrap">
              <table class="data-tbl">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Active Route</th>
                    <th>Zone Status</th>
                    <th>Distance</th>
                    <th>Live Location</th>
                    <th>Device</th>
                    <th>Active Exit / Reason</th>
                    <th>Last Ping</th>
                    <th style="text-align: right;">Live Map</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of liveSessions(); track s.id) {
                    <tr [class.row-alert]="s.current_zone_status === 'outside' || s.device_changed">
                      <td>
                        <strong>{{ s.employee_name }}</strong>
                        <small class="d-block text-muted">{{ s.employee_code }} • {{ s.branch_name || 'Main' }}</small>
                      </td>
                      <td>
                        <span class="route-pill">
                          {{ s.route_mode === 'all' ? 'All Assigned Routes' : (s.route_name || 'Assigned Route') }}
                        </span>
                      </td>
                      <td>
                        <span class="zone-chip" [class.chip-out]="s.current_zone_status === 'outside'" [class.chip-in]="s.current_zone_status !== 'outside'">
                          {{ s.current_zone_status === 'outside' ? '🚨 OUTSIDE' : '✅ INSIDE' }}
                        </span>
                      </td>
                      <td><strong>{{ s.last_distance_m ?? 0 }} m</strong></td>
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
                        <div class="d-flex flex-column gap-1">
                          <span class="dev-txt">{{ s.device_name || 'Unknown' }}</span>
                          @if (s.device_changed) {
                            <span class="warn-badge">⚠️ Device Changed!</span>
                          }
                        </div>
                      </td>
                      <td>
                        @if (s.current_zone_status === 'outside') {
                          @if (s.active_exit_reason) {
                            <span class="reason-pill">{{ s.active_exit_reason }}</span>
                          } @else {
                            <span class="pending-pill">Reason Pending</span>
                          }
                        } @else {
                          <span class="text-muted">—</span>
                        }
                      </td>
                      <td>{{ s.last_ping_at | date:'hh:mm:ss a' }}</td>
                      <td style="text-align: right; white-space: nowrap;">
                        <button
                          type="button"
                          class="btn-row-see-live"
                          [class.btn-row-red]="s.current_zone_status === 'outside'"
                          (click)="openLiveMap(s.employee_id)">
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
      }

      <!-- =================================================================== -->
      <!-- TAB 2: ASSIGN MULTIPLE ROUTES / WORK AREAS PER EMPLOYEE             -->
      <!-- =================================================================== -->
      @if (activeTab() === 'routes') {
        <app-tracker-routes-page (routesLoaded)="routes.set($event)" />
      }

      <!-- =================================================================== -->
      <!-- TAB 3: OUT-OF-AREA & REASON REPORT                                  -->
      <!-- =================================================================== -->
      @if (activeTab() === 'report') {
        <div class="panel-card">
          <div class="report-filters">
            <div class="flt-item">
              <label>From Date</label>
              <input type="date" class="form-ctrl" [(ngModel)]="reportFilters.startDate" />
            </div>
            <div class="flt-item">
              <label>To Date</label>
              <input type="date" class="form-ctrl" [(ngModel)]="reportFilters.endDate" />
            </div>
            <div class="flt-item">
              <label>Employee</label>
              <select class="form-ctrl" [(ngModel)]="reportFilters.employeeId">
                <option value="">All Employees</option>
                @for (emp of employees(); track emp.id) {
                  <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.first_name }} {{ emp.last_name }}</option>
                }
              </select>
            </div>
            <div class="flt-item">
              <label>Status</label>
              <select class="form-ctrl" [(ngModel)]="reportFilters.status">
                <option value="all">All Incidents</option>
                <option value="outside">Currently Outside</option>
                <option value="reason_submitted">Reason Submitted</option>
                <option value="reason_pending">No Reason / Pending</option>
                <option value="approved">Admin Approved</option>
                <option value="flagged">Admin Flagged</option>
              </select>
            </div>
            <div class="flt-actions">
              <button type="button" class="btn-pri" (click)="loadReport()">
                <mat-icon>search</mat-icon> Filter
              </button>
              <button type="button" class="btn-excel" (click)="exportReportToExcel()" [disabled]="reportRecords().length === 0">
                <mat-icon>download</mat-icon> Export Excel
              </button>
            </div>
          </div>

          <!-- Report Summary Strip -->
          <div class="report-summary-strip">
            <span>Total Exits: <b>{{ reportSummary().totalExits }}</b></span>
            <span>Currently Outside: <b class="text-danger">{{ reportSummary().currentlyOutside }}</b></span>
            <span>Reason Given: <b class="text-success">{{ reportSummary().withReason }}</b></span>
            <span>No Reason: <b class="text-amber">{{ reportSummary().withoutReason }}</b></span>
            <span>Total Duration Outside: <b>{{ reportSummary().totalOutsideMinutes }} mins</b></span>
          </div>

          @if (reportRecords().length === 0) {
            <div class="empty-state">
              <mat-icon>fact_check</mat-icon>
              <h4>No out-of-area incidents found for the selected filters</h4>
            </div>
          } @else {
            <div class="table-wrap">
              <table class="data-tbl">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Route</th>
                    <th>Date &amp; Time</th>
                    <th>Duration Outside</th>
                    <th>Where They Went (GPS)</th>
                    <th>Employee Reason</th>
                    <th>Admin Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of reportRecords(); track r.id) {
                    <tr>
                      <td>
                        <strong>{{ r.employee_name }}</strong>
                        <small class="d-block text-muted">{{ r.employee_code }} • {{ r.department_name || 'General' }}</small>
                        @if (r.device_changed) {
                          <span class="warn-badge">⚠️ New Device</span>
                        }
                      </td>
                      <td>{{ r.route_name || 'Work Area' }}</td>
                      <td>
                        <div><strong>{{ r.exit_date }}</strong></div>
                        <small class="text-muted">
                          Out: {{ r.exit_time | date:'hh:mm a' }}
                          @if (r.return_time) {
                            → In: {{ r.return_time | date:'hh:mm a' }}
                          } @else {
                            → <b class="text-danger">Still Outside</b>
                          }
                        </small>
                      </td>
                      <td>
                        <strong>{{ r.computed_duration_minutes }} min</strong>
                        <small class="d-block text-muted">Max: {{ r.max_distance_m || 0 }}m away</small>
                      </td>
                      <td>
                        @if (r.last_outside_lat || r.exit_lat) {
                          <a
                            [href]="'https://www.google.com/maps?q=' + (r.last_outside_lat || r.exit_lat) + ',' + (r.last_outside_lng || r.exit_lng)"
                            target="_blank"
                            class="map-link">
                            📍 {{ r.last_outside_address || r.exit_address || 'View on Map' }} ↗
                          </a>
                        }
                        <div class="mt-1">
                          <button type="button" class="btn-trail" (click)="openTrailModal(r)">
                            🗺️ View GPS Trail ({{ r.trail_points_count || 0 }})
                          </button>
                        </div>
                      </td>
                      <td>
                        @if (r.reason_category) {
                          <span class="reason-pill">{{ r.reason_category }}</span>
                          @if (r.reason_remarks) {
                            <small class="d-block text-muted mt-1">{{ r.reason_remarks }}</small>
                          }
                        } @else {
                          <span class="pending-pill">No Reason Provided</span>
                        }
                      </td>
                      <td>
                        <span class="rev-badge" [ngClass]="'rev-' + (r.admin_status || 'pending')">
                          {{ (r.admin_status || 'pending') | uppercase }}
                        </span>
                      </td>
                      <td style="white-space: nowrap;">
                        <button type="button" class="btn-approve" (click)="reviewIncident(r, 'approved')" title="Approve">✓</button>
                        <button type="button" class="btn-flag" (click)="reviewIncident(r, 'flagged')" title="Flag">⚑</button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }

      <!-- =================================================================== -->
      <!-- TAB 4: DEVICE CHANGE ALERTS                                         -->
      <!-- =================================================================== -->
      @if (activeTab() === 'devices') {
        <div class="panel-card">
          <div class="panel-head">
            <h3>Mobile / Device Change Security Alerts ({{ deviceAlerts().length }})</h3>
            <span class="hint-chip">Triggers instantly if an employee starts tracking on a different phone</span>
          </div>

          @if (deviceAlerts().length === 0) {
            <div class="empty-state">
              <mat-icon>verified_user</mat-icon>
              <h4>No Device Change Alerts</h4>
              <p>All employees are tracking from their registered primary devices.</p>
            </div>
          } @else {
            <div class="table-wrap">
              <table class="data-tbl">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Previous Registered Device</th>
                    <th>New Device Used</th>
                    <th>Time &amp; Location</th>
                    <th>Status</th>
                    <th>Admin Action</th>
                  </tr>
                </thead>
                <tbody>
                  @for (al of deviceAlerts(); track al.id) {
                    <tr [class.row-alert]="al.status === 'unreviewed'">
                      <td>
                        <strong>{{ al.employee_name }}</strong>
                        <small class="d-block text-muted">{{ al.employee_code }} • {{ al.branch_name || 'Main' }}</small>
                      </td>
                      <td>{{ al.previous_device_name || al.previous_device_id }}</td>
                      <td>
                        <strong class="text-danger">{{ al.new_device_name || al.new_device_id }}</strong>
                      </td>
                      <td>
                        <div>{{ al.created_at | date:'dd MMM yyyy, hh:mm a' }}</div>
                        @if (al.latitude && al.longitude) {
                          <a [href]="'https://www.google.com/maps?q=' + al.latitude + ',' + al.longitude" target="_blank" class="map-link">
                            📍 {{ al.address || (al.latitude + ', ' + al.longitude) }} ↗
                          </a>
                        }
                      </td>
                      <td>
                        <span class="rev-badge" [ngClass]="al.status === 'approved_new_device' ? 'rev-approved' : (al.status === 'flagged' ? 'rev-flagged' : 'rev-pending')">
                          {{ al.status === 'approved_new_device' ? 'APPROVED NEW PHONE' : (al.status | uppercase) }}
                        </span>
                      </td>
                      <td style="white-space: nowrap;">
                        @if (al.status === 'unreviewed') {
                          <button type="button" class="btn-approve-txt" (click)="resolveAlert(al, 'approved_new_device')">
                            Approve New Phone
                          </button>
                          <button type="button" class="btn-flag-txt" (click)="resolveAlert(al, 'flagged')">
                            Flag
                          </button>
                        } @else {
                          <span class="text-muted">Reviewed</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }

      <!-- GPS TRAIL MODAL -->
      @if (trailModalData()) {
        <div class="modal-backdrop" (click)="trailModalData.set(null)">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <div>
                <h3>GPS Movement Trail</h3>
                <small>{{ trailModalData()!.exitRecord.employee_name }} ({{ trailModalData()!.exitRecord.employee_code }})</small>
              </div>
              <button type="button" class="close-x" (click)="trailModalData.set(null)">
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <div class="modal-body trail-list">
              @for (pt of trailModalData()!.trail; track pt.id) {
                <div class="trail-item">
                  <div class="trail-dot" [class.dot-red]="pt.is_outside" [class.dot-green]="!pt.is_outside"></div>
                  <div class="trail-info">
                    <strong>{{ pt.recorded_at | date:'hh:mm:ss a' }} — {{ pt.distance_from_area_m }}m from route</strong>
                    <span>{{ pt.address || (pt.latitude + ', ' + pt.longitude) }}</span>
                  </div>
                  <a [href]="'https://www.google.com/maps?q=' + pt.latitude + ',' + pt.longitude" target="_blank" class="map-link">
                    Map ↗
                  </a>
                </div>
              } @empty {
                <p class="text-muted">No individual GPS trail points recorded for this exit.</p>
              }
            </div>
          </div>
        </div>
      }
      <!-- LIVE EMPLOYEE & ROUTES MAP MODAL -->
      @if (showLiveMap()) {
        <app-live-route-map-modal
          [sessions]="liveSessions()"
          [supervisors]="supervisors()"
          [allRoutes]="routes()"
          [initialEmployeeId]="liveMapEmployeeId()"
          (refreshRequested)="refreshLiveMapData()"
          (close)="showLiveMap.set(false)">
        </app-live-route-map-modal>
      }

    </div>
  `,
  styles: [`
    .adm-wat-page { padding: 20px 24px; max-width: 1380px; margin: 0 auto; font-family: 'Inter', sans-serif; display: flex; flex-direction: column; gap: 18px; }
    .adm-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; background: #fff; padding: 18px 22px; border-radius: 16px; border: 1px solid #e2e8f0; }
    .adm-header-left { display: flex; align-items: center; gap: 14px; }
    .adm-header-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .adm-icon-box { width: 50px; height: 50px; border-radius: 14px; background: linear-gradient(135deg, #4f46e5, #0ea5e9); color: #fff; display: flex; align-items: center; justify-content: center; }
    .adm-header h1 { margin: 0; font-size: 1.32rem; font-weight: 700; color: #0f172a; }
    .adm-header p { margin: 3px 0 0; font-size: 0.84rem; color: #64748b; }
    .btn-see-live-top { border: none; background: linear-gradient(135deg, #16a34a, #059669); color: #fff; padding: 9px 16px; border-radius: 10px; font-weight: 700; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; box-shadow: 0 4px 12px rgba(22, 163, 74, 0.25); }
    .btn-see-live-top:hover { filter: brightness(1.06); }
    .btn-refresh-top { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 14px; border-radius: 10px; font-weight: 600; font-size: 0.84rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }

    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
    .kpi-card { background: #fff; border-radius: 14px; border: 1px solid #e2e8f0; padding: 16px 18px; display: flex; align-items: center; gap: 14px; }
    .kpi-icon { width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; }
    .kpi-val { display: block; font-size: 1.45rem; font-weight: 800; color: #0f172a; line-height: 1.1; }
    .kpi-lbl { font-size: 0.78rem; color: #64748b; font-weight: 600; }
    .kpi-blue .kpi-icon { background: #e0f2fe; color: #0284c7; }
    .kpi-green .kpi-icon { background: #dcfce7; color: #16a34a; }
    .kpi-red .kpi-icon { background: #fee2e2; color: #dc2626; }
    .kpi-amber .kpi-icon { background: #fef3c7; color: #d97706; }

    .wat-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
    .wat-tab { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; display: flex; align-items: center; justify-content: center; gap: 8px; font-weight: 600; font-size: 0.85rem; color: #334155; cursor: pointer; transition: all 0.2s; }
    .wat-tab.active { border-color: #4f46e5; background: #eef2ff; color: #312e81; box-shadow: 0 3px 12px rgba(79,70,229,0.12); }
    .tab-badge-warn { background: #dc2626; color: #fff; padding: 2px 7px; border-radius: 12px; font-size: 0.72rem; font-weight: 700; }

    .panel-card { background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 20px; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
    .panel-head-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .panel-head h3 { margin: 0; font-size: 1.02rem; font-weight: 700; color: #0f172a; }
    .btn-see-live { border: none; background: #16a34a; color: #fff; padding: 7px 14px; border-radius: 9px; font-weight: 700; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .btn-see-live mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .btn-row-see-live { border: 1px solid #16a34a; background: #f0fdf4; color: #15803d; padding: 5px 10px; border-radius: 8px; font-weight: 700; font-size: 0.76rem; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
    .btn-row-see-live mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .btn-row-see-live.btn-row-red { border-color: #dc2626; background: #fef2f2; color: #b91c1c; }
    .hint-chip { background: #f1f5f9; color: #475569; padding: 4px 10px; border-radius: 12px; font-size: 0.74rem; font-weight: 600; }

    .empty-state { text-align: center; padding: 40px 16px; color: #64748b; }
    .empty-state mat-icon { font-size: 46px; width: 46px; height: 46px; color: #cbd5e1; }
    .empty-state h4 { margin: 8px 0 4px; color: #334155; }

    .table-wrap { overflow-x: auto; }
    .data-tbl { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
    .data-tbl th { text-align: left; padding: 10px 12px; background: #f8fafc; color: #64748b; font-size: 0.74rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .data-tbl td { padding: 11px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .row-alert { background: #fff7ed; }

    .route-pill { background: #eef2ff; color: #4338ca; padding: 3px 9px; border-radius: 8px; font-weight: 600; font-size: 0.78rem; }
    .zone-chip { padding: 4px 10px; border-radius: 12px; font-size: 0.74rem; font-weight: 700; white-space: nowrap; }
    .chip-in { background: #dcfce7; color: #15803d; }
    .chip-out { background: #fee2e2; color: #b91c1c; }
    .warn-badge { display: inline-block; background: #fef3c7; color: #b45309; border: 1px solid #f59e0b; padding: 2px 7px; border-radius: 8px; font-size: 0.72rem; font-weight: 700; }
    .reason-pill { display: inline-block; background: #e0f2fe; color: #0369a1; padding: 3px 9px; border-radius: 8px; font-size: 0.76rem; font-weight: 600; }
    .pending-pill { display: inline-block; background: #fee2e2; color: #dc2626; padding: 3px 9px; border-radius: 8px; font-size: 0.74rem; font-weight: 600; }
    .map-link { color: #2563eb; text-decoration: none; font-weight: 600; font-size: 0.8rem; }
    .dev-txt { font-size: 0.8rem; color: #334155; }

    .form-ctrl { padding: 8px 11px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.84rem; outline: none; background: #fff; width: 100%; box-sizing: border-box; }
    .form-ctrl:focus { border-color: #4f46e5; }
    .btn-pri { border: none; background: #4f46e5; color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 600; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-excel { border: none; background: #10b981; color: #fff; padding: 10px 16px; border-radius: 10px; font-weight: 600; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-excel:disabled { opacity: 0.5; cursor: not-allowed; }

    /* Tab 3: Report */
    .report-filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; margin-bottom: 14px; }
    .flt-item { display: flex; flex-direction: column; gap: 4px; min-width: 150px; flex: 1; }
    .flt-item label { font-size: 0.76rem; font-weight: 600; color: #475569; }
    .flt-actions { display: flex; gap: 8px; }
    .report-summary-strip { display: flex; flex-wrap: wrap; gap: 16px; padding: 10px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 14px; font-size: 0.84rem; color: #334155; }
    .text-danger { color: #dc2626 !important; }
    .text-success { color: #16a34a !important; }
    .text-amber { color: #d97706 !important; }
    .btn-trail { border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8; padding: 3px 9px; border-radius: 7px; font-size: 0.74rem; font-weight: 600; cursor: pointer; }
    .rev-badge { padding: 3px 8px; border-radius: 8px; font-size: 0.72rem; font-weight: 700; }
    .rev-pending { background: #fef3c7; color: #b45309; }
    .rev-approved { background: #dcfce7; color: #15803d; }
    .rev-flagged { background: #fee2e2; color: #b91c1c; }
    .btn-approve, .btn-flag { border: none; width: 28px; height: 28px; border-radius: 6px; font-weight: 700; cursor: pointer; margin-right: 4px; }
    .btn-approve { background: #dcfce7; color: #15803d; }
    .btn-flag { background: #fee2e2; color: #dc2626; }
    .btn-approve-txt { border: none; background: #10b981; color: #fff; padding: 5px 10px; border-radius: 7px; font-size: 0.76rem; font-weight: 600; cursor: pointer; margin-right: 6px; }
    .btn-flag-txt { border: 1px solid #ef4444; background: #fef2f2; color: #dc2626; padding: 5px 10px; border-radius: 7px; font-size: 0.76rem; font-weight: 600; cursor: pointer; }

    /* Modal */
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.65); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-card { background: #fff; width: 100%; max-width: 540px; max-height: 82vh; border-radius: 18px; overflow: hidden; display: flex; flex-direction: column; }
    .modal-head { padding: 16px 20px; border-bottom: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: center; }
    .modal-head h3 { margin: 0; font-size: 1.05rem; font-weight: 700; }
    .close-x { border: none; background: #f1f5f9; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .trail-list { padding: 16px 20px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
    .trail-item { display: flex; align-items: center; gap: 10px; padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; }
    .trail-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
    .dot-red { background: #dc2626; } .dot-green { background: #16a34a; }
    .trail-info { flex: 1; display: flex; flex-direction: column; font-size: 0.82rem; }
    .trail-info span { color: #64748b; font-size: 0.76rem; }

    @media (max-width: 1024px) {
      .kpi-grid, .wat-tabs { grid-template-columns: repeat(2, 1fr); }
    }
    @media (max-width: 600px) {
      .adm-wat-page { padding: 12px; }
      .kpi-grid, .wat-tabs { grid-template-columns: 1fr; }
    }
  `]
})
export class AdminWorkAreaTrackingComponent implements OnInit {
  private trackingService = inject(WorkAreaTrackingService);
  private employeeService = inject(EmployeeService);
  private realTime = inject(RealTimeService);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);

  activeTab = signal<'live' | 'routes' | 'report' | 'devices'>('live');
  employees = signal<any[]>([]);

  // Tab 1: Live Monitor
  liveSummary = signal({ activeTrackingCount: 0, insideCount: 0, outsideCount: 0, deviceAlertCount: 0 });
  liveSessions = signal<any[]>([]);
  supervisors = signal<SupervisorTeam[]>([]);

  // Interactive Map Modals (Live Monitor Map & Route Assignment Map Picker)
  showLiveMap = signal<boolean>(false);
  liveMapEmployeeId = signal<string>('ALL');
  routes = signal<AssignedWorkAreaRoute[]>([]);

  // Tab 3: Report
  reportFilters = {
    startDate: this.getTodayYMD(),
    endDate: this.getTodayYMD(),
    employeeId: '',
    status: 'all'
  };
  reportSummary = signal({ totalExits: 0, currentlyOutside: 0, withReason: 0, withoutReason: 0, totalOutsideMinutes: 0 });
  reportRecords = signal<any[]>([]);
  trailModalData = signal<{ exitRecord: any; trail: any[] } | null>(null);

  // Tab 4: Device Alerts
  deviceAlerts = signal<any[]>([]);

  ngOnInit(): void {
    this.loadEmployees();
    this.refreshAll();

    // Auto-refresh live monitor & alerts when Socket.IO emits a real-time alert
    this.realTime.onWorkAreaAlert()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.loadLiveMonitor();
        this.loadDeviceAlerts();
        if (this.activeTab() === 'report') {
          this.loadReport();
        }
      });
  }

  switchTab(tab: 'live' | 'routes' | 'report' | 'devices'): void {
    this.activeTab.set(tab);
    if (tab === 'live') this.loadLiveMonitor();
    else if (tab === 'report') this.loadReport();
    else if (tab === 'devices') this.loadDeviceAlerts();
  }

  refreshAll(): void {
    this.loadLiveMonitor();
    this.loadRoutes();
    this.loadReport();
    this.loadDeviceAlerts();
  }

  private getTodayYMD(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  loadEmployees(): void {
    this.employeeService.getAll({ status: 'active', limit: 1000 }).subscribe({
      next: (res) => {
        if (res?.success) {
          this.employees.set(res.data?.employees || []);
        }
      },
      error: () => {}
    });
  }

  loadLiveMonitor(): void {
    this.trackingService.getLiveMonitor().subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.liveSummary.set(res.data.summary);
          this.liveSessions.set(res.data.activeSessions || []);
          this.supervisors.set(res.data.supervisors || []);
        }
      },
      error: () => {}
    });
  }

  loadRoutes(): void {
    this.trackingService.listRoutes().subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.routes.set(res.data.routes || []);
        }
      },
      error: () => {}
    });
  }

  loadReport(): void {
    this.trackingService.getReport(this.reportFilters).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.reportSummary.set(res.data.summary);
          this.reportRecords.set(res.data.records || []);
        }
      },
      error: () => {}
    });
  }

  openTrailModal(record: any): void {
    this.trackingService.getExitTrail(record.id).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.trailModalData.set(res.data);
        }
      },
      error: () => {
        this.snackBar.open('Could not load GPS trail.', 'OK', { duration: 3000 });
      }
    });
  }

  reviewIncident(record: any, status: 'approved' | 'flagged'): void {
    this.trackingService.reviewExit(record.id, status).subscribe({
      next: (res) => {
        this.snackBar.open(res?.message || `Marked as ${status}`, 'OK', { duration: 3000 });
        this.loadReport();
      },
      error: () => {}
    });
  }

  loadDeviceAlerts(): void {
    this.trackingService.listDeviceAlerts().subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.deviceAlerts.set(res.data.alerts || []);
        }
      },
      error: () => {}
    });
  }

  resolveAlert(alert: any, action: 'approved_new_device' | 'flagged'): void {
    this.trackingService.resolveDeviceAlert(alert.id, action).subscribe({
      next: (res) => {
        this.snackBar.open(res?.message || 'Updated device alert', 'OK', { duration: 3500 });
        this.loadDeviceAlerts();
        this.loadLiveMonitor();
        this.loadRoutes();
      },
      error: () => {}
    });
  }

  exportReportToExcel(): void {
    const rows = this.reportRecords();
    if (!rows.length) return;

    const exportData = rows.map((r) => ({
      'Employee Code': r.employee_code,
      'Employee Name': r.employee_name,
      'Department': r.department_name || '',
      'Branch': r.branch_name || '',
      'Assigned Route': r.route_name || '',
      'Date': r.exit_date,
      'Exit Time': r.exit_time ? new Date(r.exit_time).toLocaleTimeString('en-IN') : '',
      'Return Time': r.return_time ? new Date(r.return_time).toLocaleTimeString('en-IN') : 'Still Outside',
      'Duration Outside (Mins)': r.computed_duration_minutes,
      'Max Distance (m)': r.max_distance_m || 0,
      'Outside Location': r.last_outside_address || r.exit_address || '',
      'Employee Reason': r.reason_category || 'No Reason Provided',
      'Remarks': r.reason_remarks || '',
      'Device Changed': r.device_changed ? 'YES' : 'NO',
      'Admin Status': (r.admin_status || 'pending').toUpperCase()
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Work Area Report');
    XLSX.writeFile(wb, `Work_Area_Movement_Report_${this.reportFilters.startDate}_to_${this.reportFilters.endDate}.xlsx`);
  }

  // ─── Interactive Map Modals ────────────────────────────────────────────────

  openLiveMap(employeeId: string = 'ALL'): void {
    this.liveMapEmployeeId.set(employeeId || 'ALL');
    this.loadLiveMonitor();
    this.loadRoutes();
    this.showLiveMap.set(true);
  }

  refreshLiveMapData(): void {
    this.loadLiveMonitor();
    this.loadRoutes();
  }
}
