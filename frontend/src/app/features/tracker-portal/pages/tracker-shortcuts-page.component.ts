import { Component, OnInit, OnDestroy, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import * as L from 'leaflet';

import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';

@Component({
  selector: 'app-tracker-shortcuts-page',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, MatIconModule, MatSnackBarModule],
  template: `
    <div class="sc-page">
      <div class="sc-head">
        <div>
          <h1>Employee Route Shortcuts &amp; Alternate Paths</h1>
          <p>Review shortcuts mentioned by field employees on their assigned routes, preview on map, and Approve or Flag</p>
        </div>
        <div class="head-controls">
          <select class="flt-sel" [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event); loadShortcuts()">
            <option value="all">All Statuses</option>
            <option value="pending">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Flagged / Rejected</option>
          </select>
          <button type="button" class="btn-ref" (click)="loadShortcuts()">
            <mat-icon>refresh</mat-icon> Refresh
          </button>
        </div>
      </div>

      @if (shortcuts().length === 0) {
        <div class="empty-card">
          <mat-icon>alt_route</mat-icon>
          <strong>No Route Shortcuts Reported</strong>
          <p>When a field employee mentions a route shortcut from their Field Tracker app, it appears here immediately.</p>
        </div>
      } @else {
        <div class="sc-grid">
          @for (sc of shortcuts(); track sc.id) {
            <div class="sc-card" [class.card-pending]="sc.admin_status === 'pending'">
              <div class="sc-card-top">
                <div>
                  <div class="emp-line">
                    <strong>{{ sc.employee_name }}</strong>
                    <span class="code-chip">{{ sc.employee_code }}</span>
                    @if (sc.branch_name) {
                      <span class="br-chip">{{ sc.branch_name }}</span>
                    }
                  </div>
                  <h3>🛣️ {{ sc.shortcut_title }}</h3>
                  <small class="meta-line">
                    Assigned Route: <b>{{ sc.route_name || 'Assigned Route' }}</b>
                    • Reason: <b>{{ sc.shortcut_reason }}</b>
                    @if (sc.estimated_time_saved_min > 0) {
                      • Saves ~<b>{{ sc.estimated_time_saved_min }} mins</b>
                    }
                  </small>
                </div>
                <span class="st-pill"
                  [class.st-app]="sc.admin_status === 'approved'"
                  [class.st-rej]="sc.admin_status === 'rejected'">
                  {{ sc.admin_status | uppercase }}
                </span>
              </div>

              @if (sc.description) {
                <p class="sc-desc">{{ sc.description }}</p>
              }

              <div class="sc-meta-row">
                <span>🕒 {{ sc.created_at | date:'dd MMM yyyy, hh:mm a' }}</span>
                @if (sc.address) {
                  <span>📍 {{ sc.address }}</span>
                }
                @if ((sc.shortcut_path?.length || 0) >= 2) {
                  <span class="drawn-tag">✍️ Finger-drawn path ({{ sc.shortcut_path.length }} pts)</span>
                }
              </div>

              @if (sc.admin_remarks) {
                <div class="adm-note">Admin Remarks: {{ sc.admin_remarks }}</div>
              }

              <div class="sc-actions">
                <button type="button" class="btn-map" (click)="openPreviewMap(sc)">
                  <mat-icon>map</mat-icon> View on Map
                </button>
                <input
                  type="text"
                  class="rem-input"
                  [(ngModel)]="remarksMap[sc.id]"
                  placeholder="Optional admin remark..." />
                <button type="button" class="btn-approve" (click)="review(sc, 'approved')">
                  <mat-icon>check_circle</mat-icon> Approve
                </button>
                <button type="button" class="btn-flag" (click)="review(sc, 'rejected')">
                  <mat-icon>flag</mat-icon> Flag
                </button>
              </div>
            </div>
          }
        </div>
      }

      <!-- Map Preview Modal -->
      @if (previewShortcut()) {
        <div class="map-bg" (click)="closePreviewMap()">
          <div class="map-modal" (click)="$event.stopPropagation()">
            <div class="map-head">
              <div>
                <strong>🛣️ {{ previewShortcut().shortcut_title }}</strong>
                <small class="d-block">{{ previewShortcut().employee_name }} • Assigned Route: {{ previewShortcut().route_name }}</small>
              </div>
              <button type="button" class="close-btn" (click)="closePreviewMap()"><mat-icon>close</mat-icon></button>
            </div>
            <div #previewMapEl class="preview-map"></div>
            <div class="map-legend">
              <span><i class="dot-blue"></i> Assigned Route</span>
              <span><i class="dot-amber"></i> Employee Reported Shortcut</span>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .sc-page { display: flex; flex-direction: column; gap: 16px; }
    .sc-head { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    .sc-head h1 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    .sc-head p { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; }
    .head-controls { display: flex; gap: 8px; align-items: center; }
    .flt-sel { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 0.82rem; background: #fff; }
    .btn-ref { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 13px; border-radius: 10px; font-weight: 600; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

    .empty-card { background: #fff; border: 1px dashed #cbd5e1; border-radius: 16px; padding: 48px 20px; text-align: center; color: #64748b; }
    .empty-card mat-icon { font-size: 44px; width: 44px; height: 44px; color: #94a3b8; }
    .empty-card strong { display: block; margin-top: 8px; color: #0f172a; }

    .sc-grid { display: flex; flex-direction: column; gap: 12px; }
    .sc-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px 20px; }
    .sc-card.card-pending { border-left: 4px solid #f59e0b; }
    .sc-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .emp-line { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 0.86rem; }
    .code-chip { background: #f1f5f9; color: #334155; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 700; }
    .br-chip { background: #eef2ff; color: #3730a3; padding: 2px 7px; border-radius: 6px; font-size: 0.72rem; font-weight: 600; }
    .sc-card h3 { margin: 6px 0 3px; font-size: 1.02rem; font-weight: 800; color: #0f172a; }
    .meta-line { font-size: 0.79rem; color: #475569; }
    .st-pill { background: #fef3c7; color: #92400e; padding: 4px 10px; border-radius: 20px; font-size: 0.72rem; font-weight: 800; }
    .st-pill.st-app { background: #dcfce7; color: #166534; }
    .st-pill.st-rej { background: #fee2e2; color: #b91c1c; }
    .sc-desc { margin: 10px 0 6px; font-size: 0.85rem; color: #1e293b; background: #f8fafc; padding: 10px 12px; border-radius: 10px; }
    .sc-meta-row { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.76rem; color: #64748b; margin-top: 8px; }
    .drawn-tag { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; padding: 1px 8px; border-radius: 12px; font-weight: 700; }
    .adm-note { margin-top: 8px; font-size: 0.79rem; color: #4338ca; font-weight: 600; }

    .sc-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 12px; padding-top: 12px; border-top: 1px solid #f1f5f9; }
    .rem-input { flex: 1; min-width: 180px; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.8rem; }
    .btn-map { border: 1px solid #2563eb; background: #eff6ff; color: #1d4ed8; padding: 7px 12px; border-radius: 9px; font-weight: 700; font-size: 0.78rem; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
    .btn-approve { border: none; background: #16a34a; color: #fff; padding: 7px 13px; border-radius: 9px; font-weight: 700; font-size: 0.78rem; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
    .btn-flag { border: none; background: #dc2626; color: #fff; padding: 7px 13px; border-radius: 9px; font-weight: 700; font-size: 0.78rem; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
    .sc-actions mat-icon { font-size: 16px; width: 16px; height: 16px; }

    .map-bg { position: fixed; inset: 0; background: rgba(15,23,42,0.75); z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .map-modal { background: #fff; width: 100%; max-width: 820px; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
    .map-head { padding: 13px 18px; background: #0f172a; color: #fff; display: flex; justify-content: space-between; align-items: center; }
    .close-btn { border: none; background: rgba(255,255,255,0.16); color: #fff; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .preview-map { width: 100%; height: 460px; }
    .map-legend { padding: 10px 16px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; gap: 18px; font-size: 0.8rem; font-weight: 600; }
    .dot-blue, .dot-amber { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: middle; }
    .dot-blue { background: #2563eb; }
    .dot-amber { background: #f59e0b; }
  `]
})
export class TrackerShortcutsPageComponent implements OnInit, OnDestroy {
  @ViewChild('previewMapEl') previewMapEl?: ElementRef<HTMLDivElement>;

