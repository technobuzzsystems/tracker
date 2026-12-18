import { Component, OnInit, DestroyRef, inject, signal, computed } from '@angular/core';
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
  AssignedWorkAreaRoute,
  RouteWaypoint
} from '../../services/work-area-tracking.service';
import { EmployeeService } from '../../../employees/services/employee.service';
import { FaceRecognitionService } from '../../../../core/services/face-recognition.service';
import { RealTimeService } from '../../../../core/services/real-time';
import { RouteMapPickerModalComponent, MapPickedLocation } from './route-map-picker-modal.component';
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
    RouteMapPickerModalComponent,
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
        <div class="routes-split-grid">
          <!-- Left: Multi-Route Assign / Edit Form -->
          <div class="panel-card">
            <h3 class="form-title">
              <mat-icon>{{ editingRouteId ? 'edit_location_alt' : 'add_location_alt' }}</mat-icon>
              {{ editingRouteId ? 'Edit Assigned Route' : 'Assign Routes / Work Areas' }}
            </h3>
            <p class="form-sub">
              @if (editingRouteId) {
                Update this route's coordinates, radius, or waypoints.
              } @else {
                Select an employee and add <b>one or multiple routes</b> at once using <b>+ Add Another Route</b>.
              }
            </p>

            <div class="form-group">
              <label>Employee *</label>
              <select class="form-ctrl" [(ngModel)]="selectedEmployeeId" [disabled]="!!editingRouteId">
                <option value="">-- Select Employee --</option>
                @for (emp of employees(); track emp.id) {
                  <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.first_name }} {{ emp.last_name }}</option>
                }
              </select>
              @if (selectedEmployeeId && !editingRouteId) {
                <div class="existing-routes-hint">
                  <mat-icon>info</mat-icon>
                  @if (selectedEmployeeExistingRoutes().length > 0) {
                    <span>
                      Already assigned <b>{{ selectedEmployeeExistingRoutes().length }} route(s)</b>:
                      {{ selectedEmployeeExistingRouteNames() }}
                    </span>
                  } @else {
                    <span>No routes assigned yet — add 1 or multiple routes below.</span>
                  }
                </div>
              }
            </div>

            <!-- Multiple Route Draft Cards -->
            <div class="draft-routes-list">
              @for (draft of draftRoutes; track $index; let rIdx = $index) {
                <div class="draft-route-card">
                  <div class="draft-route-head">
                    <span class="draft-route-badge">
                      {{ editingRouteId ? 'Editing Route' : 'Route #' + (rIdx + 1) }}
                    </span>
                    <div class="draft-route-tools">
                      @if (!editingRouteId && uniqueRouteTemplates().length > 0) {
                        <select
                          class="copy-tpl-select"
                          [ngModel]="''"
                          (ngModelChange)="applyRouteTemplate(rIdx, $event)"
                          title="Copy coordinates from an existing route">
                          <option value="">📋 Copy saved route...</option>
                          @for (tpl of uniqueRouteTemplates(); track tpl.id) {
                            <option [value]="tpl.id">{{ tpl.route_name }} ({{ tpl.radius_m }}m)</option>
                          }
                        </select>
                      }
                      @if (!editingRouteId && draftRoutes.length > 1) {
                        <button type="button" class="btn-del-wp" (click)="removeDraftRoute(rIdx)" title="Remove this route">
                          <mat-icon>close</mat-icon>
                        </button>
                      }
                    </div>
                  </div>

                  <div class="form-group">
                    <label>Route / Work Area Name *</label>
                    <input type="text" class="form-ctrl" [(ngModel)]="draft.routeName" placeholder="e.g. Route {{ rIdx + 1 }} - Kothrud / Baner Client Area" />
                  </div>

                  <div class="form-group">
                    <label>Description / Notes (Optional)</label>
                    <input type="text" class="form-ctrl" [(ngModel)]="draft.description" placeholder="e.g. Morning delivery & site visit zone" />
                  </div>

                  <div class="form-row-3">
                    <div class="form-group">
                      <label>Center Latitude *</label>
                      <input type="number" step="0.000001" class="form-ctrl" [(ngModel)]="draft.latitude" placeholder="18.5204" />
                    </div>
                    <div class="form-group">
                      <label>Center Longitude *</label>
                      <input type="number" step="0.000001" class="form-ctrl" [(ngModel)]="draft.longitude" placeholder="73.8567" />
                    </div>
                    <div class="form-group">
                      <label>Radius (Meters) *</label>
                      <input type="number" min="20" class="form-ctrl" [(ngModel)]="draft.radiusM" placeholder="250" />
                    </div>
                  </div>

                  <div class="loc-btn-row">
                    <button type="button" class="btn-pick-map" (click)="openRouteMapPicker(rIdx)">
                      <mat-icon>map</mat-icon>
                      Pick on Map
                    </button>
                    <button type="button" class="btn-gps-fill" (click)="fillWithCurrentGps(rIdx)" [disabled]="fetchingGpsIndex() === rIdx">
                      <mat-icon>my_location</mat-icon>
                      {{ fetchingGpsIndex() === rIdx ? 'Fetching GPS...' : 'Use Current GPS' }}
                    </button>
                  </div>

                  <!-- Optional Additional Stops / Waypoints on this Route -->
                  <div class="waypoints-section">
                    <div class="wp-head">
                      <label class="m-0">Additional Stops / Waypoints ({{ draft.waypoints.length }})</label>
                      <button type="button" class="btn-add-wp" (click)="addWaypoint(rIdx)">+ Add Stop</button>
                    </div>
                    @for (wp of draft.waypoints; track $index; let wIdx = $index) {
                      <div class="wp-row">
                        <input type="text" class="form-ctrl" [(ngModel)]="wp.name" placeholder="Stop Name" />
                        <input type="number" step="0.000001" class="form-ctrl" [(ngModel)]="wp.latitude" placeholder="Lat" />
                        <input type="number" step="0.000001" class="form-ctrl" [(ngModel)]="wp.longitude" placeholder="Lng" />
                        <input type="number" min="20" class="form-ctrl" [(ngModel)]="wp.radius_m" placeholder="Radius (m)" />
                        <button type="button" class="btn-wp-map" (click)="openWaypointMapPicker(rIdx, wIdx)" title="Pick Stop on Map">
                          <mat-icon>map</mat-icon>
                        </button>
                        <button type="button" class="btn-del-wp" (click)="removeWaypoint(rIdx, wIdx)">
                          <mat-icon>close</mat-icon>
                        </button>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>

            @if (!editingRouteId) {
              <button type="button" class="btn-add-another-route" (click)="addDraftRoute()">
                <mat-icon>add_circle_outline</mat-icon>
                + Add Another Route for This Employee
              </button>
            }

            <div class="form-actions-bar">
              @if (editingRouteId || draftRoutes.length > 1) {
                <button type="button" class="btn-sec" (click)="resetRouteForm()">
                  {{ editingRouteId ? 'Cancel Edit' : 'Reset Form' }}
                </button>
              }
              <button type="button" class="btn-pri" [disabled]="isSavingRoute()" (click)="saveRoute()">
                <mat-icon>save</mat-icon>
                @if (isSavingRoute()) {
                  Saving...
                } @else if (editingRouteId) {
                  Update Route
                } @else if (draftRoutes.length > 1) {
                  Assign All {{ draftRoutes.length }} Routes to Employee
                } @else {
                  Assign Route to Employee
                }
              </button>
            </div>
          </div>

          <!-- Right: Assigned Routes Grouped By Employee -->
          <div class="panel-card">
            <div class="panel-head">
              <h3>Assigned Employee Routes ({{ filteredRoutes().length }})</h3>
              <select class="filter-ctrl" [ngModel]="routeEmployeeFilter()" (ngModelChange)="routeEmployeeFilter.set($event)">
                <option value="">All Employees</option>
                @for (emp of employees(); track emp.id) {
                  <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.first_name }} {{ emp.last_name }}</option>
                }
              </select>
            </div>

            @if (groupedEmployeeRoutes().length === 0) {
              <div class="empty-state">
                <mat-icon>add_location</mat-icon>
                <h4>No routes assigned yet</h4>
                <p>Use the form on the left to assign one or multiple Work Areas / Routes to an employee.</p>
              </div>
            } @else {
              <div class="emp-route-groups">
                @for (grp of groupedEmployeeRoutes(); track grp.employeeId) {
                  <div class="emp-route-group-card">
                    <div class="emp-group-header">
                      <div class="emp-group-meta">
                        <div class="emp-group-title-row">
                          <strong>{{ grp.employeeName }}</strong>
                          <span class="emp-code-chip">{{ grp.employeeCode }}</span>
                          <span class="route-count-pill">
                            {{ grp.routes.length }} {{ grp.routes.length === 1 ? 'Route' : 'Routes' }} Assigned
                          </span>
                        </div>
                        <div class="emp-device-line">
                          @if (grp.registeredDeviceName) {
                            <span>📱 {{ grp.registeredDeviceName }}</span>
                            <button type="button" class="btn-mini-reset" (click)="resetDevice(grp.employeeId, grp.employeeName)">
                              Reset Device
                            </button>
                          } @else {
                            <span class="text-muted">📱 Device not bound yet</span>
                          }
                        </div>
                      </div>
                      <button type="button" class="btn-quick-add-route" (click)="quickAddRouteForEmployee(grp.employeeId)">
                        <mat-icon>add</mat-icon> Add More Routes
                      </button>
                    </div>

                    <div class="emp-routes-sublist">
                      @for (rt of grp.routes; track rt.id; let idx = $index) {
                        <div class="emp-route-row">
                          <div class="emp-route-num">{{ idx + 1 }}</div>
                          <div class="emp-route-main">
                            <div class="emp-route-name-line">
                              <strong>{{ rt.route_name }}</strong>
                              <span class="radius-tag">{{ rt.radius_m }}m radius</span>
                              @if (rt.waypoints?.length) {
                                <span class="wp-badge">+{{ rt.waypoints.length }} stop(s)</span>
                              }
                            </div>
                            @if (rt.description) {
                              <small class="d-block text-muted">{{ rt.description }}</small>
                            }
                            <a [href]="'https://www.google.com/maps?q=' + rt.latitude + ',' + rt.longitude" target="_blank" class="map-link">
                              📍 {{ rt.latitude }}, {{ rt.longitude }} ↗
                            </a>
                          </div>
                          <div class="emp-route-actions">
                            <button type="button" class="btn-icon-edit" (click)="editRoute(rt)" title="Edit Route">
                              <mat-icon>edit</mat-icon>
                            </button>
                            <button type="button" class="btn-icon-del" (click)="deleteRoute(rt)" title="Delete Route">
                              <mat-icon>delete</mat-icon>
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </div>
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
          [allRoutes]="routes()"
          [initialEmployeeId]="liveMapEmployeeId()"
          (refreshRequested)="refreshLiveMapData()"
          (close)="showLiveMap.set(false)">
        </app-live-route-map-modal>
      }

      <!-- ROUTE / STOP MAP PICKER MODAL -->
      @if (mapPickerContext()) {
        <app-route-map-picker-modal
          [title]="mapPickerContext()!.title"
          [initialLat]="mapPickerContext()!.initialLat"
          [initialLng]="mapPickerContext()!.initialLng"
          [initialRadius]="mapPickerContext()!.initialRadius"
          [existingRoutes]="selectedEmployeeExistingRoutes()"
          (picked)="onMapLocationPicked($event)"
          (close)="mapPickerContext.set(null)">
        </app-route-map-picker-modal>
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

    /* Tab 2: Routes Split */
    .routes-split-grid { display: grid; grid-template-columns: 465px 1fr; gap: 18px; align-items: start; }
    .form-title { margin: 0 0 4px; font-size: 1.05rem; font-weight: 700; display: flex; align-items: center; gap: 6px; color: #0f172a; }
    .form-title mat-icon { color: #4f46e5; }
    .form-sub { margin: 0 0 14px; font-size: 0.8rem; color: #64748b; }
    .form-group { display: flex; flex-direction: column; gap: 5px; margin-bottom: 11px; }
    .form-group label { font-size: 0.77rem; font-weight: 600; color: #334155; }
    .form-ctrl, .filter-ctrl { padding: 8px 11px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.84rem; outline: none; background: #fff; width: 100%; box-sizing: border-box; }
    .filter-ctrl { width: auto; min-width: 210px; }
    .form-ctrl:focus { border-color: #4f46e5; }
    .form-row-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
    .loc-btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
    .btn-pick-map { width: 100%; border: 1.5px solid #0ea5e9; background: #f0f9ff; color: #0369a1; padding: 8px 10px; border-radius: 9px; font-weight: 700; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; }
    .btn-pick-map:hover { background: #e0f2fe; }
    .btn-gps-fill { width: 100%; border: 1px dashed #4f46e5; background: #eef2ff; color: #4338ca; padding: 8px 10px; border-radius: 9px; font-weight: 600; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; }

    .existing-routes-hint { margin-top: 6px; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; padding: 7px 10px; border-radius: 9px; font-size: 0.76rem; display: flex; align-items: flex-start; gap: 6px; line-height: 1.35; }
    .existing-routes-hint mat-icon { font-size: 16px; width: 16px; height: 16px; margin-top: 1px; flex-shrink: 0; }

    .draft-routes-list { display: flex; flex-direction: column; gap: 12px; margin-bottom: 12px; }
    .draft-route-card { background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 13px; padding: 13px; }
    .draft-route-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; }
    .draft-route-badge { background: #4f46e5; color: #fff; padding: 3px 10px; border-radius: 8px; font-size: 0.75rem; font-weight: 700; }
    .draft-route-tools { display: flex; align-items: center; gap: 6px; }
    .copy-tpl-select { padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 7px; font-size: 0.74rem; background: #fff; color: #334155; max-width: 175px; cursor: pointer; }

    .btn-add-another-route { width: 100%; border: 1.5px dashed #10b981; background: #ecfdf5; color: #047857; padding: 10px 14px; border-radius: 11px; font-weight: 700; font-size: 0.84rem; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; margin-bottom: 14px; transition: all 0.15s; }
    .btn-add-another-route:hover { background: #d1fae5; }

    .waypoints-section { background: #fff; border: 1px solid #e2e8f0; border-radius: 9px; padding: 9px; margin-bottom: 0; }
    .wp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 0.76rem; font-weight: 600; color: #334155; }
    .btn-add-wp { border: 1px solid #4f46e5; background: #fff; color: #4f46e5; padding: 3px 9px; border-radius: 7px; font-size: 0.72rem; font-weight: 700; cursor: pointer; }
    .wp-row { display: grid; grid-template-columns: 1.15fr 0.95fr 0.95fr 0.75fr 28px 28px; gap: 5px; margin-bottom: 6px; align-items: center; }
    .btn-wp-map { border: none; background: #e0f2fe; color: #0284c7; width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    .btn-wp-map mat-icon, .btn-del-wp mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .btn-del-wp { border: none; background: #fee2e2; color: #dc2626; width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    .wp-badge { display: inline-block; background: #e0e7ff; color: #3730a3; padding: 2px 7px; border-radius: 8px; font-size: 0.72rem; font-weight: 600; }

    /* Grouped Employee Route Cards */
    .emp-route-groups { display: flex; flex-direction: column; gap: 14px; }
    .emp-route-group-card { border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; background: #fff; }
    .emp-group-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding: 13px 16px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; }
    .emp-group-meta { display: flex; flex-direction: column; gap: 4px; }
    .emp-group-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 0.94rem; color: #0f172a; }
    .emp-code-chip { background: #e2e8f0; color: #334155; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 700; }
    .route-count-pill { background: #eef2ff; color: #4338ca; border: 1px solid #c7d2fe; padding: 2px 9px; border-radius: 12px; font-size: 0.74rem; font-weight: 700; }
    .emp-device-line { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 0.76rem; color: #475569; }
    .btn-quick-add-route { border: 1px solid #4f46e5; background: #fff; color: #4f46e5; padding: 6px 11px; border-radius: 9px; font-size: 0.78rem; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
    .btn-quick-add-route:hover { background: #eef2ff; }
    .btn-quick-add-route mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .emp-routes-sublist { display: flex; flex-direction: column; }
    .emp-route-row { display: flex; align-items: center; gap: 12px; padding: 11px 16px; border-bottom: 1px solid #f1f5f9; }
    .emp-route-row:last-child { border-bottom: none; }
    .emp-route-num { width: 26px; height: 26px; border-radius: 50%; background: #eef2ff; color: #4f46e5; font-weight: 800; font-size: 0.76rem; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .emp-route-main { flex: 1; min-width: 0; }
    .emp-route-name-line { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; font-size: 0.88rem; color: #0f172a; margin-bottom: 2px; }
    .radius-tag { background: #f1f5f9; color: #475569; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 600; }
    .emp-route-actions { display: flex; align-items: center; flex-shrink: 0; }

    .form-actions-bar { display: flex; gap: 8px; justify-content: flex-end; }
    .btn-pri { border: none; background: #4f46e5; color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 600; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-sec { border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 10px 14px; border-radius: 10px; font-weight: 600; cursor: pointer; }
    .btn-excel { border: none; background: #10b981; color: #fff; padding: 10px 16px; border-radius: 10px; font-weight: 600; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-excel:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-icon-edit, .btn-icon-del { border: none; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; margin-left: 4px; }
    .btn-icon-edit { background: #eef2ff; color: #4f46e5; }
    .btn-icon-del { background: #fee2e2; color: #dc2626; }
    .btn-mini-reset { border: 1px solid #cbd5e1; background: #fff; color: #475569; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 600; cursor: pointer; }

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
      .routes-split-grid { grid-template-columns: 1fr; }
    }
    @media (max-width: 600px) {
      .adm-wat-page { padding: 12px; }
      .kpi-grid, .wat-tabs { grid-template-columns: 1fr; }
      .form-row-3 { grid-template-columns: 1fr; }
      .wp-row { grid-template-columns: 1fr 1fr; }
    }
  `]
})
export class AdminWorkAreaTrackingComponent implements OnInit {
  private trackingService = inject(WorkAreaTrackingService);
  private employeeService = inject(EmployeeService);
  private faceService = inject(FaceRecognitionService);
  private realTime = inject(RealTimeService);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);

  activeTab = signal<'live' | 'routes' | 'report' | 'devices'>('live');
  employees = signal<any[]>([]);

  // Tab 1: Live Monitor
  liveSummary = signal({ activeTrackingCount: 0, insideCount: 0, outsideCount: 0, deviceAlertCount: 0 });
  liveSessions = signal<any[]>([]);

  // Interactive Map Modals (Live Monitor Map & Route Assignment Map Picker)
  showLiveMap = signal<boolean>(false);
  liveMapEmployeeId = signal<string>('ALL');
  mapPickerContext = signal<{
    mode: 'route' | 'waypoint';
    routeIndex: number;
    waypointIndex?: number;
    title: string;
    initialLat: number | null;
    initialLng: number | null;
    initialRadius: number;
  } | null>(null);

  // Tab 2: Routes (Multi-Route Builder per Employee)
  routes = signal<AssignedWorkAreaRoute[]>([]);
  routeEmployeeFilter = signal<string>('');
  fetchingGpsIndex = signal<number | null>(null);
  isSavingRoute = signal<boolean>(false);

  editingRouteId: string | null = null;
  private _selectedEmployeeId = signal<string>('');
  get selectedEmployeeId(): string {
    return this._selectedEmployeeId();
  }
  set selectedEmployeeId(val: string) {
    this._selectedEmployeeId.set(val || '');
  }

  draftRoutes: Array<{
    routeName: string;
    description: string;
    latitude: number | null;
    longitude: number | null;
    radiusM: number;
    waypoints: RouteWaypoint[];
  }> = [this.createEmptyDraftRoute()];

  filteredRoutes = computed(() => {
    const empId = this.routeEmployeeFilter();
    if (!empId) return this.routes();
    return this.routes().filter((r) => String(r.employee_id) === String(empId));
  });

  selectedEmployeeExistingRoutes = computed(() => {
    const empId = this._selectedEmployeeId();
    if (!empId) return [];
    return this.routes().filter((r) => String(r.employee_id) === String(empId));
  });

  selectedEmployeeExistingRouteNames = computed(() => {
    return this.selectedEmployeeExistingRoutes().map((r) => r.route_name).join(', ');
  });

  uniqueRouteTemplates = computed(() => {
    const seen = new Set<string>();
    const list: AssignedWorkAreaRoute[] = [];
    for (const r of this.routes()) {
      const key = `${(r.route_name || '').trim().toLowerCase()}|${r.latitude}|${r.longitude}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(r);
      }
    }
    return list;
  });

  groupedEmployeeRoutes = computed(() => {
    const map = new Map<string, {
      employeeId: string;
      employeeName: string;
      employeeCode: string;
      registeredDeviceName?: string;
      routes: AssignedWorkAreaRoute[];
    }>();

    for (const rt of this.filteredRoutes()) {
      const key = String(rt.employee_id);
      if (!map.has(key)) {
        map.set(key, {
          employeeId: rt.employee_id,
          employeeName: rt.employee_name || 'Employee',
          employeeCode: rt.employee_code || '',
          registeredDeviceName: rt.registered_device_name,
          routes: []
        });
      }
      map.get(key)!.routes.push(rt);
    }

    return Array.from(map.values());
  });

  private createEmptyDraftRoute() {
    return {
      routeName: '',
      description: '',
      latitude: null as number | null,
      longitude: null as number | null,
      radiusM: 250,
      waypoints: [] as RouteWaypoint[]
    };
  }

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
    else if (tab === 'routes') this.loadRoutes();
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

  addDraftRoute(): void {
    this.draftRoutes.push(this.createEmptyDraftRoute());
  }

  removeDraftRoute(index: number): void {
    if (this.draftRoutes.length > 1) {
      this.draftRoutes.splice(index, 1);
    }
  }

  applyRouteTemplate(routeIndex: number, templateRouteId: string): void {
    if (!templateRouteId) return;
    const tpl = this.routes().find((r) => String(r.id) === String(templateRouteId));
    if (!tpl || !this.draftRoutes[routeIndex]) return;
    this.draftRoutes[routeIndex] = {
      routeName: tpl.route_name,
      description: tpl.description || '',
      latitude: Number(tpl.latitude),
      longitude: Number(tpl.longitude),
      radiusM: Number(tpl.radius_m || 250),
      waypoints: Array.isArray(tpl.waypoints) ? tpl.waypoints.map((w) => ({ ...w })) : []
    };
  }

  quickAddRouteForEmployee(employeeId: string): void {
    this.editingRouteId = null;
    this.selectedEmployeeId = employeeId;
    if (this.draftRoutes.length === 0) {
      this.draftRoutes = [this.createEmptyDraftRoute()];
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.snackBar.open('Employee selected — add 1 or multiple new routes on the left!', 'OK', { duration: 2500 });
  }

  async fillWithCurrentGps(routeIndex: number): Promise<void> {
    const draft = this.draftRoutes[routeIndex];
    if (!draft) return;
    this.fetchingGpsIndex.set(routeIndex);
    try {
      const pos = await this.faceService.getCurrentPosition(true);
      draft.latitude = pos.latitude;
      draft.longitude = pos.longitude;
      if (!draft.routeName && pos.address) {
        draft.routeName = pos.address.split(',')[0].trim();
      }
      this.snackBar.open(`Captured GPS for Route #${routeIndex + 1}: ${pos.latitude}, ${pos.longitude} 📍`, 'OK', { duration: 3000 });
    } catch (err: any) {
      this.snackBar.open(err?.message || 'Unable to fetch GPS location.', 'OK', { duration: 3500 });
    } finally {
      this.fetchingGpsIndex.set(null);
    }
  }

  addWaypoint(routeIndex: number): void {
    const draft = this.draftRoutes[routeIndex];
    if (!draft) return;
    draft.waypoints.push({
      name: `Stop ${draft.waypoints.length + 1}`,
      latitude: draft.latitude || 18.5204,
      longitude: draft.longitude || 73.8567,
      radius_m: 200
    });
  }

  removeWaypoint(routeIndex: number, wpIndex: number): void {
    const draft = this.draftRoutes[routeIndex];
    if (!draft) return;
    draft.waypoints.splice(wpIndex, 1);
  }

  editRoute(rt: AssignedWorkAreaRoute): void {
    this.editingRouteId = rt.id;
    this.selectedEmployeeId = rt.employee_id;
    this.draftRoutes = [{
      routeName: rt.route_name,
      description: rt.description || '',
      latitude: Number(rt.latitude),
      longitude: Number(rt.longitude),
      radiusM: Number(rt.radius_m || 250),
      waypoints: Array.isArray(rt.waypoints) ? rt.waypoints.map((w) => ({ ...w })) : []
    }];
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  resetRouteForm(keepEmployeeId = false): void {
    const prevEmp = this.selectedEmployeeId;
    this.editingRouteId = null;
    this.selectedEmployeeId = keepEmployeeId ? prevEmp : '';
    this.draftRoutes = [this.createEmptyDraftRoute()];
  }

  saveRoute(): void {
    if (!this.selectedEmployeeId) {
      this.snackBar.open('Please select an Employee first.', 'OK', { duration: 3500 });
      return;
    }

    for (let i = 0; i < this.draftRoutes.length; i++) {
      const d = this.draftRoutes[i];
      const prefix = this.draftRoutes.length > 1 ? `Route #${i + 1}: ` : '';
      if (!d.routeName || !d.routeName.trim()) {
        this.snackBar.open(`${prefix}Please enter Route / Work Area Name.`, 'OK', { duration: 3500 });
        return;
      }
      if (d.latitude == null || d.longitude == null || !Number.isFinite(Number(d.latitude)) || !Number.isFinite(Number(d.longitude))) {
        this.snackBar.open(`${prefix}Please enter Latitude & Longitude (or click Use My Current GPS).`, 'OK', { duration: 3500 });
        return;
      }
    }

    this.isSavingRoute.set(true);

    if (this.editingRouteId) {
      const d = this.draftRoutes[0];
      const payload = {
        employeeId: this.selectedEmployeeId,
        routeName: d.routeName.trim(),
        description: (d.description || '').trim(),
        latitude: Number(d.latitude),
        longitude: Number(d.longitude),
        radiusM: Number(d.radiusM) || 250,
        waypoints: d.waypoints
      };
      this.trackingService.updateRoute(this.editingRouteId, payload).subscribe({
        next: (res) => {
          this.isSavingRoute.set(false);
          this.snackBar.open(res?.message || 'Route updated!', 'OK', { duration: 3500 });
          this.resetRouteForm(true);
          this.loadRoutes();
        },
        error: (err) => {
          this.isSavingRoute.set(false);
          this.snackBar.open(err?.error?.message || 'Failed to update route', 'OK', { duration: 4000 });
        }
      });
      return;
    }

    const routesPayload = this.draftRoutes.map((d) => ({
      routeName: d.routeName.trim(),
      description: (d.description || '').trim(),
      latitude: Number(d.latitude),
      longitude: Number(d.longitude),
      radiusM: Number(d.radiusM) || 250,
      waypoints: d.waypoints
    }));

    const first = routesPayload[0];
    this.trackingService.createRoute({
      employeeId: this.selectedEmployeeId,
      ...(routesPayload.length === 1 ? first : {}),
      routes: routesPayload
    }).subscribe({
      next: (res) => {
        this.isSavingRoute.set(false);
        this.snackBar.open(res?.message || 'Routes assigned successfully!', 'OK', { duration: 3500 });
        this.resetRouteForm(true); // keep employee selected to add even more routes if needed
        this.loadRoutes();
      },
      error: (err) => {
        this.isSavingRoute.set(false);
        this.snackBar.open(err?.error?.message || 'Failed to assign routes', 'OK', { duration: 4000 });
      }
    });
  }

  deleteRoute(rt: AssignedWorkAreaRoute): void {
    if (!confirm(`Delete route "${rt.route_name}" for ${rt.employee_name}?`)) return;
    this.trackingService.deleteRoute(rt.id).subscribe({
      next: () => {
        this.snackBar.open('Route removed.', 'OK', { duration: 3000 });
        this.loadRoutes();
      },
      error: (err) => {
        this.snackBar.open(err?.error?.message || 'Failed to delete route', 'OK', { duration: 3500 });
      }
    });
  }

  resetDevice(employeeId: string, employeeName: string): void {
    if (!confirm(`Reset registered device for ${employeeName}? The next device they use will be bound as their primary device.`)) return;
    this.trackingService.resetEmployeeDevice(employeeId).subscribe({
      next: (res) => {
        this.snackBar.open(res?.message || 'Device reset!', 'OK', { duration: 3500 });
        this.loadRoutes();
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

  openRouteMapPicker(routeIndex: number): void {
    const draft = this.draftRoutes[routeIndex];
    if (!draft) return;
    this.mapPickerContext.set({
      mode: 'route',
      routeIndex,
      title: `Pick Location on Map — Route #${routeIndex + 1}`,
      initialLat: draft.latitude,
      initialLng: draft.longitude,
      initialRadius: Number(draft.radiusM) || 250
    });
  }

  openWaypointMapPicker(routeIndex: number, waypointIndex: number): void {
    const wp = this.draftRoutes[routeIndex]?.waypoints?.[waypointIndex];
    if (!wp) return;
    this.mapPickerContext.set({
      mode: 'waypoint',
      routeIndex,
      waypointIndex,
      title: `Pick Stop #${waypointIndex + 1} on Map`,
      initialLat: wp.latitude ?? this.draftRoutes[routeIndex]?.latitude ?? null,
      initialLng: wp.longitude ?? this.draftRoutes[routeIndex]?.longitude ?? null,
      initialRadius: Number(wp.radius_m) || 200
    });
  }

  onMapLocationPicked(picked: MapPickedLocation): void {
    const ctx = this.mapPickerContext();
    if (!ctx) return;

    if (ctx.mode === 'route') {
      const draft = this.draftRoutes[ctx.routeIndex];
      if (draft) {
        draft.latitude = picked.latitude;
        draft.longitude = picked.longitude;
        draft.radiusM = picked.radiusM;
        if (!draft.routeName.trim() && picked.suggestedName) {
          draft.routeName = picked.suggestedName;
        }
      }
      this.snackBar.open(
        `Route #${ctx.routeIndex + 1} location set from Map (${picked.latitude}, ${picked.longitude} • ${picked.radiusM}m) 📍`,
        'OK',
        { duration: 3000 }
      );
    } else if (ctx.mode === 'waypoint' && ctx.waypointIndex !== undefined) {
      const wp = this.draftRoutes[ctx.routeIndex]?.waypoints?.[ctx.waypointIndex];
      if (wp) {
        wp.latitude = picked.latitude;
        wp.longitude = picked.longitude;
        wp.radius_m = picked.radiusM;
        if ((!wp.name || /^Stop \d+$/i.test(wp.name)) && picked.suggestedName) {
          wp.name = picked.suggestedName;
        }
      }
      this.snackBar.open(`Stop location set from Map (${picked.latitude}, ${picked.longitude}) 📍`, 'OK', { duration: 2500 });
    }

    this.mapPickerContext.set(null);
  }
}
