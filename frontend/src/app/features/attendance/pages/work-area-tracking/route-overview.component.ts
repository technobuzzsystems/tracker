import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild, signal } from '@angular/core';
import * as L from 'leaflet';
import type { AssignedWorkAreaRoute } from '../../services/work-area-tracking.service';
import { addRouteTiles, drawRoute, routeColor } from './route-map';

@Component({
  selector: 'app-route-overview',
  standalone: true,
  template: `
    <div #canvas class="canvas" aria-label="Assigned route map"></div>
    <div class="legend">
      <button type="button" (click)="focus()" [attr.aria-pressed]="!selected()">Show all</button>
      @for (r of visible(); track r.id) {
        <button type="button" (click)="focus(r.id)" [attr.aria-pressed]="selected() === r.id" [title]="r.employee_name || r.route_name">
          <i [style.background]="color(r.route_name, r.route_color)"></i>{{ r.route_name }}
        </button>
      }
    </div>
  `,
  styles: [`
    .canvas { height: clamp(320px, 47vh, 600px); border-radius: 12px; isolation: isolate; }
    .legend { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 0; max-height: 110px; overflow: auto; margin-bottom: 8px; }
    button { cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 6px 11px; font-size: 13px; font-weight: 600; color: #334155; background: white; border: 1px solid #cbd5e1; border-radius: 14px; overflow-wrap: anywhere; }
    button[aria-pressed=true] { background: #172036; color: white; border-color: #172036; }
    i { width: 12px; height: 12px; border: 1px solid #0003; border-radius: 50%; flex-shrink: 0; }
  `]
})
export class RouteOverviewComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('canvas') canvas!: ElementRef<HTMLDivElement>;
  @Input() routes: AssignedWorkAreaRoute[] = [];
  readonly color = routeColor;
  readonly visible = signal<AssignedWorkAreaRoute[]>([]);
  readonly selected = signal('');
  private map?: L.Map;
  private layer = L.layerGroup();
  private observer?: ResizeObserver;
  private bounds = new Map<string, L.LatLngBounds>();

  ngAfterViewInit(): void {
    this.map = L.map(this.canvas.nativeElement, { scrollWheelZoom: false });
    addRouteTiles(this.map);
    this.layer.addTo(this.map);
    this.redraw();
    this.observer = new ResizeObserver(() => this.map?.invalidateSize());
    this.observer.observe(this.canvas.nativeElement);
  }

  ngOnChanges(): void {
    const unique = new Map<string, AssignedWorkAreaRoute>();
    for (const route of this.routes) {
      if (route.is_active === false) continue;
      const key = JSON.stringify([route.route_name, route.route_color, route.latitude, route.longitude, route.radius_m, route.path_points]);
      if (!unique.has(key)) unique.set(key, route);
    }
    this.visible.set([...unique.values()]);
    this.redraw();
  }

  private redraw(): void {
    if (!this.map) return;
    this.layer.clearLayers();
    this.bounds.clear();
    const all = L.latLngBounds([]);
    for (const route of this.visible()) {
      const drawn = drawRoute(this.layer, route, all);
      if (!drawn) continue;
      this.bounds.set(route.id, drawn.shape.getBounds());
      drawn.shape.on('click', () => this.focus(route.id));
    }
    this.bounds.set('', all);
    this.focus();
  }

  focus(id = ''): void {
    this.selected.set(id);
    const bounds = this.bounds.get(id);
    if (bounds?.isValid()) this.map?.fitBounds(bounds, { paddingTopLeft: [36, 65], paddingBottomRight: [36, 32], maxZoom: 19, animate: false });
    else this.map?.setView([18.5204, 73.8567], 14);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.map?.remove();
  }
}
