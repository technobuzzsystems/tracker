import type { LatLngTuple } from 'leaflet';

export type State = 'inside' | 'outside' | 'uncertain';
export interface Fix {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recorded_at: string;
  state?: State;
  is_outside: boolean;
  reason?: string;
  is_delayed_sync?: boolean;
  address?: string;
}

export interface Point extends Fix {
  state: State;
  until: string;
  gap: string;
  gap_seconds: number;
  stop_seconds?: number;
  incident?: string;
  weak_link?: boolean;
}

export interface Leg {
  from: Point;
  to: Point;
  start: number;
  end: number;
  kind: 'walk' | 'stop' | 'gap';
  state: State;
  heading: number | null;
  stopSeconds: number;
}

export const coords = (p: Fix): LatLngTuple => [p.latitude, p.longitude];

// Both the painted trail and the replay consume these same time intervals.
export function makeLegs(points: Point[]): Leg[] {
  const legs: Leg[] = [];
  let stopSeconds = 0;
  for (let i=0; i<points.length; i++) {
    const from = points[i], to = points[i+1];
    const start = Date.parse(from.recorded_at);
    const until = Date.parse(from.until);
    if (from.stop_seconds) stopSeconds = from.stop_seconds;
    if (until > start) {
      legs.push({from, to:from, start, end:until, kind:'stop', state:from.state, heading:null, stopSeconds});
    }
    if (!to) break;
    const end = Date.parse(to.recorded_at);
    const north = to.latitude - from.latitude;
    const east = (to.longitude - from.longitude) * Math.cos(from.latitude * Math.PI / 180);
    const kind = to.gap ? 'gap' : north || east ? 'walk' : 'stop';
    if (kind !== 'stop') stopSeconds = 0;
    if (end <= until) continue;
    const state = !to.weak_link && from.state === to.state && from.incident === to.incident
      ? from.state : 'uncertain';
    legs.push({from, to, start:until, end, kind, state, stopSeconds,
      heading:kind === 'walk' ? Math.atan2(east,north)*180/Math.PI : null});
  }
  return legs;
}

export function legAt(legs: Leg[], timestamp: number): number {
  let lo = 0, hi = legs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (legs[mid].end <= timestamp) lo = mid+1;
    else hi = mid;
  }
  return lo;
}

// Never interpolate across an outage. The walker disappears until the next reliable position.
export function positionAt(leg: Leg, timestamp: number): LatLngTuple | null {
  if (timestamp >= leg.end) return coords(leg.to);
  if (timestamp <= leg.start) return coords(leg.from);
  if (leg.kind === 'gap') return null;
  if (leg.kind === 'stop') return coords(leg.from);
  const ratio = (timestamp - leg.start)/(leg.end - leg.start);
  return [
    leg.from.latitude + (leg.to.latitude - leg.from.latitude)*ratio,
    leg.from.longitude + (leg.to.longitude - leg.from.longitude)*ratio
  ];
}
