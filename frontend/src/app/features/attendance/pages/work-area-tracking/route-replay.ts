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

// A missing interval is always estimated, even when both ends are inside the same route.
export function segmentState(from: Point, to: Point): State {
  if (to.gap || to.weak_link || from.state !== to.state || from.incident !== to.incident) return 'uncertain';
  return from.state;
}

export interface LivePosition {
  last_lat?: number | string;
  last_lng?: number | string;
  last_ping_at?: string;
}

// The live pin can be newer than the last accepted fix. Keep it out of the
// recorded trail and replay, and never draw a link back to a stale pin.
export function liveEndpoint(last: Point, session?: LivePosition): LatLngTuple | undefined {
  if (!session?.last_ping_at || !(Date.parse(session.last_ping_at) >= Date.parse(last.until))) return;
  const { last_lat, last_lng } = session;
  if (last_lat == null || last_lng == null || !String(last_lat).trim() || !String(last_lng).trim()) return;
  const lat = Number(last_lat), lng = Number(last_lng);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (!lat && !lng)) return;
  return lat === last.latitude && lng === last.longitude ? undefined : [lat, lng];
}

// Build the line from consecutive fixes, independent of timed replay legs.
// A zero-duration transition still has geometry, even when it cannot be animated.
export function trailGeometry(points: Point[], live?: LatLngTuple) {
  const outline = points.map(coords);
  const paths: Record<State, LatLngTuple[][]> = { inside: [], outside: [], uncertain: [] };
  if (live && outline.length) outline.push(live);
  let previousState: State | undefined;
  for (let i = 1; i < outline.length; i++) {
    const from = outline[i-1], to = outline[i];
    if (from[0] === to[0] && from[1] === to[1]) continue;
    const state = i === points.length ? 'uncertain' : segmentState(points[i-1], points[i]);
    const lines = paths[state];
    if (state !== previousState) lines.push([from]);
    lines[lines.length-1].push(to);
    previousState = state;
  }
  return { outline, paths };
}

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
    const state = segmentState(from, to);
    legs.push({from, to, start:until, end, kind, state, stopSeconds,
      heading:north || east ? Math.atan2(east,north)*180/Math.PI : null});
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

// Interpolation is display-only. A gap remains a gap in the recorded data.
export function positionAt(leg: Leg, timestamp: number): LatLngTuple {
  if (timestamp >= leg.end) return coords(leg.to);
  if (timestamp <= leg.start) return coords(leg.from);
  if (leg.kind === 'stop') return coords(leg.from);
  const ratio = (timestamp - leg.start)/(leg.end - leg.start);
  return [
    leg.from.latitude + (leg.to.latitude - leg.from.latitude)*ratio,
    leg.from.longitude + (leg.to.longitude - leg.from.longitude)*ratio
  ];
}
