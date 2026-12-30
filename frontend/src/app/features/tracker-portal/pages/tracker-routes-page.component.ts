import { MappedRoute, routeColor, ROUTE_COLORS, streetLines } from '../../attendance/pages/work-area-tracking/route-map';
import { RouteOverviewComponent } from '../../attendance/pages/work-area-tracking/route-overview.component';
import { Component, OnInit, inject, signal, computed, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import {
  WorkAreaTrackingService,
  AssignedWorkAreaRoute,
  RoutePathPoint, RouteWaypoint
} from '../../attendance/services/work-area-tracking.service';
import { FaceRecognitionService } from '../../../core/services/face-recognition.service';
import { RouteMapPickerModalComponent, MapPickedLocation } from '../../attendance/pages/work-area-tracking/route-map-picker-modal.component';

@Component({
  selector: 'app-tracker-routes-page',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatSnackBarModule, RouteMapPickerModalComponent, RouteOverviewComponent],
  template: `
    <div class="tr-page">
      <div class="tr-head">
        <div>
          <h1>Route map</h1>
          <p>Name a route, choose a color and draw the streets. Assign it to an employee or copy a saved route.</p>
        </div>
        <button type="button" class="btn-ref" (click)="loadRoutes()">
          <mat-icon>refresh</mat-icon> Refresh
        </button>
      </div>

      <div class="routes-split-grid">
        <!-- Left: Multi-Route Builder -->
        <div class="panel-card">
          <h3 class="form-title">
            <mat-icon>{{ editingRouteId ? 'edit_location_alt' : 'add_location_alt' }}</mat-icon>
            {{ editingRouteId ? 'Edit Assigned Route' : 'Assign Routes / Work Areas' }}
          </h3>

          <div class="form-group">
            <label>Employee *</label>
            <select class="form-ctrl" [(ngModel)]="selectedEmployeeId" [disabled]="!!editingRouteId">
              <option value="">-- Select Employee --</option>
              @for (emp of employees(); track emp.id) {
                <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.full_name }}</option>
              }
            </select>
            @if (selectedEmployeeId && !editingRouteId) {
              <div class="existing-hint">
                <mat-icon>info</mat-icon>
                @if (selectedEmployeeExistingRoutes().length > 0) {
                  <span>Already assigned <b>{{ selectedEmployeeExistingRoutes().length }} route(s)</b>: {{ selectedEmployeeRouteNames() }}</span>
                } @else {
                  <span>No routes assigned yet — add 1 or multiple routes below.</span>
                }
              </div>
            }
          </div>

          <div class="draft-list">
            @for (draft of draftRoutes; track $index; let rIdx = $index) {
              <div class="draft-card">
                <div class="draft-head">
                  <span class="draft-badge">{{ editingRouteId ? 'Editing Route' : 'Route #' + (rIdx + 1) }}</span>
                  <div class="draft-tools">
                    @if (!editingRouteId && uniqueRouteTemplates().length > 0) {
                      <select class="tpl-sel" [ngModel]="''" (ngModelChange)="applyTemplate(rIdx, $event)">
                        <option value="">📋 Copy saved route...</option>
                        @for (tpl of uniqueRouteTemplates(); track tpl.id) {
                          <option [value]="tpl.id">{{ tpl.route_name }} ({{ tpl.radius_m }}m)</option>
                        }
                      </select>
                    }
                    @if (!editingRouteId && draftRoutes.length > 1) {
                      <button type="button" class="btn-del-mini" (click)="removeDraftRoute(rIdx)">
                        <mat-icon>close</mat-icon>
                      </button>
                    }
                  </div>
                </div>

                <div class="form-group">
                  <label>Route code or area name *</label>
                  <input type="text" class="form-ctrl" [(ngModel)]="draft.routeName" maxlength="255" placeholder="L1, L2, L92, L96…" />
                </div>

                <div class="form-group">
                  <label>Map color</label>
                  <div class="swatches">
                    @for (color of palette; track color) {
                      <button type="button" [style.background]="color" [attr.aria-label]="'Route color ' + color"
                              [attr.aria-pressed]="routeColor(draft.routeName, draft.routeColor) === color"
                              (click)="draft.routeColor = color"></button>
                    }
                    <input type="color" aria-label="Custom route color" [ngModel]="routeColor(draft.routeName, draft.routeColor)"
                           (ngModelChange)="draft.routeColor = $event" />
                  </div>
                </div>

                <div class="loc-btn-row">
                  <button type="button" class="btn-pick-map" (click)="openRouteMapPicker(rIdx)">
                    <mat-icon>gesture</mat-icon> {{ draft.pathPoints.length ? 'Edit streets' : 'Draw on map' }}
                  </button>
                  <button type="button" class="btn-gps-fill" (click)="fillWithCurrentGps(rIdx)"
                          [disabled]="fetchingGpsIndex() === rIdx || draft.pathPoints.length > 0">
                    <mat-icon>my_location</mat-icon> {{ fetchingGpsIndex() === rIdx ? 'Fetching…' : 'GPS circle' }}
                  </button>
                </div>
                @if (draft.pathPoints.length) {
                  <div class="drawn-pill">
                    <mat-icon>check_circle</mat-icon>
                    {{ streetCount(draft.pathPoints) }} · GPS within {{ draft.radiusM }} m of each line
                  </div>
                }
                <div class="form-group">
                  <label>Notes (Optional)</label>
                  <input type="text" class="form-ctrl" [(ngModel)]="draft.description" placeholder="e.g. Morning delivery track" />
                </div>

                <div class="form-row-3">
                  <div class="form-group">
                    <label>Latitude *</label>
                    <input type="number" step="0.000001" [readonly]="draft.pathPoints.length > 0" class="form-ctrl" [(ngModel)]="draft.latitude" placeholder="18.5204" />
                  </div>
                  <div class="form-group">
                    <label>Longitude *</label>
                    <input type="number" step="0.000001" [readonly]="draft.pathPoints.length > 0" class="form-ctrl" [(ngModel)]="draft.longitude" placeholder="73.8567" />
                  </div>
                  <div class="form-group">
                    <label>{{ draft.pathPoints.length ? 'Tolerance' : 'Radius' }} (m) *</label>
                    <input type="number" min="20" class="form-ctrl" [(ngModel)]="draft.radiusM" placeholder="250" />
                  </div>
                </div>

                @if (!draft.pathPoints.length) {
                  <div class="form-group">
                    <label>Circle coverage</label>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                      <button type="button"
                              (click)="draft.coverageMode = 'on_route'"
                              style="text-align:left;border-radius:10px;padding:9px 10px;cursor:pointer;font-size:12px;transition:all .15s;"
                              [style.border]="draft.coverageMode === 'on_route' ? '2px solid #0f172a' : '1px solid #cbd5e1'"
                              [style.background]="draft.coverageMode === 'on_route' ? '#f1f5f9' : '#fff'">
                        <div style="font-weight:800;color:#0f172a;">This area only</div>
                        <small style="color:#64748b;display:block;margin-top:2px;line-height:1.25;">Accept GPS inside this circle or at its stops.</small>
                      </button>
                      <button type="button"
                              (click)="draft.coverageMode = 'inside_route'"
                              style="text-align:left;border-radius:10px;padding:9px 10px;cursor:pointer;font-size:12px;transition:all .15s;"
                              [style.border]="draft.coverageMode === 'inside_route' ? '2px solid #059669' : '1px solid #cbd5e1'"
                              [style.background]="draft.coverageMode === 'inside_route' ? '#ecfdf5' : '#fff'">
                        <div style="font-weight:800;color:#065f46;">Include smaller routes</div>
                        <small style="color:#047857;display:block;margin-top:2px;line-height:1.25;">Also include routes with a point inside the circle.</small>
                      </button>
                    </div>
                  </div>
                }
                <div class="wp-box">
                  <div class="wp-head">
                    <span>Additional Stops ({{ draft.waypoints.length }})</span>
                    <button type="button" class="btn-add-wp" (click)="addWaypoint(rIdx)">+ Add Stop</button>
                  </div>
                  @for (wp of draft.waypoints; track $index; let wIdx = $index) {
                    <div class="wp-row">
                      <input type="text" class="form-ctrl" [(ngModel)]="wp.name" placeholder="Stop Name" />
                      <input type="number" step="0.000001" class="form-ctrl" [(ngModel)]="wp.latitude" placeholder="Lat" />
                      <input type="number" step="0.000001" class="form-ctrl" [(ngModel)]="wp.longitude" placeholder="Lng" />
                      <input type="number" min="20" class="form-ctrl" [(ngModel)]="wp.radius_m" placeholder="Rad" />
                      <button type="button" class="btn-wp-map" (click)="openWaypointMapPicker(rIdx, wIdx)" title="Pick Stop on Map">
                        <mat-icon>map</mat-icon>
                      </button>
                      <button type="button" class="btn-del-mini" (click)="removeWaypoint(rIdx, wIdx)">
                        <mat-icon>close</mat-icon>
                      </button>
                    </div>
                  }
                </div>
              </div>
            }
          </div>

          @if (!editingRouteId) {
            <button type="button" class="btn-add-route" (click)="addDraftRoute()">
              <mat-icon>add_circle_outline</mat-icon> + Add Another Route for This Employee
            </button>
          }

          <div class="form-actions">
            @if (editingRouteId || draftRoutes.length > 1) {
              <button type="button" class="btn-sec" (click)="resetForm()">
                {{ editingRouteId ? 'Cancel Edit' : 'Reset' }}
              </button>
            }
            <button type="button" class="btn-pri" [disabled]="isSaving()" (click)="saveRoute()">
              <mat-icon>save</mat-icon>
              @if (isSaving()) { Saving... }
              @else if (editingRouteId) { Update Route }
              @else if (draftRoutes.length > 1) { Assign All {{ draftRoutes.length }} Routes }
              @else { Assign Route to Employee }
            </button>
          </div>
        </div>

        <!-- Right: Grouped Assigned Routes -->
        <div class="panel-card">
          <div class="panel-head">
            <h3>Assigned routes ({{ filteredRoutes().length }})</h3>
            <select class="flt-sel" [ngModel]="employeeFilter()" (ngModelChange)="employeeFilter.set($event)">
              <option value="">All Employees</option>
              @for (emp of employees(); track emp.id) {
                <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.full_name }}</option>
              }
            </select>
          </div>

          @if (groupedRoutes().length === 0) {
            <div class="empty-box">
              <mat-icon>add_location</mat-icon>
              <p>No routes assigned yet. Enter a route code and choose Draw on map.</p>
            </div>
          } @else {
            <app-route-overview [routes]="filteredRoutes()" />
            <div class="emp-groups">
              @for (grp of groupedRoutes(); track grp.employeeId) {
                <div class="emp-grp-card">
                  <div class="emp-grp-head">
                    <div>
                      <div class="emp-title-row">
                        <strong>{{ grp.employeeName }}</strong>
                        <span class="code-chip">{{ grp.employeeCode }}</span>
                        <span class="cnt-pill">{{ grp.routes.length }} {{ grp.routes.length === 1 ? 'Route' : 'Routes' }}</span>
                      </div>
                      <small class="text-muted">
                        @if (grp.registeredDeviceName) {
                          📱 {{ grp.registeredDeviceName }}
                          <button type="button" class="btn-reset-dev" (click)="resetDevice(grp.employeeId, grp.employeeName)">Reset Device</button>
                        } @else {
                          📱 Device not bound yet
                        }
                      </small>
                    </div>
                    <button type="button" class="btn-quick-add" (click)="quickAddForEmployee(grp.employeeId)">
                      <mat-icon>add</mat-icon> Add More Routes
                    </button>
                  </div>
                  @for (rt of grp.routes; track rt.id; let idx = $index) {
                    <div class="rt-row">
                      <div class="rt-num" [style.background]="routeColor(rt.route_name, rt.route_color)"></div>
                      <div class="rt-main">
                        <div class="rt-name-row">
                          <strong>{{ rt.route_name }}</strong>
                          @if (rt.route_type === 'path' && (rt.path_points?.length || 0) >= 2) {
                            <span class="drawn-chip">{{ streetCount(rt.path_points) }} · ±{{ rt.radius_m }}m</span>
                          } @else {
                            <span class="rad-chip">{{ rt.radius_m }}m</span>
                          }
                          @if (rt.coverage_mode === 'inside_route') {
                            <span class="wp-chip" style="background:#dcfce7;color:#166534;border:1px solid #86efac;">
                              ◉ INSIDE ROUTE{{ rt.included_sub_routes_count ? ' (+' + rt.included_sub_routes_count + ' sub)' : '' }}
                            </span>
                          } @else {
                            <span class="wp-chip" style="background:#e2e8f0;color:#334155;">● ON ROUTE</span>
                          }
                          @if (rt.waypoints?.length) {
                            <span class="wp-chip">+{{ rt.waypoints.length }} stop(s)</span>
                          }
                        </div>
                        @if (rt.description) {
                          <small class="d-block text-muted">{{ rt.description }}</small>
                        }
                        <a [href]="'https://www.google.com/maps?q=' + rt.latitude + ',' + rt.longitude" target="_blank" class="map-link">
                          📍 {{ rt.latitude }}, {{ rt.longitude }} ↗
                        </a>
                      </div>
                      <div class="rt-actions">
                        <button type="button" class="btn-edit" [attr.aria-label]="'Edit ' + rt.route_name" (click)="editRoute(rt)"><mat-icon>edit</mat-icon></button>
                        <button type="button" class="btn-del" [attr.aria-label]="'Delete ' + rt.route_name" (click)="deleteRoute(rt)"><mat-icon>delete</mat-icon></button>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>
      </div>

      @if (mapPickerCtx()) {
        <app-route-map-picker-modal
          [title]="mapPickerCtx()!.title"
          [initialLat]="mapPickerCtx()!.initialLat"
          [initialLng]="mapPickerCtx()!.initialLng"
          [initialRadius]="mapPickerCtx()!.initialRadius"
          [initialRouteType]="mapPickerCtx()!.initialRouteType || 'circle'"
          [initialPathPoints]="mapPickerCtx()!.initialPathPoints || []"
          [circleOnly]="mapPickerCtx()!.mode === 'waypoint'"
          [allowBranches]="mapPickerCtx()!.mode === 'route'"
          [lineColor]="mapPickerCtx()!.color || '#269647'"
          [existingRoutes]="mapPickerCtx()!.references"
          (picked)="onLocationPicked($event)"
          (close)="mapPickerCtx.set(null)">
        </app-route-map-picker-modal>
      }
    </div>
  `,
  styles: [`
    .swatches { display: flex; flex-wrap: wrap; gap: 9px; padding: 4px; align-items: center; }
    .swatches button, .swatches input { width: 26px; height: 26px; padding: 0; cursor: pointer; border: 1px solid #0002; border-radius: 50%; }
    .swatches button[aria-pressed=true] { outline: 2px solid #182842; outline-offset: 2px; }
    .swatches input { border-radius: 4px; }
    .tr-page { display: flex; flex-direction: column; gap: 16px; }
    .tr-head { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    .tr-head h1 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    .tr-head p { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; }
    .btn-ref { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 13px; border-radius: 10px; font-weight: 600; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

    .routes-split-grid { display: grid; grid-template-columns: minmax(385px, 40%) minmax(0, 1fr); gap: 18px; align-items: start; }
    .panel-card { min-width: 0; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
    .panel-head h3 { margin: 0; font-size: 1rem; font-weight: 800; color: #0f172a; }
    .form-title { margin: 0 0 12px; font-size: 1.02rem; font-weight: 800; display: flex; align-items: center; gap: 6px; color: #0f172a; }
    .form-title mat-icon { color: #059669; }
    .form-group { display: flex; flex-direction: column; gap: 5px; margin-bottom: 10px; }
    .form-group label { font-size: 0.77rem; font-weight: 600; color: #334155; }
    .form-ctrl, .flt-sel { padding: 8px 11px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.84rem; outline: none; background: #fff; width: 100%; box-sizing: border-box; }
    .flt-sel { width: auto; min-width: 210px; }
    .form-row-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
    .existing-hint { margin-top: 5px; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; padding: 7px 10px; border-radius: 9px; font-size: 0.75rem; display: flex; gap: 6px; }
    .existing-hint mat-icon { font-size: 16px; width: 16px; height: 16px; flex-shrink: 0; }

    .draft-list { display: flex; flex-direction: column; gap: 12px; margin-bottom: 12px; }
    .draft-card { background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 13px; padding: 13px; }
    .draft-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; }
    .draft-badge { background: #059669; color: #fff; padding: 3px 10px; border-radius: 8px; font-size: 0.74rem; font-weight: 700; }
    .draft-tools { display: flex; align-items: center; gap: 6px; }
    .tpl-sel { padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 7px; font-size: 0.73rem; background: #fff; max-width: 170px; }

    .loc-btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
    .btn-pick-map { border: 1.5px solid #0ea5e9; background: #f0f9ff; color: #0369a1; padding: 8px 10px; border-radius: 9px; font-weight: 700; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; }
    .btn-gps-fill { border: 1px dashed #059669; background: #ecfdf5; color: #047857; padding: 8px 10px; border-radius: 9px; font-weight: 600; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; }

    .wp-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 9px; padding: 9px; }
    .wp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-size: 0.75rem; font-weight: 700; color: #334155; }
    .btn-add-wp { border: 1px solid #059669; background: #fff; color: #059669; padding: 2px 8px; border-radius: 7px; font-size: 0.72rem; font-weight: 700; cursor: pointer; }
    .wp-row { display: grid; grid-template-columns: 1.15fr 0.95fr 0.95fr 0.7fr 28px 28px; gap: 5px; margin-bottom: 6px; align-items: center; }
    .btn-wp-map { border: none; background: #e0f2fe; color: #0284c7; width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    .btn-del-mini { border: none; background: #fee2e2; color: #dc2626; width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    .btn-wp-map mat-icon, .btn-del-mini mat-icon { font-size: 16px; width: 16px; height: 16px; }

    .btn-add-route { width: 100%; border: 1.5px dashed #10b981; background: #ecfdf5; color: #047857; padding: 10px; border-radius: 11px; font-weight: 700; font-size: 0.83rem; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; margin-bottom: 12px; }
    .form-actions { display: flex; justify-content: flex-end; gap: 8px; }
    .btn-pri { border: none; background: #059669; color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 700; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-sec { border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 10px 14px; border-radius: 10px; font-weight: 600; cursor: pointer; }

    .empty-box { text-align: center; padding: 40px 16px; color: #64748b; }
    .empty-box mat-icon { font-size: 44px; width: 44px; height: 44px; color: #cbd5e1; }
    .emp-groups { display: flex; flex-direction: column; gap: 14px; }
    .emp-grp-card { border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; }
    .emp-grp-head { padding: 12px 16px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
    .emp-title-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 0.94rem; }
    .code-chip { background: #e2e8f0; color: #334155; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 700; }
    .cnt-pill { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; padding: 2px 9px; border-radius: 12px; font-size: 0.73rem; font-weight: 700; }
    .btn-reset-dev { border: 1px solid #cbd5e1; background: #fff; color: #475569; padding: 1px 7px; border-radius: 6px; font-size: 0.7rem; font-weight: 600; cursor: pointer; margin-left: 6px; }
    .btn-quick-add { border: 1px solid #059669; background: #fff; color: #059669; padding: 6px 10px; border-radius: 9px; font-size: 0.77rem; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
    .btn-quick-add mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .rt-row { display: flex; align-items: center; gap: 12px; padding: 11px 16px; border-bottom: 1px solid #f1f5f9; }
    .rt-row:last-child { border-bottom: none; }
    .rt-num { width: 16px; height: 16px; border: 1px solid #0002; border-radius: 50%; background: #ecfdf5; color: #059669; font-weight: 800; font-size: 0.75rem; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .rt-main { flex: 1; min-width: 0; }
    .rt-name-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 0.88rem; margin-bottom: 2px; }
    .rad-chip { background: #f1f5f9; color: #475569; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 600; }
    .wp-chip { background: #e0e7ff; color: #3730a3; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 600; }
    .map-link { color: #2563eb; text-decoration: none; font-weight: 600; font-size: 0.78rem; }
    .rt-actions { display: flex; gap: 4px; }
    .btn-edit, .btn-del { border: none; width: 32px; height: 32px; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .btn-edit { background: #eef2ff; color: #4f46e5; }
    .btn-del { background: #fee2e2; color: #dc2626; }

    .drawn-pill { display: flex; align-items: center; gap: 6px; background: #ecfdf5; border: 1px solid #6ee7b7; color: #065f46; padding: 6px 10px; border-radius: 9px; font-size: 0.77rem; font-weight: 700; margin-bottom: 10px; }
    .drawn-pill mat-icon { font-size: 16px; width: 16px; height: 16px; color: #059669; }
    .drawn-chip { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 700; }

    @media (max-width: 1024px) { .routes-split-grid { grid-template-columns: 1fr; } }
    @media (max-width: 600px) {
      .draft-head, .form-actions { flex-wrap: wrap; }
      .panel-card, .draft-card { padding: 10px; }
      .flt-sel, .form-ctrl { min-width: 0; max-width: 100%; }
      .form-row-3 { grid-template-columns: repeat(3,minmax(0,1fr)); } .wp-row { grid-template-columns: 1fr 1fr; } }
  `]
})
export class TrackerRoutesPageComponent implements OnInit {
  private trackingService = inject(WorkAreaTrackingService);
  private faceService = inject(FaceRecognitionService);
  private snackBar = inject(MatSnackBar);