  private trackingService = inject(WorkAreaTrackingService);
  private snackBar = inject(MatSnackBar);

  shortcuts = signal<any[]>([]);
  statusFilter = signal<string>('all');
  previewShortcut = signal<any>(null);
  remarksMap: Record<string, string> = {};

  private map: L.Map | null = null;

  ngOnInit(): void {
    this.loadShortcuts();
  }

  ngOnDestroy(): void {
    this.destroyMap();
  }

  loadShortcuts(): void {
    this.trackingService.listShortcuts({ status: this.statusFilter() }).subscribe({
      next: (res) => {
        if (res?.success) {
          this.shortcuts.set(res.data?.shortcuts || []);
        }
      },
      error: () => {}
    });
  }

  review(sc: any, status: 'approved' | 'rejected'): void {
    this.trackingService.reviewShortcut(sc.id, status, this.remarksMap[sc.id] || '').subscribe({
      next: (res) => {
        this.snackBar.open(res?.message || `Shortcut ${status}!`, 'OK', { duration: 2500 });
        this.loadShortcuts();
      },
      error: (err) => {
        this.snackBar.open(err?.error?.message || 'Failed to update shortcut.', 'OK', { duration: 3000 });
      }
    });
  }

  openPreviewMap(sc: any): void {
    this.previewShortcut.set(sc);
    setTimeout(() => this.initPreviewMap(sc), 60);
  }

