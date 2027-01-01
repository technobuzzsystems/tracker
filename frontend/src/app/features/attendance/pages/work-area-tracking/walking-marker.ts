import * as L from 'leaflet';

// Keep Leaflet's positioning transform on the outer element. Only the figure
// faces left/right. The compass tip indicates the actual bearing, including north/south.
export class WalkingMarker {
  private readonly root = document.createElement('div');
  private readonly marker: L.Marker;
  private readonly tip: SVGGElement;
  private readonly body: SVGGElement;
  private readonly joints: SVGGElement[];
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private phase = 0;
  private facing = 1;
  private bearing = 0;

  constructor(private readonly map: L.Map, position: L.LatLngTuple) {
    this.root.innerHTML = `
      <svg width="58" height="62" viewBox="0 0 58 62" aria-hidden="true"
           style="display:block;overflow:visible;filter:drop-shadow(0 2px 3px #0f172a80)">
        <circle cx="29" cy="29" r="23" fill="#fff" stroke="#0f3348" stroke-width="2"/>
        <g data-tip><path d="M22 6 29 -2 36 6Z" fill="#0369a1" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></g>
        <path d="M24 51 29 59 34 51Z" fill="#0f3348"/>
        <ellipse cx="29" cy="47" rx="11" ry="2" fill="#cbd5e1"/>
        <g data-body stroke-linecap="round" stroke-linejoin="round">
          <g data-joint><path d="M29 23 28 30 32 33" stroke="#8b5034" stroke-width="3.5" fill="none"/></g>
          <g data-joint>
            <path d="M29 32V39" stroke="#475569" stroke-width="4.3"/>
            <g data-joint><path d="M29 39V46h3" stroke="#475569" stroke-width="3.5" fill="none"/></g>
          </g>
          <g data-joint>
            <path d="M29 32V39" stroke="#102c47" stroke-width="4.5"/>
            <g data-joint><path d="M29 39V46h3" stroke="#102c47" stroke-width="3.8" fill="none"/></g>
          </g>
          <path d="M30 18v5" stroke="#a75d37" stroke-width="4"/>
          <circle cx="30" cy="15" r="5" fill="#b96b42"/>
          <circle cx="33" cy="15" r=".9" fill="#172b45"/>
          <path d="M24 14q0-6 6-6t6 6Z" fill="#0369a1"/>
          <path d="M25 13h13" stroke="#103654" stroke-width="2"/>
          <path d="M25 32 26 23Q27 19 32 21L34 32Z" fill="#ffad15" stroke="#ad5500" stroke-width="1"/>
          <path d="M26 28h7" stroke="#fff" stroke-width="2"/>
          <g data-joint>
            <path d="M29 23 28 30 33 33" stroke="#ac623c" stroke-width="3.6" fill="none"/>
            <path d="M29 23 28 27" stroke="#0369a1" stroke-width="4.8"/>
          </g>
        </g>
      </svg>`;
    this.tip = this.root.querySelector<SVGGElement>('[data-tip]')!;
    this.body = this.root.querySelector<SVGGElement>('[data-body]')!;
    this.joints = Array.from(this.root.querySelectorAll<SVGGElement>('[data-joint]'));
    this.marker = L.marker(position, {
      zIndexOffset: 5000, interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'walking-replay', html: this.root, iconSize: [58,62], iconAnchor: [29,59] })
    }).addTo(map);
  }

  update(position: L.LatLngTuple, heading: number | null, elapsedMs: number): void {
    this.marker.setLatLng(position);
    // Leaflet rounds marker positions to integer pixels. Preserve the fraction
    // inside the icon so slow walking also looks continuous at street zoom.
    const px = this.map.project(position);
    this.root.style.transform = 'translate('+(px.x-Math.round(px.x))+'px,'+(px.y-Math.round(px.y))+'px)';
    if (heading !== null) {
      this.bearing = heading;
      const east = Math.sin(heading * Math.PI / 180);
      if (Math.abs(east) > 0.08) this.facing = east > 0 ? 1 : -1;
    }
    this.tip.setAttribute('transform', 'rotate('+this.bearing+' 29 29)');
    this.tip.style.display = heading === null ? 'none' : '';
    const moving = heading !== null && elapsedMs > 0 && !this.reduced;
    if (moving) this.phase += elapsedMs * 2 * Math.PI / 760;
    const stride = moving ? Math.sin(this.phase) : 0;
    const lift = moving ? Math.cos(this.phase) : 0;
    const bob = moving ? -Math.abs(lift) : 0;
    this.body.setAttribute('transform', 'translate(29 '+bob+') scale('+this.facing+' 1) translate(-29 0)');
    const angles = [-32*stride, 26*stride-5, 12+32*Math.max(0,lift),
      -26*stride-5, 12+32*Math.max(0,-lift), 32*stride];
    const pivots = [23,32,39,32,39,23];
    this.joints.forEach((joint,i) => joint.setAttribute('transform','rotate('+angles[i]+' 29 '+pivots[i]+')'));
  }

  remove(): void { this.marker.remove(); }
}