  readonly routesLoaded = output<AssignedWorkAreaRoute[]>();
  readonly routeColor = routeColor;
  readonly palette = ROUTE_COLORS;
  streetCount(points: RoutePathPoint[]): string {
    const n = streetLines(points).length;
    return n + (n === 1 ? ' street' : ' streets');
  }
  employees = signal<any[]>([]);
  routes = signal<AssignedWorkAreaRoute[]>([]);
  employeeFilter = signal('');
  fetchingGpsIndex = signal<number | null>(null);
  isSaving = signal(false);

  editingRouteId: string | null = null;
  private _selectedEmpId = signal('');
  get selectedEmployeeId(): string { return this._selectedEmpId(); }
  set selectedEmployeeId(v: string) { this._selectedEmpId.set(v || ''); }

  draftRoutes = [this.emptyDraft()];
  mapPickerCtx = signal<{
    mode: 'route' | 'waypoint';
    routeIndex: number;
    waypointIndex?: number;
    title: string;
    initialLat: number | null;
    initialLng: number | null;
    initialRadius: number;
    initialRouteType?: 'circle' | 'path';
    initialPathPoints?: RoutePathPoint[];
    color?: string;
    references: MappedRoute[];
  } | null>(null);

  filteredRoutes = computed(() => {
    const f = this.employeeFilter();
    return f ? this.routes().filter((r) => String(r.employee_id) === String(f)) : this.routes();
  });

