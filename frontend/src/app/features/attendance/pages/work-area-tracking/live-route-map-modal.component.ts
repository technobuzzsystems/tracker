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
              [class.active]="selectedEmployeeId() === 'ALL'"
              (click)="selectEmployee('ALL')">
              All Live ({{ sessions.length }})
            </button>

            @for (s of sessions; track s.id) {
              <button
                type="button"
                class="emp-filter-chip"
                [class.active]="selectedEmployeeId() === s.employee_id"
                [class.chip-red]="s.current_zone_status === 'outside'"
                [class.chip-green]="s.current_zone_status !== 'outside'"
                (click)="selectEmployee(s.employee_id)">
                <span class="status-dot" [class.dot-red]="s.current_zone_status === 'outside'" [class.dot-green]="s.current_zone_status !== 'outside'"></span>
                <span>{{ s.employee_name }}</span>
                <small>({{ s.current_zone_status === 'outside' ? 'OUTSIDE' : 'INSIDE' }})</small>
              </button>
            }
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
        </div>
      </div>
    </div>
  `,
  styles: [`
    .live-map-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.78);
      z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 14px;
    }
    .live-map-modal {
      background: #fff; width: 96vw; max-width: 1320px; height: 90vh;
      border-radius: 18px; overflow: hidden; display: flex; flex-direction: column;
      box-shadow: 0 28px 70px rgba(15, 23, 42, 0.45);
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
    if (sel === 'ALL') return this.sessions || [];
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

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);

    this.layerGroup = L.layerGroup().addTo(this.map);
    setTimeout(() => this.map.invalidateSize(), 150);
  }

  private createEmployeeBadgeIcon(name: string, isOutside: boolean, distanceM: number, deviceChanged: boolean): L.DivIcon {
    const bg = isOutside ? '#dc2626' : '#16a34a';
    const border = isOutside ? '#7f1d1d' : '#14532d';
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

      // GREEN for Inside Assigned Route, RED for Outside Assigned Route!
      const mainColor = isOutside ? '#dc2626' : '#16a34a';
      const fillColor = isOutside ? '#ef4444' : '#22c55e';
      const labelBg = isOutside ? '#fef2f2' : '#f0fdf4';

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
            Boolean(s.device_changed)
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
