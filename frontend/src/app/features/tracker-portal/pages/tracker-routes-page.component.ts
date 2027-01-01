import { Component, OnInit, computed, inject, output, signal, ViewChild, ElementRef, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { A11yModule } from '@angular/cdk/a11y';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { firstValueFrom, forkJoin } from 'rxjs';
import {
  WorkAreaTrackingService, AssignedWorkAreaRoute, RouteCatalog, RouteDefinition, RouteInput
} from '../../attendance/services/work-area-tracking.service';
import { FaceRecognitionService } from '../../../core/services/face-recognition.service';
import { RouteMapPickerModalComponent, MapPickedLocation } from '../../attendance/pages/work-area-tracking/route-map-picker-modal.component';
import { RouteOverviewComponent } from '../../attendance/pages/work-area-tracking/route-overview.component';
import { routeColor, ROUTE_COLORS } from '../../attendance/pages/work-area-tracking/route-map';
import { KmlImport } from './kml-import';

interface Employee {
  id: string;
  working?: boolean;
  company_id: string;
  branch_id?: string;
  employee_code: string;
  full_name: string;
  branch_name?: string;
  department_name?: string;
}

type Row = RouteDefinition & {
  assigned: AssignedWorkAreaRoute[];
  company: string;
  color: string;
  detail: string;
  search: string;
};

@Component({
  selector: 'app-tracker-routes-page',
  standalone: true,
  imports: [FormsModule, RouterLink, A11yModule, MatIconModule, MatSnackBarModule, RouteMapPickerModalComponent, RouteOverviewComponent],
  templateUrl: './tracker-routes-page.component.html',
  styleUrl: './tracker-routes-page.component.scss'
})
export class TrackerRoutesPageComponent implements OnInit {
  private api = inject(WorkAreaTrackingService);
  private gps = inject(FaceRecognitionService);
  private snack = inject(MatSnackBar);
  @ViewChild(RouteOverviewComponent) overview?: RouteOverviewComponent;
  @ViewChild('routeList') list?: ElementRef<HTMLElement>;
  @ViewChild('mapPanel') mapPanel?: ElementRef<HTMLElement>;
  readonly routesLoaded = output<AssignedWorkAreaRoute[]>();
  readonly palette = ROUTE_COLORS;
  readonly colorFor = routeColor;
  readonly catalog = signal<RouteCatalog | null>(null);
  readonly employees = signal<Employee[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly search = signal('');
  readonly filter = signal<'all' | 'assigned' | 'open'>('all');
  readonly activeId = signal('');
  readonly checked = signal<string[]>([]);
  readonly assigning = signal<Row[]>([]);
  readonly deleting = signal<Row | null>(null);
  readonly employeeSearch = signal('');
  readonly workingOnly = signal(false);
  readonly newRouteId = signal('');
  private readonly workerId = inject(ActivatedRoute).snapshot.queryParamMap.get('worker');
  readonly worker = computed(() => this.catalog()?.admin ? this.employees().find(e => e.id === this.workerId) : undefined);
  readonly workerRoutes = computed(() => {
    const person = this.worker();
    return person ? this.rows().flatMap(row => row.assigned.filter(a => a.employee_id === person.id).map(a => ({row,a}))) : [];
  });
  readonly workerOptions = computed(() => {
    const person = this.worker();
    const assigned = new Set(this.workerRoutes().map(x => x.row.id));
    return person ? this.rows().filter(row => row.company_id === person.company_id &&
      (!row.branch_id || person.branch_id === row.branch_id) && !assigned.has(row.id)) : [];
  });
  readonly employeeIds = signal<string[]>([]);
  readonly draft = signal<RouteInput | null>(null);
  readonly upload = signal<KmlImport | null>(null);
  readonly picker = signal<{ index: number; initial: RouteInput } | null>(null);
  editing?: Row;
  locating = signal(false);

  readonly rows = computed<Row[]>(() => {
    const data = this.catalog();
    if (!data) return [];
    const assignments = new Map(data.assignments.map(a => [a.id, a]));
    const companies = new Map(data.companies.map(c => [c.id, c.name]));
    return data.definitions.map(r => {
      const assigned = r.assignmentIds.map(id => assignments.get(id)).filter((x): x is AssignedWorkAreaRoute => !!x);
      const company = companies.get(r.company_id) || '';
      const n = 1 + (r.path_points || []).filter(p => p.breakBefore).length;
      const detail = r.route_type === 'path' ? n + (n === 1 ? ' street' : ' streets') : r.radius_m + ' m circle';
      const search = [r.route_name, r.description, r.branch_name, company,
        ...assigned.flatMap(a => [a.employee_name, a.employee_code])].join(' ').toLowerCase();
      return { ...r, assigned, company, detail, search, color: routeColor(r.route_name, r.route_color) };
    }).sort((a, b) => a.route_name.localeCompare(b.route_name, 'en', { numeric: true, sensitivity: 'base' }));
  });
  readonly assignedCount = computed(() => this.rows().filter(r => r.assigned.length).length);
  readonly visible = computed(() => {
    const text = this.search().trim().toLowerCase();
    const mode = this.filter();
    return this.rows().filter(r => r.search.includes(text) &&
      (mode === 'all' || (mode === 'assigned') === !!r.assigned.length));
  });
  readonly active = computed(() => this.visible().find(r => r.id === this.activeId()));
  readonly chosen = computed(() => {
    const ids = new Set(this.checked());
    return this.rows().filter(r => ids.has(r.id));
  });
  readonly viewCenter = signal<{ lat: number; lng: number } | null>(null);
  readonly references = computed(() => {
    const state = this.picker();
    if (!state) return [];
    return this.rows().filter(r => r.id !== this.editing?.id && r.company_id === state.initial.companyId);
  });
  readonly candidates = computed(() => {
    const routes = this.assigning();
    const text = this.employeeSearch().trim().toLowerCase();
    return this.employees().filter(e => (!this.workingOnly() || e.working) && routes.every(r => r.company_id === e.company_id && (!r.branch_id || r.branch_id === e.branch_id)) &&
      [e.full_name, e.employee_code, e.branch_name, e.department_name].join(' ').toLowerCase().includes(text));
  });
  readonly alreadyAssigned = computed(() => {
    const routes = this.assigning();
    return new Set((routes[0]?.assigned || []).filter(a =>
      routes.every(r => r.assigned.some(x => x.employee_id === a.employee_id))).map(a => a.employee_id));
  });

  ngOnInit(): void { void this.load(); }

  async load(focusId = this.activeId()): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const { catalog, people } = await firstValueFrom(forkJoin({
        catalog: this.api.routeCatalog(), people: this.api.listTrackingEmployees()
      }));
      this.catalog.set(catalog.data);
      this.newRouteId.set('');
      this.employees.set(people.data.employees);
      this.routesLoaded.emit(catalog.data.assignments);
      this.checked.set([]);
      this.activeId.set(this.visible().some(r => r.id === focusId) ? focusId : '');
      if (this.activeId()) this.scrollToRow(this.activeId());
    } catch (err: any) {
      this.loadError.set(err.error?.message || 'Could not load routes. Refresh to try again.');
    } finally {
      this.loading.set(false);
    }
  }

  changeFilter(value: 'all' | 'assigned' | 'open'): void {
    this.filter.set(value);
    this.activeId.set('');
  }

  showAll(): void {
    this.search.set('');
    this.changeFilter('all');
    this.overview?.focus();
  }

  private scrollToRow(id: string): void {
    requestAnimationFrame(() => {
      const container = this.list?.nativeElement;
      const row = container?.querySelector<HTMLElement>('[data-route="' + id + '"]');
      if (!container || !row) return;
      const frame = container.getBoundingClientRect();
      const box = row.getBoundingClientRect();
      if (box.top < frame.top || box.bottom > frame.bottom) container.scrollTop += box.top - frame.top;
    });
  }

  focus(id: string, fromMap = false): void {
    if (id === this.activeId()) this.overview?.focus();
    this.activeId.set(id);
    this.scrollToRow(id);
    if (!fromMap && window.innerWidth < 900) this.mapPanel?.nativeElement.scrollIntoView({ block: 'nearest' });
  }

  toggle(id: string, employee = false): void {
    const ids = employee ? this.employeeIds : this.checked;
    ids.update(values => values.includes(id) ? values.filter(v => v !== id) : [...values, id]);
  }

  openUpload(): void {
    const catalog = this.catalog();
    if (!catalog?.admin || this.saving() || this.loading()) return;
    this.error.set('');
    this.upload.set(new KmlImport(catalog));
  }

  importRoutes(upload: KmlImport): void {
    if (!upload.ready() || this.upload() !== upload) return;
    const routes = upload.selected().map(r => ({
      routeName: r.code, routeColor: r.displayColor, pathPoints: r.points
    }));
    void this.change(async () => {
      const result = await firstValueFrom(this.api.importDefinitions(upload.company(), upload.radius(), routes));
      const n = result.data.routeIds.length;
      return { id: '', message: n + (n === 1 ? ' route imported' : ' routes imported') + ' · Ready to assign' };
    });
  }

  openEditor(row?: Row, copy = false): void {
    this.editing = copy ? undefined : row;
    this.viewCenter.set(null);
    this.error.set('');
    const companies = this.catalog()?.companies || [];
    this.draft.set({
      companyId: row?.company_id || (companies.length === 1 ? companies[0].id : ''),
      routeName: copy ? '' : row?.route_name || '', routeColor: copy ? '' : row?.color || '',
      routeType: row?.route_type || 'path', description: row?.description || '',
      latitude: row ? Number(row.latitude) : null, longitude: row ? Number(row.longitude) : null,
      radiusM: row ? Number(row.radius_m) : 20, coverageMode: row?.coverage_mode || 'on_route',
      pathPoints: row?.path_points?.map(p => ({ ...p })) || [],
      waypoints: row?.waypoints?.map(w => ({ ...w })) || []
    });
  }

  @HostListener('document:keydown.escape')
  close(): void {
    if (this.saving()) return;
    if (this.picker()) { this.picker.set(null); return; }
    this.upload.set(null);
    this.draft.set(null);
    this.deleting.set(null);
    this.assigning.set([]);
    this.error.set('');
  }

  draw(d: RouteInput, index = -1): void {
    if (!d.companyId) { this.error.set('Choose a company first.'); return; }
    this.error.set('');
    const stop = d.waypoints[index];
    const initial = index < 0 ? d : { ...d, latitude: stop?.latitude ?? d.latitude, longitude: stop?.longitude ?? d.longitude,
      radiusM: stop?.radius_m || 50, pathPoints: [], routeType: 'circle' as const };
    this.picker.set({ index, initial });
  }

  picked(location: MapPickedLocation): void {
    const d = this.draft(), state = this.picker();
    if (!d || !state) return;
    if (state.index >= 0) {
      const i = state.index;
      d.waypoints[i] = { name: d.waypoints[i]?.name || location.suggestedName || 'Stop ' + (i + 1),
        latitude: location.latitude, longitude: location.longitude, radius_m: location.radiusM };
    } else {
      const { latitude, longitude, radiusM, routeType, pathPoints } = location;
      Object.assign(d, { latitude, longitude, radiusM, routeType, pathPoints });
      if (routeType === 'path') d.coverageMode = 'on_route';
    }
    this.draft.set({ ...d });
    this.picker.set(null);
  }

  async gpsCircle(d: RouteInput): Promise<void> {
    this.locating.set(true);
    this.error.set('');
    try {
      const pos = await this.gps.getCurrentPosition(true, false);
      if (this.draft() === d) this.draft.set({ ...d, latitude: pos.latitude, longitude: pos.longitude,
        radiusM: d.routeType === 'circle' ? d.radiusM : 250, routeType: 'circle', pathPoints: [] });
    } catch {
      if (this.draft() === d) this.error.set('GPS unavailable. Select a point on the map instead.');
    } finally {
      this.locating.set(false);
    }
  }

  async save(d: RouteInput, another = false): Promise<void> {
    const code = d.routeName.trim();
    const name = /^l[0-9]+$/i.test(code) ? code.toUpperCase() : code;
    if (!name || !d.companyId) { this.error.set('Enter a route code and choose a company.'); return; }
    if (d.latitude == null || d.longitude == null || (d.routeType === 'path' && d.pathPoints.length < 2)) {
      this.error.set('Draw the streets or choose a circle on the map.'); return;
    }
    if (!Number.isFinite(d.latitude) || !Number.isFinite(d.longitude) || Math.abs(d.latitude) > 90 || Math.abs(d.longitude) > 180) {
      this.error.set('Choose a valid location on the map.'); return;
    }
    if (d.radiusM > 20000) { this.error.set('The maximum GPS distance is 20,000 m.'); return; }
    if (!Number.isInteger(d.radiusM) || d.radiusM < 20 || d.waypoints.some(w => !w.name.trim() || !Number.isInteger(w.radius_m) || w.radius_m < 20)) {
      this.error.set('Name each stop and use whole meters of at least 20 for GPS distances.'); return;
    }
    const branch = this.editing ? this.editing.branch_id : this.catalog()?.branchId;
    if (this.rows().some(r => r.id !== this.editing?.id && r.company_id === d.companyId &&
        (r.branch_id || null) === (branch || null) && r.route_name.trim().toUpperCase() === name.toUpperCase())) {
      this.error.set('This code already exists. Select that route to assign it.'); return;
    }
    await this.change(async () => {
      const res = await firstValueFrom(this.api.saveDefinition(this.editing?.id, {
        ...d, routeName: name, routeColor: routeColor(name, d.routeColor)
      }));
      return { id: res.data.id, message: name + ' saved' };
    });
    if (another && !this.draft() && !this.loadError()) {
      this.openEditor();
      this.viewCenter.set({ lat: d.latitude, lng: d.longitude });
      this.draft.update(next => next && ({ ...next, companyId: d.companyId }));
    }
  }

  assignToWorker(routeId: string): void {
    const person = this.worker();
    const row = this.workerOptions().find(r => r.id === routeId);
    if (!person || !row) return;
    void this.change(async () => {
      const result = await firstValueFrom(this.api.assignDefinitions([row.id], [person.id]));
      return {id:result.data.routeIds[0],message:row.route_name+' assigned to '+person.full_name};
    });
  }

  startAssignment(rows: Row[]): void {
    this.workingOnly.set(false);
    this.error.set('');
    this.employeeIds.set([]);
    this.employeeSearch.set('');
    this.assigning.set(rows);
  }

  assign(): void {
    const ids = this.assigning().map(r => r.id);
    const people = this.employeeIds();
    if (!ids.length || !people.length) return;
    void this.change(async () => {
      const res = await firstValueFrom(this.api.assignDefinitions(ids, people));
      const count = res.data.added;
      return { id: res.data.routeIds[0], message: count ? count + (count === 1 ? ' assignment saved' : ' assignments saved') : 'Already assigned' };
    });
  }

  unassign(row: Row, a: AssignedWorkAreaRoute): void {
    const isLast = !this.catalog()?.assignments.some(x=>x.employee_id===a.employee_id && x.id!==a.id);
    const note = a.working && isLast
      ? 'This is the last route. The shift will stay open. Time without a route requires review.'
      : 'The route stays on the map. Any current shift will continue.';
    if (!confirm('Remove ' + row.route_name + ' from ' + a.employee_name + '? ' + note)) return;
    void this.change(async () => {
      const res = await firstValueFrom(this.api.unassignRoute(row.id, a.id));
      return { id: res.data.id, message: 'Assignment removed' };
    });
  }

  openDelete(row: Row): void {
    if (!row.editable || row.assigned.length || this.saving() || this.loading()) return;
    this.error.set('');
    this.deleting.set(row);
  }

  async confirmDelete(input: HTMLInputElement): Promise<void> {
    const row = this.deleting();
    if (!row || this.saving() || this.loading()) return;
    if (!input.value) {
      this.error.set('Enter your admin password.');
      input.focus();
      return;
    }
    const request = this.api.deleteDefinition(row.id, input.value);
    input.value = '';
    await this.change(async () => {
      await firstValueFrom(request);
      return { id: '', message: 'Route ' + row.route_name + ' deleted' };
    });
    if (this.deleting()) input.focus();
  }

  resetPhone(a: AssignedWorkAreaRoute): void {
    if (!confirm('Reset the registered phone for ' + a.employee_name + '?')) return;
    void this.change(async () => {
      await firstValueFrom(this.api.resetEmployeeDevice(a.employee_id));
      return { id: this.activeId(), message: 'Phone reset' };
    });
  }

  private async change(action: () => Promise<{ id: string; message: string }>): Promise<void> {
    if (this.saving() || this.loading()) return;
    this.error.set('');
    this.saving.set(true);
    try {
      const result = await action();
      this.deleting.set(null);
      this.upload.set(null);
      this.assigning.set([]);
      this.draft.set(null);
      this.search.set('');
      this.filter.set('all');
      this.snack.open(result.message, 'OK', { duration: 3000 });
      await this.load(result.id);
    } catch (e: any) {
      const message = e.error?.message || (this.deleting()
        ? 'Could not confirm deletion. Refresh the route list before trying again.'
        : 'Could not save. Please try again.');
      if (this.deleting() || this.draft() || this.assigning().length || this.upload()) this.error.set(message);
      else this.snack.open(message, 'OK', { duration: 5000 });
    } finally {
      this.saving.set(false);
    }
  }
}