  selectedEmployeeExistingRoutes = computed(() => {
    const id = this._selectedEmpId();
    return id ? this.routes().filter((r) => String(r.employee_id) === String(id)) : [];
  });

  selectedEmployeeRouteNames = computed(() =>
    this.selectedEmployeeExistingRoutes().map((r) => r.route_name).join(', ')
  );

  uniqueRouteTemplates = computed(() => {
    const seen = new Set<string>();
    const out: AssignedWorkAreaRoute[] = [];
    for (const r of this.routes()) {
      const k = JSON.stringify([r.route_name, r.route_color, r.latitude, r.longitude, r.radius_m, r.path_points, r.waypoints, r.coverage_mode]);
      if (!seen.has(k)) { seen.add(k); out.push(r); }
    }
    return out;
  });

  groupedRoutes = computed(() => {
    const map = new Map<string, any>();
    for (const rt of this.filteredRoutes()) {
      const k = String(rt.employee_id);
      if (!map.has(k)) {
        map.set(k, {
          employeeId: rt.employee_id,
          employeeName: rt.employee_name || 'Employee',
          employeeCode: rt.employee_code || '',
          registeredDeviceName: rt.registered_device_name,
          routes: []
        });
      }
      map.get(k).routes.push(rt);
    }
    return Array.from(map.values());
  });

