import type { RoutePathPoint } from '../../attendance/services/work-area-tracking.service';

export interface KmlStreet {
  id: string;
  name: string;
  color?: string;
  points: RoutePathPoint[];
  streets: number;
  selected: boolean;
}

export interface KmlReadResult {
  routes: KmlStreet[];
  skipped: string[];
}

const child = (node: Element | undefined, name: string) =>
  node && Array.from(node.children).find(c => c.localName === name);
const text = (node: Element | undefined, name: string) => child(node, name)?.textContent?.trim() || '';
const elements = (node: Document | Element, name: string) =>
  Array.from(node.getElementsByTagNameNS('*', name));

// Read only embedded styles. Never follow a NetworkLink, icon URL or external style document.
function lineColor(place: Element, styles: Map<string, Element>): string | undefined {
  const localStyle = (node: Element) => {
    const url = text(node, 'styleUrl');
    return url.startsWith('#') ? styles.get(url.slice(1)) : undefined;
  };
  const color = (style?: Element) => text(child(style, 'LineStyle'), 'color');
  let shared = localStyle(place);
  if (shared?.localName === 'StyleMap') {
    const normal = Array.from(shared.children).find(p => p.localName === 'Pair' && text(p, 'key') === 'normal');
    shared = normal && (child(normal, 'Style') || localStyle(normal));
  }
  const value = (color(child(place, 'Style')) || color(shared)).replace(/^#/, '');
  if (!/^[a-f0-9]{8}$/i.test(value)) return undefined;
  // KML stores alpha, blue, green, red. The route catalog stores opaque RGB.
  return '#' + value.slice(6) + value.slice(4, 6) + value.slice(2, 4);
}

const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function readStreet(line: Element, points: RoutePathPoint[]): boolean {
  const start = points.length;
  const raw = text(line, 'coordinates');
  if (!raw) return false;
  for (const tuple of raw.split(/\s+/)) {
    const parts = tuple.split(',');
    if (parts.length < 2 || parts.length > 3 || !parts.every(n => number.test(n) && Number.isFinite(Number(n)))) return false;
    const [lng, lat] = parts.map(Number);
    if (Math.abs(lng) > 180 || Math.abs(lat) > 90) return false;
    const prev = points[points.length - 1];
    if (points.length > start && prev.lat === lat && prev.lng === lng) continue;
    points.push(points.length === start && start > 0 ? { lat, lng, breakBefore: true } : { lat, lng });
  }
  return points.length - start >= 2;
}

export async function readKml(file: File): Promise<KmlReadResult> {
  if (!/\.kml$/i.test(file.name)) throw new Error('Choose a .kml file. For KMZ, extract the KML file first.');
  if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('Choose a non-empty KML file up to 5 MB.');
  const source = await file.text();
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error('Export the KML without a DTD or entity declarations.');
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.documentElement.localName !== 'kml' || elements(doc, 'parsererror').length) {
    throw new Error('This file is not valid KML. Export it again and try another file.');
  }
  const styles = new Map<string, Element>();
  for (const node of [...elements(doc, 'Style'), ...elements(doc, 'StyleMap')]) {
    const id = node.getAttribute('id');
    if (id) styles.set(id, node);
  }

  const routes: KmlStreet[] = [], skipped: string[] = [];
  let pointCount = 0;
  for (const [i, place] of elements(doc, 'Placemark').entries()) {
    const name = text(place, 'name');
    const label = name || 'Placemark ' + (i + 1);
    const lines = elements(place, 'LineString');
    if (!lines.length) {
      skipped.push(label + ' — no street path');
      continue;
    }
    const points: RoutePathPoint[] = [];
    // Treat a broken segment as a problem with the whole route. Never bridge gaps.
    if (!lines.every(line => readStreet(line, points))) {
      skipped.push(label + ' — invalid coordinates or fewer than two distinct points on a street');
      continue;
    }
    pointCount += points.length;
    if (routes.length >= 500 || pointCount > 100000) {
      throw new Error('Split this file into smaller KML files with up to 500 routes and 100,000 coordinates each.');
    }
    routes.push({ id: 'kml-' + i, name, color: lineColor(place, styles), points, streets: lines.length, selected: true });
  }
  if (!routes.length && !skipped.length) throw new Error('No placemarks found. Export the actual paths instead of a link to a map.');
  return { routes, skipped };
}
