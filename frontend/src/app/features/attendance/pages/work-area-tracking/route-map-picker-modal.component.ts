import {
  Component,
  Input,
  Output,
  EventEmitter,
  AfterViewInit,
  OnDestroy,
  ElementRef,
  ViewChild,
  computed, signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import * as L from 'leaflet';
import { addRouteTiles, drawRoute, drawStreets, MappedRoute, streetLines, streetPin } from './route-map';
import { RoutePathPoint } from '../../services/work-area-tracking.service';

export interface MapPickedLocation {
  latitude: number;
  longitude: number;
  radiusM: number;
  routeType: 'circle' | 'path';
  pathPoints: RoutePathPoint[];
  suggestedName?: string;
}

@Component({
  selector: 'app-route-map-picker-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="picker-backdrop" (click)="close.emit()">
      <div class="picker-modal" (click)="$event.stopPropagation()">
        <!-- Header -->
        <div class="picker-head">
          <div class="picker-title">
            <mat-icon>{{ drawMode() === 'path' ? 'gesture' : 'add_location_alt' }}</mat-icon>
            <div>
              <h3>{{ title || 'Pick or Draw Route on Map' }}</h3>
              <small>
                @if (drawMode() === 'path') {
                  Tap corners or trace the road. Use Move to pan and zoom.
                } @else {
                  Search any area or click/drag the pin directly on the map
                }
              </small>
            </div>
          </div>
          <button type="button" class="close-btn" (click)="close.emit()">
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <!-- Mode Switch + Search + Radius/Corridor Controls -->
        <div class="picker-toolbar">
          <div class="mode-switch" *ngIf="!circleOnly">
            <button
              type="button"
              class="mode-btn"
              [class.active]="drawMode() === 'circle'"
              (click)="setDrawMode('circle')">
              <mat-icon>radio_button_checked</mat-icon>
              <span>Pin &amp; Circle</span>
            </button>
            <button
              type="button"
              class="mode-btn mode-draw"
              [class.active]="drawMode() === 'path'"
              (click)="setDrawMode('path')">
              <mat-icon>gesture</mat-icon>
              <span>Street route</span>
            </button>
          </div>

          <div class="search-wrap">
            <div class="search-input-row">
              <mat-icon class="search-ico">search</mat-icon>
              <input
                type="text"
                class="search-input"
                [(ngModel)]="searchQuery"
                (ngModelChange)="onSearchInput($event)"
                (keydown.enter)="searchPlace(true)"
                placeholder="Search area / landmark (e.g. Katraj, Kothrud, Baner)..." />
              <button type="button" class="btn-search" [disabled]="isSearching()" (click)="searchPlace(true)">
                {{ isSearching() ? '...' : 'Search' }}
              </button>
            </div>
            @if (searchResults().length > 0) {
              <div class="search-dropdown">
                @for (item of searchResults(); track item.id) {
                  <button type="button" class="search-result-item" (click)="selectSearchResult(item)">
                    <mat-icon>place</mat-icon>
                    <div>
                      <strong>{{ item.name }}</strong>
                      @if (item.subtitle) {
                        <small class="d-block text-muted">{{ item.subtitle }}</small>
                      }
                    </div>
                  </button>
                }
              </div>
            } @else if (searchNotice()) {
              <div class="search-dropdown search-empty-msg">
                <mat-icon>info</mat-icon>
                <span>{{ searchNotice() }}</span>
              </div>
            }
          </div>

          <div class="radius-control">
            <label>{{ drawMode() === 'path' ? 'Corridor' : 'Radius' }}: <b>{{ pickedRadius }}m</b></label>
            <input
              type="range"
              min="30"
              max="2000"
              step="10"
              [(ngModel)]="pickedRadius"
              (ngModelChange)="updateZoneVisuals()" />
            <input
              type="number"
              min="20"
              max="20000"
              class="rad-num-input"
              [(ngModel)]="pickedRadius"
              (ngModelChange)="updateZoneVisuals()" />
          </div>
        </div>

        <!-- Finger-Draw Sub-Toolbar -->
        @if (drawMode() === 'path') {
          <div class="draw-subbar">
            <div class="draw-subbar-left">
              <button
                type="button"
                class="sub-btn"
                [class.sub-active-pen]="penActive()"
                (click)="setPenActive(true)">
                <mat-icon>edit</mat-icon>
                <span>Draw</span>
              </button>
              <button
                type="button"
                class="sub-btn"
                [class.sub-active-pan]="!penActive()"
                (click)="setPenActive(false)">
                <mat-icon>pan_tool</mat-icon>
                <span>Move</span>
              </button>
              @if (allowBranches) {
                <button type="button" class="sub-btn" [class.sub-active-pen]="newStreet()"
                        [disabled]="!complete()" [attr.aria-pressed]="newStreet()"
                        (click)="newStreet.set(!newStreet()); setPenActive(true)">
                  <mat-icon>alt_route</mat-icon>{{ newStreet() ? 'Cancel branch' : 'Add street' }}
                </button>
              }
            </div>

            <div class="draw-subbar-right">
              <span class="pts-pill">
                <mat-icon>timeline</mat-icon>
                {{ streets().length }} {{ streets().length === 1 ? 'street' : 'streets' }} · {{ drawnLengthLabel() }}
              </span>
              <button type="button" class="sub-btn" [disabled]="drawnPoints().length === 0" (click)="undoStroke()">
                <mat-icon>undo</mat-icon> Undo
              </button>
              <button type="button" class="sub-btn sub-clear" [disabled]="drawnPoints().length === 0" (click)="clearDrawing()">
                <mat-icon>delete_sweep</mat-icon> Clear
              </button>
            </div>
          </div>
        }

        <!-- Interactive Map -->
        <div class="picker-map-wrap" [class.pen-cursor]="drawMode() === 'path' && penActive()">
          <div #mapContainer class="picker-map" [class.touch-lock]="drawMode() === 'path' && penActive()"></div>
          <div class="map-floating-hint" [class.hint-draw]="drawMode() === 'path' && penActive()">
            @if (drawMode() === 'path' && penActive()) {
              @if (newStreet()) { Tap where the next street starts }
              @else if (drawnPoints().length && !complete()) { Tap the other end of this street }
              @else { Tap corners or drag along the road }
            } @else if (drawMode() === 'path' && !penActive()) {
              Move to your area, then tap Draw
            } @else {
              👆 Click anywhere on map or drag pin to place work area center
            }
          </div>
        </div>

        <!-- Footer -->
        <div class="picker-foot">
          <div class="picked-coords-pill">
            <mat-icon>{{ drawMode() === 'path' ? 'gesture' : 'my_location' }}</mat-icon>
            @if (drawMode() === 'path') {
              <span>
                <b>Drawn Route:</b> {{ drawnPoints().length }} points ({{ drawnLengthLabel() }}) &nbsp;|&nbsp;
                <b>Corridor:</b> ±{{ pickedRadius }}m
              </span>
            } @else {
              <span>
                <b>Lat:</b> {{ pickedLat.toFixed(6) }} &nbsp;|&nbsp;
                <b>Lng:</b> {{ pickedLng.toFixed(6) }} &nbsp;|&nbsp;
                <b>Radius:</b> {{ pickedRadius }}m
              </span>
            }
          </div>
          <div class="foot-btns">
            <button type="button" class="btn-cancel" (click)="close.emit()">Cancel</button>
            <button
              type="button"
              class="btn-confirm"
              [disabled]="pickedRadius < 20 || pickedRadius > 20000 || (drawMode() === 'path' && !complete())"
              (click)="confirmPick()">
              <mat-icon>check_circle</mat-icon>
              {{ drawMode() === 'path' ? 'Use Drawn Route' : 'Use This Location' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .picker-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72);
      z-index: 10000; display: flex; align-items: center; justify-content: center; padding: 12px;
    }
    .picker-modal {
      background: #fff; width: 100%; max-width: 1020px; height: 90vh; max-height: 820px;
      border-radius: 18px; overflow: hidden; display: flex; flex-direction: column;
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.35);
    }
    .picker-head {
      padding: 13px 18px; border-bottom: 1px solid #e2e8f0;
      display: flex; justify-content: space-between; align-items: center; background: #f8fafc;
    }
    .picker-title { display: flex; align-items: center; gap: 10px; }
    .picker-title mat-icon {
      width: 38px; height: 38px; font-size: 22px; border-radius: 10px;
      background: #eef2ff; color: #4f46e5; display: flex; align-items: center; justify-content: center;
    }
    .picker-title h3 { margin: 0; font-size: 1.02rem; font-weight: 700; color: #0f172a; }
    .picker-title small { color: #64748b; font-size: 0.77rem; }
    .close-btn {
      border: none; background: #e2e8f0; width: 34px; height: 34px; border-radius: 50%;
      cursor: pointer; display: flex; align-items: center; justify-content: center; color: #334155;
    }

    .picker-toolbar {
      padding: 10px 16px; border-bottom: 1px solid #e2e8f0; display: flex; flex-wrap: wrap;
      gap: 10px; align-items: center; background: #fff; position: relative; z-index: 2500;
    }
    .mode-switch {
      display: inline-flex; background: #f1f5f9; border: 1px solid #cbd5e1;
      border-radius: 10px; padding: 3px; gap: 3px;
    }
    .mode-btn {
      border: none; background: transparent; color: #475569; padding: 6px 11px;
      border-radius: 8px; font-size: 0.78rem; font-weight: 700; cursor: pointer;
      display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;
    }
    .mode-btn mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .mode-btn.active { background: #4f46e5; color: #fff; box-shadow: 0 2px 6px rgba(79,70,229,0.28); }
    .mode-btn.mode-draw.active { background: #059669; box-shadow: 0 2px 6px rgba(5,150,105,0.3); }

    .draw-subbar {
      padding: 8px 16px; background: #ecfdf5; border-bottom: 1px solid #a7f3d0;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
      z-index: 2000;
    }
    .draw-subbar-left, .draw-subbar-right { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
    .sub-btn {
      border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 5px 11px;
      border-radius: 8px; font-size: 0.77rem; font-weight: 700; cursor: pointer;
      display: inline-flex; align-items: center; gap: 4px;
    }
    .sub-btn mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .sub-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .sub-btn.sub-active-pen { background: #059669; color: #fff; border-color: #047857; }
    .sub-btn.sub-active-pan { background: #0f172a; color: #fff; border-color: #0f172a; }
    .sub-btn.sub-clear { color: #dc2626; border-color: #fecaca; }
    .pts-pill {
      display: inline-flex; align-items: center; gap: 5px; background: #fff; color: #065f46;
      border: 1px solid #6ee7b7; padding: 4px 10px; border-radius: 20px; font-size: 0.76rem; font-weight: 700;
    }
    .pts-pill mat-icon { font-size: 15px; width: 15px; height: 15px; }

    .search-wrap { position: relative; flex: 1; min-width: 220px; }
    .search-input-row { display: flex; align-items: center; gap: 6px; position: relative; }
    .search-ico { position: absolute; left: 10px; color: #64748b; font-size: 19px; width: 19px; height: 19px; }
    .search-input {
      flex: 1; padding: 7px 10px 7px 34px; border: 1px solid #cbd5e1; border-radius: 9px;
      font-size: 0.82rem; outline: none;
    }
    .search-input:focus { border-color: #4f46e5; }
    .btn-search {
      border: none; background: #4f46e5; color: #fff; padding: 7px 13px; border-radius: 9px;
      font-weight: 600; font-size: 0.8rem; cursor: pointer; white-space: nowrap;
    }
    .search-dropdown {
      position: absolute; top: calc(100% + 4px); left: 0; right: 0; background: #fff;
      border: 1px solid #cbd5e1; border-radius: 10px; box-shadow: 0 14px 32px rgba(15, 23, 42, 0.24);
      z-index: 3000; max-height: 240px; overflow-y: auto;
    }
    .search-result-item {
      width: 100%; border: none; background: #fff; padding: 9px 12px; text-align: left;
      display: flex; align-items: flex-start; gap: 8px; cursor: pointer; font-size: 0.81rem;
      color: #1e293b; border-bottom: 1px solid #f1f5f9;
    }
    .search-result-item:hover { background: #eef2ff; }
    .search-result-item mat-icon { font-size: 18px; width: 18px; height: 18px; color: #4f46e5; flex-shrink: 0; margin-top: 2px; }
    .search-empty-msg {
      padding: 11px 14px; display: flex; align-items: center; gap: 8px;
      color: #64748b; font-size: 0.8rem;
    }
    .search-empty-msg mat-icon { font-size: 18px; width: 18px; height: 18px; color: #f59e0b; }

    .radius-control {
      display: flex; align-items: center; gap: 7px; background: #f8fafc;
      border: 1px solid #e2e8f0; padding: 5px 10px; border-radius: 10px; font-size: 0.78rem; color: #334155;
    }
    .radius-control input[type="range"] { width: 92px; accent-color: #4f46e5; }
    .rad-num-input {
      width: 62px; padding: 4px 6px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.78rem;
    }

    .picker-map-wrap { flex: 1; position: relative; min-height: 280px; z-index: 1; }
    .picker-map-wrap.pen-cursor .picker-map { cursor: crosshair !important; }
    .picker-map { width: 100%; height: 100%; }
    .picker-map.touch-lock { touch-action: none !important; user-select: none; -webkit-user-select: none; }
    .map-floating-hint {
      position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%);
      background: rgba(15, 23, 42, 0.84); color: #fff; padding: 6px 14px; border-radius: 20px;
      font-size: 0.75rem; font-weight: 600; z-index: 500; pointer-events: none; max-width: 92%; text-align: center;
    }
    .map-floating-hint.hint-draw { background: rgba(5, 150, 105, 0.92); }

    .picker-foot {
      padding: 11px 16px; border-top: 1px solid #e2e8f0; background: #f8fafc;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;
    }
    .picked-coords-pill {
      display: flex; align-items: center; gap: 6px; background: #eef2ff; color: #3730a3;
      padding: 6px 12px; border-radius: 10px; font-size: 0.79rem;
    }
    .picked-coords-pill mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .foot-btns { display: flex; gap: 8px; }
    .btn-cancel {
      border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 8px 14px;
      border-radius: 10px; font-weight: 600; cursor: pointer;
    }
    .btn-confirm {
      border: none; background: #4f46e5; color: #fff; padding: 8px 16px; border-radius: 10px;
      font-weight: 700; font-size: 0.84rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
    }
    .btn-confirm:disabled { opacity: 0.5; cursor: not-allowed; }
    @media (max-width: 640px) {
      .picker-backdrop { padding: 0; }
      .picker-modal { height: 100dvh; max-height: none; border-radius: 0; overflow-y: auto; }
      .picker-title small, .picked-coords-pill, .pts-pill, .radius-control input[type=range] { display: none; }
      .picker-head, .picker-toolbar, .draw-subbar, .picker-foot { padding: 7px 9px; gap: 6px; }
      .picker-foot { justify-content: flex-end; }
      .picker-title h3 { font-size: 14px; }
      .picker-title mat-icon { flex-shrink: 0; width: 26px; height: 26px; }
      .search-wrap { order: 3; min-width: 100%; }
      .mode-btn, .sub-btn { padding: 6px; }
      .sub-btn mat-icon, .mode-btn mat-icon { display: none; }
      .picker-map-wrap { min-height: 245px; }
      .map-floating-hint { width: max-content; }
      .map-floating-hint { font-size: 0.74rem; padding: 5px 10px; }
    }
  `]
})
export class RouteMapPickerModalComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef<HTMLDivElement>;

  @Input() title = 'Pick or Draw Route on Map';
  // Keep the next route near the last street without setting an unconfirmed GPS location.
  @Input() viewCenter: RoutePathPoint | null = null;
  @Input() initialLat: number | null = null;
  @Input() initialLng: number | null = null;
  @Input() initialRadius = 250;
  @Input() initialRouteType: 'circle' | 'path' = 'circle';
  @Input() initialPathPoints: RoutePathPoint[] = [];
  @Input() circleOnly = false;
  @Input() existingRoutes: MappedRoute[] = [];
  @Input() lineColor = '#269647';
  @Input() allowBranches = false;

  @Output() picked = new EventEmitter<MapPickedLocation>();
  @Output() close = new EventEmitter<void>();

  pickedLat = 18.5204;
  pickedLng = 73.8567;
  pickedRadius = 250;
  suggestedName = '';

  drawMode = signal<'circle' | 'path'>('circle');
  penActive = signal<boolean>(true);
  drawnPoints = signal<RoutePathPoint[]>([]);

  newStreet = signal(false);
  streets = computed(() => streetLines(this.drawnPoints()));
  complete = computed(() => this.streets().length > 0 && this.streets().every(line =>
    line.some(p => p[0] !== line[0][0] || p[1] !== line[0][1])));

  searchQuery = '';
  isSearching = signal(false);
  searchNotice = signal('');
  searchResults = signal<Array<{ id: string; name: string; subtitle: string; lat: number; lon: number }>>([]);

  private map!: L.Map;
  private marker!: L.Marker;
  private circle!: L.Circle;
  private drawnLayerGroup!: L.LayerGroup;
  private isPointerDrawing = false;
  private strokeLengths: number[] = [];
  private searchTimer: any;
  private resizeTimer?: ReturnType<typeof setTimeout>;
  private circleRadius = 250;
  private streetRadius = 20;

  // Bound DOM pointer handlers so we can cleanly detach on destroy
  private onPointerDownBound = (e: PointerEvent) => this.handlePointerDown(e);
  private onPointerMoveBound = (e: PointerEvent) => this.handlePointerMove(e);
  private onPointerUpBound = () => this.handlePointerUp();

  ngAfterViewInit(): void {
    const validInitPts = (this.initialPathPoints || [])
      .map((p) => ({ ...p, lat: Number(p.lat), lng: Number(p.lng) }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

    if (!this.circleOnly && (this.initialRouteType === 'path' || validInitPts.length >= 2)) {
      this.drawMode.set('path');
      this.drawnPoints.set(validInitPts);
      if (validInitPts.length > 0) {
        this.strokeLengths = this.streets().map(line => line.length);
      }
    } else {
      this.drawMode.set('circle');
    }

    if (validInitPts.length > 0) {
      const mid = validInitPts[Math.floor(validInitPts.length / 2)];
      this.pickedLat = this.initialLat != null && Number.isFinite(Number(this.initialLat)) ? Number(this.initialLat) : mid.lat;
      this.pickedLng = this.initialLng != null && Number.isFinite(Number(this.initialLng)) ? Number(this.initialLng) : mid.lng;
    } else {
      this.pickedLat = this.initialLat != null && Number.isFinite(Number(this.initialLat)) ? Number(this.initialLat) : 18.5204;
      this.pickedLng = this.initialLng != null && Number.isFinite(Number(this.initialLng)) ? Number(this.initialLng) : 73.8567;
    }
    this.pickedRadius = Math.max(20, Number(this.initialRadius) || 250);

    if (!this.allowBranches) this.streetRadius = this.circleRadius = this.pickedRadius;
    this.initMap();
  }

  ngOnDestroy(): void {
    clearTimeout(this.resizeTimer);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const el = this.mapContainer?.nativeElement;
    if (el) {
      el.removeEventListener('pointerdown', this.onPointerDownBound);
      window.removeEventListener('pointermove', this.onPointerMoveBound);
      window.removeEventListener('pointerup', this.onPointerUpBound);
      window.removeEventListener('pointercancel', this.onPointerUpBound);
    }
    if (this.map) {
      this.map.remove();
    }
  }

  private createPinIcon(): L.DivIcon {
    return L.divIcon({
      className: 'custom-picker-pin',
      html: `<div style="
        width: 30px; height: 30px; border-radius: 50% 50% 50% 0;
        background: #4f46e5; border: 3px solid #ffffff;
        transform: rotate(-45deg); box-shadow: 0 4px 12px rgba(79,70,229,0.5);
        display: flex; align-items: center; justify-content: center;
      "><div style="width: 9px; height: 9px; border-radius: 50%; background: #fff; transform: rotate(45deg);"></div></div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 30]
    });
  }

  private initMap(): void {
    const el = this.mapContainer.nativeElement;
    this.map = L.map(el, {
      center: [this.pickedLat, this.pickedLng],
      zoom: 14,
      zoomControl: true
    });

    addRouteTiles(this.map, !this.allowBranches);
    const reference = L.latLngBounds([]);
    for (const rt of this.existingRoutes) drawRoute(this.map, rt, reference);
    if (this.initialLat == null && this.viewCenter) {
      this.map.setView([this.viewCenter.lat, this.viewCenter.lng], 18, { animate: false });
      if (this.drawMode() === 'circle') {
        this.pickedLat = this.viewCenter.lat;
        this.pickedLng = this.viewCenter.lng;
      }
    } else if (this.initialLat == null && this.drawMode() === 'path' && reference.isValid()) {
      this.map.fitBounds(reference, { padding: [50, 50], maxZoom: 18 });
    }

    // Draggable marker + active geofence circle
    this.marker = L.marker([this.pickedLat, this.pickedLng], {
      draggable: true,
      icon: this.createPinIcon()
    }).addTo(this.map);

    this.circle = L.circle([this.pickedLat, this.pickedLng], {
      radius: this.pickedRadius,
      color: '#4f46e5',
      fillColor: '#6366f1',
      fillOpacity: 0.2,
      weight: 2.5
    }).addTo(this.map);

    this.drawnLayerGroup = L.layerGroup().addTo(this.map);

    this.marker.on('dragend', () => {
      const pos = this.marker.getLatLng();
      this.setPickedPoint(pos.lat, pos.lng, false);
    });

    this.map.on('click', (ev: L.LeafletMouseEvent) => {
      this.searchResults.set([]);
      this.searchNotice.set('');
      if (this.drawMode() === 'circle') {
        this.setPickedPoint(ev.latlng.lat, ev.latlng.lng, false);
      }
    });

    // Attach smooth freehand finger/mouse pointer listeners
    el.addEventListener('pointerdown', this.onPointerDownBound, { passive: false });
    window.addEventListener('pointermove', this.onPointerMoveBound, { passive: false });
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);

    this.syncMapInteractionMode();
    this.renderDrawnPath();

    if (this.drawMode() === 'path' && this.drawnPoints().length >= 2) {
      const bounds = L.latLngBounds(this.drawnPoints().map((p) => [p.lat, p.lng] as [number, number]));
      if (bounds.isValid()) {
        this.map.fitBounds(bounds, { padding: [45, 45], maxZoom: 19 });
      }
    }

    this.resizeTimer = setTimeout(() => this.map.invalidateSize(), 150);
  }

  setDrawMode(mode: 'circle' | 'path'): void {
    if (mode === this.drawMode()) return;
    this.drawMode.set(mode);
    if (mode === 'path') {
      this.penActive.set(true);
      this.circleRadius = this.pickedRadius;
      this.pickedRadius = this.streetRadius;
    } else {
      this.streetRadius = this.pickedRadius;
      this.pickedRadius = this.circleRadius;
      this.drawnLayerGroup.clearLayers();
      this.newStreet.set(false);
      const center = this.map.getCenter();
      this.setPickedPoint(center.lat, center.lng, false);
    }
    this.syncMapInteractionMode();
    this.updateZoneVisuals();
    requestAnimationFrame(() => this.map.invalidateSize());
  }

  setPenActive(active: boolean): void {
    this.penActive.set(active);
    this.syncMapInteractionMode();
  }

  private syncMapInteractionMode(): void {
    if (!this.map) return;
    const isDrawing = this.drawMode() === 'path' && this.penActive();
    if (isDrawing) {
      this.map.dragging.disable();
      this.map.doubleClickZoom.disable();
    } else {
      this.map.dragging.enable();
      this.map.doubleClickZoom.enable();
    }

    // Show/hide circle + pin depending on mode
    if (this.drawMode() === 'path') {
      if (this.marker && this.map.hasLayer(this.marker)) this.map.removeLayer(this.marker);
      if (this.circle && this.map.hasLayer(this.circle)) this.map.removeLayer(this.circle);
    } else {
      if (this.marker && !this.map.hasLayer(this.marker)) this.marker.addTo(this.map);
      if (this.circle && !this.map.hasLayer(this.circle)) this.circle.addTo(this.map);
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.drawMode() !== 'path' || !this.penActive() || !this.map) return;
    if (!e.isPrimary || e.button !== 0) return;
    // Ignore clicks on Leaflet zoom controls
    const target = e.target as HTMLElement | null;
    if (target && target.closest('.leaflet-control')) return;

    e.preventDefault();
    this.searchResults.set([]);
    this.searchNotice.set('');
    this.isPointerDrawing = true;

    const pt = this.pointerToLatLng(e);
    if (pt) {
      const current = [...this.drawnPoints()];
      if (this.newStreet() && current.length) pt.breakBefore = true;
      this.newStreet.set(false);
      current.push(pt);
      this.drawnPoints.set(current);
      this.strokeLengths.push(1);
      this.renderDrawnPath();
    }
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isPointerDrawing || this.drawMode() !== 'path' || !this.penActive() || !this.map) return;
    e.preventDefault();
    const pt = this.pointerToLatLng(e);
    if (!pt) return;

    const current = this.drawnPoints();
    const last = current[current.length - 1];
    if (!e.isPrimary) return;
    if (!last || this.haversineM(last.lat, last.lng, pt.lat, pt.lng) >= 3) {
      const next = [...current, pt];
      this.drawnPoints.set(next);
      if (this.strokeLengths.length > 0) {
        this.strokeLengths[this.strokeLengths.length - 1] += 1;
      }
      this.renderDrawnPath();
    }
  }

  private handlePointerUp(): void {
    if (!this.isPointerDrawing) return;
    this.isPointerDrawing = false;
    const pts = this.drawnPoints();
    if (pts.length > 0) {
      const mid = pts[Math.floor(pts.length / 2)];
      this.pickedLat = Number(mid.lat.toFixed(7));
      this.pickedLng = Number(mid.lng.toFixed(7));
    }
  }

  private pointerToLatLng(e: PointerEvent): RoutePathPoint | null {
    if (!this.map) return null;
    const rect = this.mapContainer.nativeElement.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
    const ll = this.map.containerPointToLatLng(L.point(x, y));
    return {
      lat: Number(ll.lat.toFixed(7)),
      lng: Number(ll.lng.toFixed(7))
    };
  }

  undoStroke(): void {
    this.newStreet.set(false);
    const pts = [...this.drawnPoints()];
    if (pts.length === 0) return;
    const removeCount = this.strokeLengths.pop() || Math.min(pts.length, 5);
    pts.splice(Math.max(0, pts.length - removeCount));
    this.drawnPoints.set(pts);
    this.renderDrawnPath();
  }

  clearDrawing(): void {
    this.newStreet.set(false);
    this.drawnPoints.set([]);
    this.strokeLengths = [];
    this.renderDrawnPath();
  }

  private renderDrawnPath(): void {
    if (!this.drawnLayerGroup) return;
    this.drawnLayerGroup.clearLayers();

    const pts = this.drawnPoints();
    if (pts.length === 0) return;

    const lines = this.streets();
    drawStreets(this.drawnLayerGroup, lines, this.lineColor);
    const active = lines[lines.length - 1];
    for (const point of [active[0], active[active.length - 1]]) {
      L.circleMarker(point, { radius: 5, color: '#fff', weight: 2, fillColor: this.lineColor, fillOpacity: 1, interactive: false })
        .addTo(this.drawnLayerGroup);
    }
  }

  drawnLengthLabel(): string {
    const pts = this.drawnPoints();
    if (pts.length < 2) return '0 m';
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i + 1].breakBefore) continue;
      total += this.haversineM(pts[i].lat, pts[i].lng, pts[i + 1].lat, pts[i + 1].lng);
    }
    return total >= 1000 ? `${(total / 1000).toFixed(2)} km` : `${Math.round(total)} m`;
  }

  private haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (d: number) => (d * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  private setPickedPoint(lat: number, lng: number, panToPoint = true): void {
    this.pickedLat = Number(lat.toFixed(7));
    this.pickedLng = Number(lng.toFixed(7));
    if (this.marker) this.marker.setLatLng([this.pickedLat, this.pickedLng]);
    if (this.circle) this.circle.setLatLng([this.pickedLat, this.pickedLng]);
    if (panToPoint && this.map) {
      this.map.setView([this.pickedLat, this.pickedLng], Math.max(this.map.getZoom(), 15));
    }
  }

  updateZoneVisuals(): void {
    const r = Math.max(20, Number(this.pickedRadius) || 250);
    if (this.circle) {
      this.circle.setRadius(r);
    }
    if (this.drawMode() === 'path') this.renderDrawnPath();
  }

  onSearchInput(val: string): void {
    this.searchNotice.set('');
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const trimmed = (val || '').trim();
    if (trimmed.length < 3) {
      this.searchResults.set([]);
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searchPlace(false);
    }, 400);
  }

  async searchPlace(explicitSubmit = false): Promise<void> {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const q = this.searchQuery.trim();
    if (!q) return;

    const coordMatch = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        this.setPickedPoint(lat, lng, true);
        this.searchResults.set([]);
        this.searchNotice.set('');
        return;
      }
    }

    this.isSearching.set(true);
    this.searchNotice.set('');

    try {
      let items: Array<{ id: string; name: string; subtitle: string; lat: number; lon: number; isIndia?: boolean }> = [];

      try {
        const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${this.pickedLat}&lon=${this.pickedLng}&lang=en&limit=8`;
        const resp = await fetch(photonUrl);
        if (resp.ok) {
          const data = await resp.json();
          const features = Array.isArray(data?.features) ? data.features : [];
          items = features
            .map((f: any, idx: number) => {
              const coords = f?.geometry?.coordinates || [];
              const lon = Number(coords[0]);
              const lat = Number(coords[1]);
              const p = f?.properties || {};
              const name = p.name || p.street || p.city || p.district || q;
              const parts = [p.street, p.district, p.city || p.county, p.state, p.country]
                .filter((v, i, arr) => v && v !== name && arr.indexOf(v) === i);
              return {
                id: `ph-${p.osm_id || idx}-${lat.toFixed(4)}`,
                name,
                subtitle: parts.join(', '),
                lat,
                lon,
                isIndia: p.countrycode === 'IN' || /india/i.test(p.country || '')
              };
            })
            .filter((it: any) => Number.isFinite(it.lat) && Number.isFinite(it.lon));

          items.sort((a, b) => {
            if (a.isIndia !== b.isIndia) return a.isIndia ? -1 : 1;
            const dA = Math.hypot(a.lat - this.pickedLat, a.lon - this.pickedLng);
            const dB = Math.hypot(b.lat - this.pickedLat, b.lon - this.pickedLng);
            return dA - dB;
          });
        }
      } catch {
        // fall through
      }

      if (items.length === 0) {
        try {
          const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&countrycodes=in&limit=6&addressdetails=1`;
          const resp = await fetch(nomUrl);
          if (resp.ok) {
            const data = await resp.json();
            if (Array.isArray(data)) {
              items = data.map((d: any, idx: number) => {
                const full = String(d.display_name || '');
                const [first, ...rest] = full.split(',');
                return {
                  id: `nom-${d.place_id || idx}`,
                  name: (first || q).trim(),
                  subtitle: rest.join(',').trim(),
                  lat: Number(d.lat),
                  lon: Number(d.lon)
                };
              }).filter((it) => Number.isFinite(it.lat) && Number.isFinite(it.lon));
            }
          }
        } catch {
          // ignore
        }
      }

      this.searchResults.set(items.slice(0, 6));

      if (items.length === 0 && explicitSubmit) {
        this.searchNotice.set(`No location found for "${q}". Try adding city name (e.g. "Katraj Pune").`);
      } else if (items.length > 0 && explicitSubmit) {
        this.setPickedPoint(items[0].lat, items[0].lon, true);
        this.suggestedName = items[0].name;
      }
    } finally {
      this.isSearching.set(false);
    }
  }

  selectSearchResult(item: { name: string; subtitle: string; lat: number; lon: number }): void {
    if (Number.isFinite(item.lat) && Number.isFinite(item.lon)) {
      this.suggestedName = item.name;
      this.searchQuery = item.subtitle ? `${item.name}, ${item.subtitle}` : item.name;
      this.setPickedPoint(item.lat, item.lon, true);
      this.searchResults.set([]);
      this.searchNotice.set('');
    }
  }

  confirmPick(): void {
    if (!Number.isFinite(this.pickedRadius) || this.pickedRadius < 20 || this.pickedRadius > 20000) return;
    const mode = this.drawMode();
    const pts = mode === 'path' ? this.drawnPoints() : [];
    let lat = this.pickedLat;
    let lng = this.pickedLng;
    if (mode === 'path') {
      if (!this.complete()) return;
      [lat, lng] = streetPin(this.streets());
    }

    this.picked.emit({
      latitude: Number(lat.toFixed(7)),
      longitude: Number(lng.toFixed(7)),
      radiusM: Math.max(20, Number(this.pickedRadius) || 250),
      routeType: mode === 'path' && pts.length >= 2 ? 'path' : 'circle',
      pathPoints: mode === 'path' && pts.length >= 2 ? pts : [],
      suggestedName: this.suggestedName || undefined
    });
  }
}