  closePreviewMap(): void {
    this.destroyMap();
    this.previewShortcut.set(null);
  }

  private destroyMap(): void {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  private initPreviewMap(sc: any): void {
    this.destroyMap();
    if (!this.previewMapEl?.nativeElement) return;
    const centerLat = Number(sc.latitude || sc.route_lat || 18.5204);
    const centerLng = Number(sc.longitude || sc.route_lng || 73.8567);

    this.map = L.map(this.previewMapEl.nativeElement, {
      center: [centerLat, centerLng],
      zoom: 14
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(this.map);

    const bounds = L.latLngBounds([]);

    // 1. Assigned Route in Blue
    const routePts: [number, number][] = Array.isArray(sc.route_path_points)
      ? sc.route_path_points.map((p: any) => [Number(p.lat), Number(p.lng)] as [number, number]).filter((p: any) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
      : [];
    if (sc.route_type === 'path' && routePts.length >= 2) {
      routePts.forEach((p) => bounds.extend(p));
      L.polyline(routePts, { color: '#2563eb', weight: 5, opacity: 0.85 })
        .addTo(this.map)
        .bindTooltip(`Assigned Route: ${sc.route_name}`, { sticky: true });
    } else if (Number.isFinite(Number(sc.route_lat)) && Number.isFinite(Number(sc.route_lng))) {
      bounds.extend([Number(sc.route_lat), Number(sc.route_lng)]);
      L.circle([Number(sc.route_lat), Number(sc.route_lng)], {
        radius: Math.max(20, Number(sc.route_radius_m) || 250),
        color: '#2563eb',
        fillColor: '#60a5fa',
        fillOpacity: 0.18,
        weight: 2.5
      })
        .addTo(this.map)
        .bindTooltip(`Assigned Route: ${sc.route_name}`, { permanent: true, direction: 'top' });
    }

    // 2. Employee Shortcut Path or Point in Amber
    const scPts: [number, number][] = Array.isArray(sc.shortcut_path)
      ? sc.shortcut_path.map((p: any) => [Number(p.lat), Number(p.lng)] as [number, number]).filter((p: any) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
      : [];
    if (scPts.length >= 2) {
      scPts.forEach((p) => bounds.extend(p));
      L.polyline(scPts, { color: '#f59e0b', weight: 6, dashArray: '8 6', opacity: 0.95 })
        .addTo(this.map)
        .bindTooltip(`🛣️ Shortcut: ${sc.shortcut_title}`, { permanent: true, direction: 'top' });
    } else if (Number.isFinite(Number(sc.latitude)) && Number.isFinite(Number(sc.longitude))) {
      bounds.extend([Number(sc.latitude), Number(sc.longitude)]);
      L.circleMarker([Number(sc.latitude), Number(sc.longitude)], {
        radius: 10,
        color: '#fff',
        weight: 3,
        fillColor: '#f59e0b',
        fillOpacity: 1
      })
        .addTo(this.map)
        .bindTooltip(`🛣️ Shortcut: ${sc.shortcut_title}`, { permanent: true, direction: 'top' });
    }

    if (bounds.isValid()) {
      this.map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16 });
    }
    setTimeout(() => this.map?.invalidateSize(), 120);
  }
}
