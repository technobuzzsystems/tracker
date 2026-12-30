import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild, output } from '@angular/core';
import * as L from 'leaflet';
import type { RouteDefinition } from '../../services/work-area-tracking.service';
import { addRouteTiles, drawRoute } from './route-map';

@Component({
  selector: 'app-route-overview',
  standalone: true,
  template: `<div #canvas aria-label="Route map" class="canvas"></div>`,
  styles: [`
    :host { display: block; height: 100%; min-width: 0; }
    .canvas { height: 100%; isolation: isolate; background: #e3eae9; }
  `]
})
export class RouteOverviewComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('canvas') canvas!: ElementRef<HTMLDivElement>;
  @Input() routes: RouteDefinition[] = [];
  @Input() activeId = '';
  readonly picked = output<string>();
  private map?: L.Map;
  private layer = L.layerGroup();
  private observer?: ResizeObserver;
  private all = L.latLngBounds([]);
  private drawings = new Map<string, NonNullable<ReturnType<typeof drawRoute>>>();

  ngAfterViewInit(): void {
    this.map = L.map(this.canvas.nativeElement, { center: [18.5204, 73.8567], zoom: 14, scrollWheelZoom: false, preferCanvas: true });
    addRouteTiles(this.map, false);
    this.layer.addTo(this.map);
    this.map.on('zoomend moveend', () => this.layoutLabels());
    this.redraw();
    this.observer = new ResizeObserver(() => {
      this.map?.invalidateSize();
      this.layoutLabels();
    });
    this.observer.observe(this.canvas.nativeElement);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['routes']) this.redraw();
    else if (changes['activeId']) this.focus();
  }

  private redraw(): void {
    if (!this.map) return;
    this.layer.clearLayers();
    this.drawings.clear();
    this.all = L.latLngBounds([]);
    for (const route of this.routes) {
      const item = drawRoute(this.layer, route, this.all, () => this.picked.emit(route.id));
      if (item) this.drawings.set(route.id, item);
    }
    this.focus();
  }

  focus(): void {
    if (!this.map) return;
    const active = this.drawings.get(this.activeId);
    const bounds = active?.shape.getBounds() || this.all;
    if (bounds.isValid()) {
      this.map.fitBounds(bounds, { paddingTopLeft: [38, 70], paddingBottomRight: [38, 34], maxZoom: 19, animate: false });
    }
    active?.shape.bringToFront();
    this.layoutLabels();
  }

  // Give the selected pin priority. Keep the street lines visible at every zoom level.
  private layoutLabels(): void {
    const map = this.map;
    if (!map || !map.getZoom()) return;
    const cells = new Set<string>();
    const active = this.drawings.get(this.activeId);
    const place = (item: NonNullable<ReturnType<typeof drawRoute>>) => {
      const el = item.marker.getElement();
      if (!el) return;
      const point = map.latLngToContainerPoint(item.position);
      const cell = Math.floor(point.x / 54) + ',' + Math.floor(point.y / 56);
      el.style.display = item !== active && cells.has(cell) ? 'none' : '';
      cells.add(cell);
      item.marker.setZIndexOffset(item === active ? 500 : -500);
    };
    if (active) place(active);
    for (const item of this.drawings.values()) if (item !== active) place(item);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.map?.remove();
  }
}
