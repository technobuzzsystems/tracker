import { TestBed } from '@angular/core/testing';
import * as L from 'leaflet';
import { expect, it, vi } from 'vitest';
import { WorkAreaTrackingService } from '../../services/work-area-tracking.service';
import { MovementHistoryComponent } from './movement-history.component';
import { coords, type Point } from './route-replay';

it('switches the replay pose at recorded exits and returns, including the final reading', () => {
  TestBed.configureTestingModule({
    imports: [MovementHistoryComponent],
    providers: [{ provide: WorkAreaTrackingService, useValue: {} }]
  });
  const container = document.createElement('div');
  Object.defineProperties(container, { clientWidth: { value: 1000 }, clientHeight: { value: 600 } });
  const map = L.map(container, { zoomAnimation: false }).setView([18, 73.002], 16);
  const fixture = TestBed.createComponent(MovementHistoryComponent);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  try {
    const trail: Point[] = [false, true, true, false, true].map((outside, i) => {
      const time = new Date(i * 30000).toISOString();
      return {
        latitude: 18, longitude: 73 + i / 1000, accuracy: 8,
        state: outside ? 'outside' : 'inside', is_outside: outside,
        recorded_at: time, until: time, gap: i === 2 ? 'GPS gap' : '', gap_seconds: i === 2 ? 30 : 0
      };
    });
    fixture.componentRef.setInput('map', map);
    fixture.componentRef.setInput('data', {
      trail, raw_trail: trail, total_walked_m: 300, tracked_seconds: 90,
      confirmed_outside_seconds: 0, gap_count: 1, stop_count: 0
    });
    fixture.detectChanges();
    for (const [seconds, resting] of [[15, false], [30, true], [45, true], [90, false], [120, true], [0, false]] as const) {
      fixture.componentInstance.seek(seconds * 1000);
      expect(container.querySelector<SVGGElement>('[data-resting]')?.style.display).toBe(resting ? '' : 'none');
      expect(container.querySelector<SVGGElement>('[data-body]')?.style.display).toBe(resting ? 'none' : '');
      expect(container.querySelector<SVGGElement>('[data-tea]')?.style.display).toBe('none');
    }

    // A break takes priority over the outside pose, only for the recorded interval.
    const history = fixture.componentInstance.history()!;
    fixture.componentRef.setInput('data', {
      ...history,
      trail: trail.map((p, i) => i === 2 ? { ...p, gap: 'Break' } : p),
      break_periods: [{ started_at: new Date(35000).toISOString(), ended_at: new Date(55000).toISOString() }]
    });
    fixture.detectChanges();
    for (const [seconds, tea] of [[34, false], [35, true], [54, true], [55, false], [40, true]] as const) {
      fixture.componentInstance.seek(seconds * 1000);
      expect(container.querySelector<SVGGElement>('[data-tea]')?.style.display).toBe(tea ? '' : 'none');
      expect(container.querySelector<SVGGElement>('[data-resting]')?.style.display).toBe(tea ? 'none' : '');
      expect(fixture.componentInstance.status() === 'On break').toBe(tea);
    }
  } finally {
    vi.unstubAllGlobals();
    fixture.destroy();
    map.remove();
  }
});

it('renders an uninterrupted Leaflet line for a route with consecutive gaps', () => {
  TestBed.configureTestingModule({
    imports: [MovementHistoryComponent],
    providers: [{ provide: WorkAreaTrackingService, useValue: {} }]
  });
  const container = document.createElement('div');
  Object.defineProperties(container, { clientWidth: { value: 1000 }, clientHeight: { value: 600 } });
  const map = L.map(container, { zoomAnimation: false }).setView([18, 73.002], 16);
  const fixture = TestBed.createComponent(MovementHistoryComponent);
  try {
    const trail: Point[] = ['', '', 'GPS gap', 'Too fast for walking', ''].map((gap, i) => {
      const time = new Date(i * 30000).toISOString();
      return {
        latitude: 18, longitude: 73 + i / 1000, accuracy: 8, state: 'outside', is_outside: true,
        recorded_at: time, until: time, gap, gap_seconds: gap ? 30 : 0
      };
    });
    fixture.componentRef.setInput('map', map);
    fixture.componentRef.setInput('data', {
      trail, raw_trail: trail, total_walked_m: 212, tracked_seconds: 60,
      confirmed_outside_seconds: 60, gap_count: 2, stop_count: 0
    });
    fixture.detectChanges();
    const lines: L.Polyline[] = [];
    map.eachLayer(layer => { if (layer instanceof L.Polyline) lines.push(layer); });
    const positions = trail.map(p => L.latLng(coords(p)));
    expect(lines.find(l => l.options.color === '#fff')?.getLatLngs()).toEqual(positions);
    const estimate = lines.find(l => l.options.color === '#ea8508');
    expect(estimate?.getLatLngs()).toEqual([positions.slice(1, 4)]);
    expect(estimate?.getElement()?.getAttribute('d')).toMatch(/^M.+L.+L/);
    expect(fixture.nativeElement.textContent).toContain('212 m');
  } finally {
    fixture.destroy();
    map.remove();
  }
});
