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
  computed
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import * as L from 'leaflet';
import { AssignedWorkAreaRoute } from '../../services/work-area-tracking.service';

@Component({
  selector: 'app-live-route-map-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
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
                Green = Employee Inside Assigned Route &nbsp;•&nbsp; Red = Employee Went Outside Assigned Route
              </small>
            </div>
          </div>

          <div class="lm-head-actions">
            <button type="button" class="btn-lm-action" (click)="fitAllBounds()">
              <mat-icon>center_focus_strong</mat-icon> Fit All
            </button>
            <button type="button" class="btn-lm-action btn-lm-refresh" (click)="refreshRequested.emit()">
              <mat-icon>refresh</mat-icon> Refresh Live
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
              Outside ({{ outsideCount() }})
            </button>
          </div>

          <label class="toggle-idle-routes">
            <input type="checkbox" [ngModel]="showUnstartedRoutes()" (ngModelChange)="toggleUnstartedRoutes($event)" />
            <span>Show non-tracking routes too</span>
          </label>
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

          @if (selectedSession(); as sel) {
            <div style="position:absolute;top:12px;right:12px;z-index:1000;width:300px;background:#fff;border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 10px 28px rgba(15,23,42,0.18);padding:14px;font-family:Inter,sans-serif;font-size:12.5px;color:#0f172a;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px;border-bottom:1px solid #e2e8f0;padding-bottom:8px;">
                <div>
                  <div style="font-weight:800;font-size:14px;">{{ sel.employee_name }}</div>
                  <div style="color:#64748b;font-size:11px;">{{ sel.employee_code }} • Sup: <b>{{ sel.supervisor_name || 'Admin' }}</b></div>
                </div>
                <button type="button" (click)="selectEmployee('ALL')" style="border:none;background:#f1f5f9;border-radius:6px;padding:2px 7px;cursor:pointer;font-weight:700;color:#475569;">← All</button>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
                <span style="padding:3px 9px;border-radius:999px;font-weight:800;font-size:11px;"
                      [style.background]="sel.current_zone_status === 'outside' ? '#fee2e2' : '#dcfce7'"
                      [style.color]="sel.current_zone_status === 'outside' ? '#b91c1c' : '#15803d'">
                  {{ sel.current_zone_status === 'outside' ? '🚨 OUTSIDE ROUTE' : '✅ INSIDE ROUTE' }}
                </span>
                <span style="font-weight:700;color:#475569;">{{ sel.last_distance_m ?? 0 }} m away</span>
              </div>

              @if (sel.current_zone_status === 'outside') {
                <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:8px 10px;margin-bottom:10px;">
                  <div style="font-size:11px;color:#991b1b;font-weight:700;">⏱️ Time Outside: {{ formatOutsideDuration(sel) }}</div>
                  <div style="font-size:11px;color:#7f1d1d;margin-top:2px;">Reason: <b>{{ sel.active_exit_reason || 'Reason Pending' }}</b></div>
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

              @if (sel.trail && sel.trail.length > 0) {
                <div style="margin-top:10px;border-top:1px solid #e2e8f0;padding-top:8px;">
                  <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase;margin-bottom:4px;">
                    🕒 Recent Locations ({{ sel.trail.length }})
                  </div>
                  <div style="max-height:130px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;">
                    @for (pt of sel.trail.slice().reverse().slice(0, 15); track $index) {
                      <div style="font-size:11px;padding:4px 6px;border-radius:6px;background:#f8fafc;border-left:3px solid;"
                           [style.borderLeftColor]="pt.is_outside ? '#dc2626' : '#16a34a'">
                        <div style="display:flex;justify-content:space-between;font-weight:600;color:#0f172a;">
                          <span>{{ pt.is_outside ? '🚨 Outside' : '✅ Inside' }}</span>
                          <span style="color:#64748b;">{{ pt.recorded_at | date:'shortTime' }}</span>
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
            <div style="position:absolute;top:12px;right:12px;z-index:1000;width:280px;max-height:calc(100% - 24px);overflow-y:auto;background:#fff;border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 10px 28px rgba(15,23,42,0.18);padding:12px;font-family:Inter,sans-serif;font-size:12px;color:#0f172a;">
              <div style="font-weight:800;font-size:13px;margin-bottom:8px;border-bottom:1px solid #e2e8f0;padding-bottom:6px;display:flex;justify-content:space-between;">
                <span>Live Employees ({{ filteredSessions().length }})</span>
                <span style="font-size:11px;color:#64748b;font-weight:600;">Click to inspect</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;">
                @for (s of filteredSessions(); track s.id) {
                  <button type="button" (click)="selectEmployee(s.employee_id)"
                          style="text-align:left;width:100%;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;cursor:pointer;background:#f8fafc;display:flex;flex-direction:column;gap:3px;"
                          [style.borderLeft]="'4px solid ' + (s.current_zone_status === 'outside' ? '#dc2626' : getSupervisorColor(s.supervisor_id).main)">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong style="font-size:12.5px;color:#0f172a;">{{ s.employee_name }}</strong>
                      <span style="font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;"
                            [style.background]="s.current_zone_status === 'outside' ? '#fee2e2' : '#dcfce7'"
                            [style.color]="s.current_zone_status === 'outside' ? '#b91c1c' : '#15803d'">
                        {{ s.current_zone_status === 'outside' ? 'OUTSIDE' : 'INSIDE' }}
                      </span>
                    </div>
                    <div style="font-size:11px;color:#475569;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      📍 {{ s.last_address || (s.last_lat + ', ' + s.last_lng) }}
                    </div>
                    @if (s.current_zone_status === 'outside') {
                      <div style="font-size:10.5px;color:#b91c1c;font-weight:700;">
                        ⏱️ Outside: {{ formatOutsideDuration(s) }} • {{ s.last_distance_m ?? 0 }}m
                      </div>
                    }
                  </button>
                }
              </div>
            </div>
          }
        </div>
      </div>
    </div>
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
    .lm-title h3 { margin: 0; font-size: 1.05rem; font-weight: 700; }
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
    .status-dot { width: 8px; height: 8px; border-radius: 50%; }
    .dot-green { background: #16a34a; }
    .dot-red { background: #dc2626; }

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

    @media (max-width: 640px) {
      .live-map-modal { width: 99vw; height: 94vh; border-radius: 12px; }
      .lm-legend { left: 8px; right: 8px; bottom: 8px; gap: 8px; font-size: 0.72rem; }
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

  private map!: L.Map;
  private layerGroup!: L.LayerGroup;
  private autoRefreshTimer: any;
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

    // Auto-refresh live positions every 15 seconds while map is open
    this.autoRefreshTimer = setInterval(() => {
      this.refreshRequested.emit();
    }, 15000);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['initialEmployeeId'] && this.initialEmployeeId) {
      this.selectedEmployeeId.set(this.initialEmployeeId);
    }
    if (this.map && this.layerGroup) {
      this.renderMapLayers(!this.hasFittedOnce);
    }
  }

  ngOnDestroy(): void {
    if (this.autoRefreshTimer) {
      clearInterval(this.autoRefreshTimer);
      this.autoRefreshTimer = null;
    }
    if (this.map) {
      this.map.remove();
    }
  }

  zoneFilter = signal<'ALL' | 'INSIDE' | 'OUTSIDE'>('ALL');

  insideCount(): number {
    return this.sessions.filter((s: any) => s.current_zone_status !== 'outside').length;
  }

  outsideCount(): number {
    return this.sessions.filter((s: any) => s.current_zone_status === 'outside').length;
  }

  filteredSessions(): any[] {
    const zf = this.zoneFilter();
    if (zf === 'INSIDE') return this.sessions.filter((s: any) => s.current_zone_status !== 'outside');
    if (zf === 'OUTSIDE') return this.sessions.filter((s: any) => s.current_zone_status === 'outside');
    return this.sessions;
  }

  setZoneFilter(filter: 'ALL' | 'INSIDE' | 'OUTSIDE'): void {
    this.zoneFilter.set(filter);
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
    this.selectedEmployeeId.set(empId);
    this.renderMapLayers(true);
  }

  toggleUnstartedRoutes(val: boolean): void {
    this.showUnstartedRoutes.set(Boolean(val));
    this.renderMapLayers(true);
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

  private createEmployeeBadgeIcon(name: string, isOutside: boolean, distanceM: number, deviceChanged: boolean, insideColor = '#16a34a'): L.DivIcon {
    const bg = isOutside ? '#dc2626' : insideColor;
    const border = isOutside ? '#7f1d1d' : '#1e293b';
    const statusText = isOutside
      ? `OUTSIDE • ${Math.round(distanceM || 0)}m`
      : 'INSIDE ROUTE';
    const warnPrefix = deviceChanged ? '📱⚠️ ' : '';
    const iconEmoji = isOutside ? '🚨' : '✅';

    return L.divIcon({
      className: 'emp-live-map-marker',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:auto;">
          <div style="
            background:${bg};color:#fff;border:2px solid #fff;
            border-radius:10px;padding:4px 10px;white-space:nowrap;
            font-family:Inter,sans-serif;font-size:12px;font-weight:700;
            box-shadow:0 6px 18px rgba(0,0,0,0.32);display:flex;align-items:center;gap:5px;
          ">
            <span>${iconEmoji}</span>
            <span>${warnPrefix}${this.escapeHtml(name)}</span>
            <span style="background:rgba(0,0,0,0.22);padding:1px 6px;border-radius:6px;font-size:10px;font-weight:800;">
              ${statusText}
            </span>
          </div>
          <div style="
            width:14px;height:14px;border-radius:50%;background:${bg};
            border:3px solid #fff;box-shadow:0 0 0 3px ${border}55;margin-top:3px;
          "></div>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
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
    const sessionsToDraw = this.visibleSessions();

    for (const s of sessionsToDraw) {
      activeEmpIds.add(String(s.employee_id));
      const isOutside = s.current_zone_status === 'outside';

      // Supervisor-specific color for Inside Assigned Route, compulsory RED for Outside Assigned Route!
      const supColor = this.getSupervisorColor(s.supervisor_id);
      const mainColor = isOutside ? '#dc2626' : supColor.main;
      const fillColor = isOutside ? '#ef4444' : supColor.fill;
      const labelBg = isOutside ? '#fef2f2' : supColor.bg;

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
            <b>Status:</b> <span style="color:${mainColor};font-weight:700;">${isOutside ? '🚨 OUTSIDE ROUTE' : '✅ INSIDE ROUTE'}</span><br/>
            <b>Allowed Radius:</b> ${rad}m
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

      // 3. Draw actual Live GPS Movement Trail (Green segments inside, Red segments outside!)
      const trail: any[] = Array.isArray(s.live_trail) ? s.live_trail : [];
      if (trail.length > 1) {
        for (let i = 1; i < trail.length; i++) {
          const prev = trail[i - 1];
          const curr = trail[i];
          if (!Number.isFinite(prev.latitude) || !Number.isFinite(curr.latitude)) continue;
          const segOut = Boolean(curr.is_outside || prev.is_outside);
          L.polyline(
            [
              [prev.latitude, prev.longitude],
              [curr.latitude, curr.longitude]
            ],
            {
              color: segOut ? '#dc2626' : '#16a34a',
              weight: segOut ? 4.5 : 3.5,
              opacity: 0.9,
              dashArray: segOut ? '8 5' : undefined
            }
          ).addTo(this.layerGroup);
          bounds.extend([curr.latitude, curr.longitude]);
        }
      }

      // 4. If OUTSIDE, draw a clear RED dashed deviation line from nearest assigned route to current position
      if (isOutside && hasEmpPos && nearestCenter) {
        L.polyline([nearestCenter, [empLat, empLng]], {
          color: '#dc2626',
          weight: 3.5,
          dashArray: '8 6',
          opacity: 0.95
        }).addTo(this.layerGroup);
      }

      // 5. Draw Employee Live Pin with Permanent Name + Status Badge
      if (hasEmpPos) {
        bounds.extend([empLat, empLng]);
        const pingTime = s.last_ping_at ? new Date(s.last_ping_at).toLocaleTimeString('en-IN') : 'Just now';
        const reasonLine = isOutside
          ? `<br/><b>Reason:</b> ${s.active_exit_reason ? this.escapeHtml(s.active_exit_reason) : '<span style="color:#dc2626;">Reason Pending</span>'}`
          : '';
        const devWarn = s.device_changed
          ? `<br/><span style="color:#b45309;font-weight:700;">⚠️ Different Device Detected!</span>`
          : '';

        L.marker([empLat, empLng], {
          icon: this.createEmployeeBadgeIcon(
            s.employee_name || 'Employee',
            isOutside,
            Number(s.last_distance_m || 0),
            Boolean(s.device_changed),
            supColor.main
          ),
          zIndexOffset: isOutside ? 1000 : 500
        })
          .addTo(this.layerGroup)
          .bindPopup(`
            <div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.5;min-width:210px;">
              <div style="font-weight:800;font-size:13.5px;color:${mainColor};margin-bottom:4px;">
                ${isOutside ? '🚨' : '✅'} ${this.escapeHtml(s.employee_name)} (${this.escapeHtml(s.employee_code || '')})
              </div>
              <b>Status:</b> <span style="color:${mainColor};font-weight:700;">${isOutside ? 'OUTSIDE ASSIGNED ROUTE' : 'INSIDE ASSIGNED ROUTE'}</span><br/>
              <b>Supervisor:</b> ${this.escapeHtml(s.supervisor_name || 'Admin')}<br/>
              <b>Assigned Routes:</b> ${empRoutes.map((r) => this.escapeHtml(r.route_name)).join(', ') || 'Assigned Area'}<br/>
              <b>Distance:</b> ${Math.round(Number(s.last_distance_m || 0))} m<br/>
              <b>Location:</b> ${this.escapeHtml(s.last_address || `${empLat}, ${empLng}`)}<br/>
              <b>Device:</b> ${this.escapeHtml(s.device_name || 'Unknown')}${devWarn}${reasonLine}<br/>
              <b>Last Ping:</b> ${pingTime}
            </div>
          `);
      }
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