  private emptyDraft() {
    return {
      routeName: '',
      routeColor: '',
      description: '',
      latitude: null as number | null,
      longitude: null as number | null,
      radiusM: 250,
      routeType: 'circle' as 'circle' | 'path',
      coverageMode: 'on_route' as 'on_route' | 'inside_route',
      pathPoints: [] as RoutePathPoint[],
      waypoints: [] as RouteWaypoint[]
    };
  }

  ngOnInit(): void {
    this.trackingService.listTrackingEmployees().subscribe({
      next: (res) => { if (res?.success) this.employees.set(res.data?.employees || []); },
      error: () => this.snackBar.open('Could not load employees. Reopen this page to retry.', 'OK', { duration: 4000 })
    });
    this.loadRoutes();
  }

  loadRoutes(): void {
    this.trackingService.listRoutes().subscribe({
      next: (res) => { if (res?.success) { this.routes.set(res.data?.routes || []); this.routesLoaded.emit(this.routes()); } },
      error: () => this.snackBar.open('Could not load routes. Tap Refresh to retry.', 'OK', { duration: 4000 })
    });
  }

  addDraftRoute(): void { this.draftRoutes.push(this.emptyDraft()); }
  removeDraftRoute(i: number): void { if (this.draftRoutes.length > 1) this.draftRoutes.splice(i, 1); }

