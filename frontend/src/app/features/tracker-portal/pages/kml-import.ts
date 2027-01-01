import { computed, signal } from '@angular/core';
import type { RouteCatalog, RouteDefinition } from '../../attendance/services/work-area-tracking.service';
import { routeColor } from '../../attendance/pages/work-area-tracking/route-map';
import { KmlReadResult, KmlStreet, readKml } from './kml-routes';

export class KmlImport {
  readonly company = signal('');
  readonly radius = signal(20);
  readonly fileName = signal('');
  readonly reading = signal(false);
  readonly fileError = signal('');
  readonly active = signal('');
  readonly result = signal<KmlReadResult | null>(null);

  constructor(private readonly catalog: RouteCatalog) {
    if (catalog.companies.length === 1) this.company.set(catalog.companies[0].id);
  }

  readonly rows = computed(() => {
    const company = this.company();
    const existing = new Set(this.catalog.definitions
      .filter(r => r.company_id === company && (r.branch_id || null) === (this.catalog.branchId || null))
      .map(r => r.route_name.trim().toUpperCase()));
    const seen = new Set<string>();
    return (this.result()?.routes || []).map(r => {
      const name = r.name.trim();
      const key = name.toUpperCase();
      const code = /^l[0-9]+$/i.test(name) ? key : name;
      const issue = !code ? 'Enter a route code' : code.length > 255 || /[<>\x00-\x1f]/.test(code) ? 'Invalid code'
        : existing.has(key) ? 'Already in route list' : seen.has(key) ? 'Repeated in file' : '';
      seen.add(key);
      return { ...r, code, issue, displayColor: routeColor(code, r.color) };
    });
  });
  readonly available = computed(() => this.rows().filter(r => !r.issue));
  readonly selected = computed(() => this.available().filter(r => r.selected));
  readonly validDistance = computed(() => Number.isInteger(this.radius()) && this.radius() >= 20 && this.radius() <= 20000);
  readonly ready = computed(() => !!this.company() && this.validDistance() && !!this.selected().length && !this.reading());

  readonly preview = computed<RouteDefinition[]>(() => this.selected().map(r => {
    const center = r.points[Math.floor(r.points.length / 2)];
    return {
      id: r.id, route_name: r.code, route_color: r.displayColor, route_type: 'path',
      latitude: center.lat, longitude: center.lng, path_points: r.points, radius_m: this.radius(),
      company_id: this.company(), editable: false, assignmentIds: [], waypoints: []
    };
  }));

  async choose(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file || this.reading()) return;
    input.value = '';
    this.fileName.set(file.name);
    this.reading.set(true);
    this.fileError.set('');
    this.active.set('');
    this.result.set(null);
    try {
      this.result.set(await readKml(file));
    } catch (e) {
      this.fileError.set(e instanceof Error ? e.message : 'Could not open this file. Choose another KML file.');
    } finally {
      this.reading.set(false);
    }
  }

  update(id: string, change: Partial<Pick<KmlStreet, 'name' | 'selected'>>): void {
    this.result.update(data => data && ({ ...data, routes: data.routes.map(r => r.id === id ? { ...r, ...change } : r) }));
    if (!this.selected().some(r => r.id === this.active())) this.active.set('');
  }

  selectAll(selected: boolean): void {
    this.active.set('');
    this.result.update(data => data && ({ ...data, routes: data.routes.map(r => ({ ...r, selected })) }));
  }
}
