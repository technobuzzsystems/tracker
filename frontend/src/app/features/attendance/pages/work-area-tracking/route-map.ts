import * as L from 'leaflet';
import type { AssignedWorkAreaRoute, RoutePathPoint } from '../../services/work-area-tracking.service';

export type MappedRoute = Pick<AssignedWorkAreaRoute, 'route_type' | 'route_name' | 'route_color' |
  'latitude' | 'longitude' | 'radius_m' | 'path_points'>;

export const ROUTE_COLORS = ['#f58b10', '#a78bfa', '#22d3ee', '#ef4444', '#269647', '#facc15', '#ec4899', '#3b82f6', '#ffffff'];

export function routeColor(name: string, color?: string | null): string {
  if (color && /^#[0-9a-f]{6}$/i.test(color)) return color;
  const code = (name || '').trim().toUpperCase();
  let hash = 0;
  for (const c of code) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return ROUTE_COLORS[hash % ROUTE_COLORS.length];
}

export function streetLines(points: RoutePathPoint[] = []): L.LatLngTuple[][] {
  const streets: L.LatLngTuple[][] = [];
  for (const p of points) {
    if (!streets.length || p.breakBefore) streets.push([]);
    const lat = Number(p.lat), lng = Number(p.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) streets[streets.length - 1].push([lat, lng]);
  }
  return streets.filter(line => line.length > 0);
}

// Place the pin halfway along the longest street, even for unevenly sampled freehand paths.
export function streetPin(lines: L.LatLngTuple[][]): L.LatLngTuple {
  let pin = lines[0][0];
  let longest = 0;
  for (const line of lines) {
    const distances = [0];
    for (let i = 1; i < line.length; i++) {
      distances.push(distances[i - 1] + L.latLng(line[i - 1]).distanceTo(line[i]));
    }
    const length = distances[distances.length - 1];
    if (length <= longest) continue;
    longest = length;
    const i = distances.findIndex(d => d >= length / 2);
    const fraction = (length / 2 - distances[i - 1]) / (distances[i] - distances[i - 1]);
    const [lat, lng] = line[i - 1];
    pin = [lat + (line[i][0] - lat) * fraction, lng + (line[i][1] - lng) * fraction];
  }
  return pin;
}

export function addRouteTiles(map: L.Map, showRoads = true): void {
  const imagery = (layer: 's' | 'y') => L.tileLayer(`https://mt1.google.com/vt/lyrs=${layer}&x={x}&y={y}&z={z}`, {
    maxZoom: 20, attribution: '&copy; Google Maps'
  });
  const satellite = imagery('s');
  const hybrid = imagery('y');
  const initial = showRoads ? hybrid : satellite;
  const streets = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
  });
  // Wait until Leaflet finishes its tile-ready callback before swapping layers.
  initial.once('load', () => queueMicrotask(() => {
    if (map.hasLayer(initial) && !initial.getContainer()?.querySelector('.leaflet-tile-loaded')) {
      initial.remove();
      streets.addTo(map);
    }
  }));
  initial.addTo(map);
  L.control.layers({ Satellite: satellite, 'Satellite + roads': hybrid, Streets: streets }).addTo(map);
}

export function drawStreets(target: L.Map | L.LayerGroup, lines: L.LatLngTuple[][], color: string) {
  L.polyline(lines, { color: '#101827', weight: 6, opacity: 0.55, interactive: false }).addTo(target);
  return L.polyline(lines, { color, weight: 3.5, opacity: 1 }).addTo(target);
}

export function drawRoute(target: L.Map | L.LayerGroup, route: MappedRoute, bounds: L.LatLngBounds, onSelect?: () => void) {
  const lines = route.route_type === 'path' ? streetLines(route.path_points) : [];
  const position: L.LatLngTuple = lines.length ? streetPin(lines) : [Number(route.latitude), Number(route.longitude)];
  if (!position.every(Number.isFinite)) return;
  const color = routeColor(route.route_name, route.route_color);
  const shape = lines.length ? drawStreets(target, lines, color) :
    L.circle(position, { radius: Math.max(20, Number(route.radius_m) || 250), color, weight: 2, fillOpacity: 0.14 }).addTo(target);
  bounds.extend(shape.getBounds());

  const label = document.createElement('div');
  label.style.cssText = 'position:absolute;bottom:32px;left:50%;transform:translateX(-50%);white-space:nowrap;font:bold 16px/1.3 Arial,sans-serif;max-width:180px;overflow:hidden;text-overflow:ellipsis;paint-order:stroke fill;-webkit-text-stroke:3px #17202b;padding:2px';
  label.style.color = color;
  label.textContent = route.route_name;
  const pin = document.createElement('div');
  pin.style.cssText = 'width:22px;height:22px;box-sizing:border-box;border:1.5px solid white;box-shadow:0 1px 4px #0008;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:grid;place-items:center';
  pin.style.background = color;
  const dot = document.createElement('span');
  dot.style.cssText = 'width:8px;height:8px;border-radius:50%;background:#0007';
  pin.append(dot);
  const html = document.createElement('div');
  html.append(label, pin);
  const marker = L.marker(position, {
    title: route.route_name, interactive: !!onSelect, keyboard: !!onSelect, zIndexOffset: -500,
    icon: L.divIcon({ className: 'street-pin', html, iconSize: [22, 26], iconAnchor: [11, 26] })
  }).addTo(target);
  if (onSelect) {
    marker.on('click', onSelect);
    marker.getElement()?.setAttribute('aria-label', route.route_name);
    shape.on('click', onSelect);
  }
  return { shape, marker, position };
}