  applyTemplate(idx: number, tplId: string): void {
    if (!tplId) return;
    const tpl = this.routes().find((r) => String(r.id) === String(tplId));
    if (!tpl || !this.draftRoutes[idx]) return;
    this.draftRoutes[idx] = {
      routeName: tpl.route_name,
      routeColor: tpl.route_color || '',
      description: tpl.description || '',
      latitude: Number(tpl.latitude),
      longitude: Number(tpl.longitude),
      radiusM: Number(tpl.radius_m || 250),
      routeType: tpl.route_type === 'path' ? 'path' : 'circle',
      coverageMode: tpl.coverage_mode === 'inside_route' ? 'inside_route' : 'on_route',
      pathPoints: Array.isArray(tpl.path_points) ? tpl.path_points.map((p) => ({ ...p })) : [],
      waypoints: Array.isArray(tpl.waypoints) ? tpl.waypoints.map((w) => ({ ...w })) : []
    };
  }

  quickAddForEmployee(empId: string): void {
    this.editingRouteId = null;
    this.selectedEmployeeId = empId;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async fillWithCurrentGps(idx: number): Promise<void> {
    const d = this.draftRoutes[idx];
    if (!d) return;
    this.fetchingGpsIndex.set(idx);
    try {
      const pos = await this.faceService.getCurrentPosition(true);
      d.latitude = pos.latitude;
      d.longitude = pos.longitude;
      d.routeType = 'circle';
      d.pathPoints = [];
      if (!d.routeName && pos.address) d.routeName = pos.address.split(',')[0].trim();
      this.snackBar.open(`Captured GPS: ${pos.latitude}, ${pos.longitude}`, 'OK', { duration: 2500 });
    } catch (e: any) {
      this.snackBar.open(e?.message || 'Unable to get GPS.', 'OK', { duration: 3000 });
    } finally {
      this.fetchingGpsIndex.set(null);
    }
  }

  addWaypoint(rIdx: number): void {
    const d = this.draftRoutes[rIdx];
    d?.waypoints.push({ name: `Stop ${d.waypoints.length + 1}`, latitude: d.latitude || 18.5204, longitude: d.longitude || 73.8567, radius_m: 200 });
  }
  removeWaypoint(rIdx: number, wIdx: number): void { this.draftRoutes[rIdx]?.waypoints.splice(wIdx, 1); }

  openRouteMapPicker(idx: number): void {
    const d = this.draftRoutes[idx];
    const references: MappedRoute[] = this.routes().filter(r => r.id !== this.editingRouteId && r.is_active !== false);
    this.draftRoutes.forEach((other, i) => {
      if (i !== idx && other.latitude != null && other.longitude != null) {
        references.push({ route_type: other.routeType, path_points: other.pathPoints, route_name: other.routeName,
          route_color: other.routeColor, latitude: other.latitude, longitude: other.longitude, radius_m: other.radiusM });
      }
    });
    const blank = d.latitude == null && d.longitude == null;
    this.mapPickerCtx.set({
      mode: 'route',
      color: routeColor(d.routeName, d.routeColor),
      references,
      routeIndex: idx,
      title: d.routeName.trim() || 'Route ' + (idx + 1),
      initialLat: d.latitude,
      initialLng: d.longitude,
      initialRadius: blank && d.radiusM === 250 ? 20 : Number(d.radiusM) || 250,
      initialRouteType: blank ? 'path' : d.routeType,
      initialPathPoints: d.pathPoints
    });
  }

  openWaypointMapPicker(rIdx: number, wIdx: number): void {
    const wp = this.draftRoutes[rIdx]?.waypoints?.[wIdx];
    this.mapPickerCtx.set({
      references: this.selectedEmployeeExistingRoutes(),
      mode: 'waypoint', routeIndex: rIdx, waypointIndex: wIdx, title: `Pick Stop #${wIdx + 1} on Map`,
      initialLat: wp?.latitude ?? this.draftRoutes[rIdx]?.latitude ?? null,
      initialLng: wp?.longitude ?? this.draftRoutes[rIdx]?.longitude ?? null,
      initialRadius: Number(wp?.radius_m) || 200,
      initialRouteType: 'circle',
      initialPathPoints: []
    });
  }

  onLocationPicked(p: MapPickedLocation): void {
    const ctx = this.mapPickerCtx();
    if (!ctx) return;
    if (ctx.mode === 'route') {
      const d = this.draftRoutes[ctx.routeIndex];
      d.latitude = p.latitude;
      d.longitude = p.longitude;
      d.radiusM = p.radiusM;
      d.routeType = p.routeType || 'circle';
      if (d.routeType === 'path') d.coverageMode = 'on_route';
      d.pathPoints = Array.isArray(p.pathPoints) ? p.pathPoints : [];
      if (!d.routeName.trim() && p.suggestedName) d.routeName = p.suggestedName;
    } else if (ctx.waypointIndex !== undefined) {
      const wp = this.draftRoutes[ctx.routeIndex]?.waypoints?.[ctx.waypointIndex];
      if (wp) {
        wp.latitude = p.latitude;
        wp.longitude = p.longitude;
        wp.radius_m = p.radiusM;
        if ((!wp.name || /^Stop \d+$/i.test(wp.name)) && p.suggestedName) wp.name = p.suggestedName;
      }
    }
    this.mapPickerCtx.set(null);
  }

  editRoute(rt: AssignedWorkAreaRoute): void {
    this.editingRouteId = rt.id;
    this.selectedEmployeeId = rt.employee_id;
    this.draftRoutes = [{
      routeColor: rt.route_color || '',
      routeName: rt.route_name, description: rt.description || '',
      latitude: Number(rt.latitude), longitude: Number(rt.longitude),
      radiusM: Number(rt.radius_m || 250),
      routeType: rt.route_type === 'path' ? 'path' : 'circle',
      coverageMode: rt.coverage_mode === 'inside_route' ? 'inside_route' : 'on_route',
      pathPoints: Array.isArray(rt.path_points) ? rt.path_points.map((p) => ({ ...p })) : [],
      waypoints: Array.isArray(rt.waypoints) ? rt.waypoints.map((w) => ({ ...w })) : []
    }];
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  resetForm(keepEmp = false): void {
    const prev = this.selectedEmployeeId;
    this.editingRouteId = null;
    this.selectedEmployeeId = keepEmp ? prev : '';
    this.draftRoutes = [this.emptyDraft()];
  }

  saveRoute(): void {
    if (!this.selectedEmployeeId) {
      this.snackBar.open('Please select an Employee.', 'OK', { duration: 3000 });
      return;
    }
    for (let i = 0; i < this.draftRoutes.length; i++) {
      const d = this.draftRoutes[i];
      if (!Number.isFinite(d.radiusM) || d.radiusM < 20) {
        this.snackBar.open('Enter a GPS tolerance or radius of at least 20 m.', 'OK', { duration: 3000 });
        return;
      }
      if (!d.routeName.trim() || d.latitude == null || d.longitude == null) {
        this.snackBar.open(`Route #${i + 1}: Please enter Route Name and draw/pick the route on Map.`, 'OK', { duration: 3500 });
        return;
      }
    }

    this.isSaving.set(true);
    if (this.editingRouteId) {
      const d = this.draftRoutes[0];
      this.trackingService.updateRoute(this.editingRouteId, {
        employeeId: this.selectedEmployeeId,
        routeName: d.routeName.trim(), routeColor: routeColor(d.routeName, d.routeColor), description: d.description.trim(),
        latitude: Number(d.latitude), longitude: Number(d.longitude),
        radiusM: Number(d.radiusM) || 250,
        routeType: d.routeType,
        coverageMode: d.routeType === 'path' ? 'on_route' : d.coverageMode,
        pathPoints: d.pathPoints,
        waypoints: d.waypoints
      }).subscribe({
        next: (res) => { this.isSaving.set(false); this.snackBar.open(res?.message || 'Updated!', 'OK', { duration: 3000 }); this.resetForm(true); this.loadRoutes(); },
        error: (err) => { this.isSaving.set(false); this.snackBar.open(err?.error?.message || 'Update failed', 'OK', { duration: 3500 }); }
      });
      return;
    }

    const routesPayload = this.draftRoutes.map((d) => ({
      routeName: d.routeName.trim(), routeColor: routeColor(d.routeName, d.routeColor), description: d.description.trim(),
      latitude: Number(d.latitude), longitude: Number(d.longitude),
      radiusM: Number(d.radiusM) || 250,
      routeType: d.routeType,
      coverageMode: d.routeType === 'path' ? 'on_route' : d.coverageMode,
      pathPoints: d.pathPoints,
      waypoints: d.waypoints
    }));
    const first = routesPayload[0];
    this.trackingService.createRoute({
      employeeId: this.selectedEmployeeId,
      ...(routesPayload.length === 1 ? first : {}),
      routes: routesPayload
    }).subscribe({
      next: (res) => { this.isSaving.set(false); this.snackBar.open(res?.message || 'Routes assigned!', 'OK', { duration: 3000 }); this.resetForm(true); this.loadRoutes(); },
      error: (err) => { this.isSaving.set(false); this.snackBar.open(err?.error?.message || 'Failed to assign routes', 'OK', { duration: 3500 }); }
    });
  }

  deleteRoute(rt: AssignedWorkAreaRoute): void {
    if (!confirm(`Delete route "${rt.route_name}" for ${rt.employee_name}?`)) return;
    this.trackingService.deleteRoute(rt.id).subscribe({
      next: () => { this.snackBar.open('Route removed.', 'OK', { duration: 2500 }); this.loadRoutes(); },
      error: () => {}
    });
  }

  resetDevice(empId: string, name: string): void {
    if (!confirm(`Reset registered device for ${name}?`)) return;
    this.trackingService.resetEmployeeDevice(empId).subscribe({
      next: () => { this.snackBar.open('Device reset!', 'OK', { duration: 2500 }); this.loadRoutes(); },
      error: () => {}
    });
  }
}
