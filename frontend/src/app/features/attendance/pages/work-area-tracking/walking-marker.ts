import * as L from 'leaflet';

export type SweeperPose = 'walking' | 'resting' | 'tea';

const outline = 'filter:drop-shadow(1px 0 0 white) drop-shadow(-1px 0 0 white) drop-shadow(0 1px 0 white) drop-shadow(0 -1px 0 white)';

function seatedSweeper(tea: boolean): string {
  return `
    <!-- Broom leaning against the bench -->
    <path d="M21 16L10 49" stroke="#592d12" stroke-width="4"/>
    <path d="M21 16L10 49" stroke="#ffce80" stroke-width="2"/>
    <path d="M7 46L14 48 15 60Q7 61 1 56Z" fill="#ffc134" stroke="#713a0b" stroke-width="1.5"/>
    <path d="M9 50L6 57M11 50L10 58" stroke="#aa570b" stroke-width="1.6"/>
    <path d="M7 46L14 48" stroke="#b62e15" stroke-width="3"/>
    <!-- Bench, bent legs and boots -->
    <path d="M19 43V60M38 43V60" stroke="#1d3346" stroke-width="4"/>
    <path d="M14 41H42V46H14Z" fill="#bf6634" stroke="#663117" stroke-width="1.5"/>
    <path d="M16 27L20 41" stroke="#713a20" stroke-width="4"/>
    <path d="M30 38L48 40 55 57" fill="none" stroke="#405875" stroke-width="7"/>
    <path d="M51 56H58L64 58V61H52Z" fill="#14253a"/>
    <path d="M28 38L44 39 42 57" fill="none" stroke="#102f52" stroke-width="8"/>
    <path d="M38 56H46L51 59V61H38Z" fill="#08182c"/>
    <path d="M40 54H44" stroke="#ffb41f" stroke-width="1.8"/>
    <!-- High-visibility work vest -->
    <path d="M23 37L28 23Q31 18 39 24L36 38Z" fill="#ff8613" stroke="#863900" stroke-width="1.5"/>
    <path d="M35 24L32 32M26 32L36 33" stroke="#fff690" stroke-width="3"/>
    <path d="M24 37L36 38" stroke="#152d45" stroke-width="2"/>
    <path d="M34 23L37 18" stroke="#b25d30" stroke-width="6"/>
    <g transform="rotate(${tea ? -6 : 14} 38 15)">
      <path d="M30 12Q31 4 41 8Q46 9 46 15L48 17 46 18Q46 24 38 23L31 19Z" fill="#e49657"/>
      <path d="M30 11H41L37 16 35 16 34 20Q29 18 30 11Z" fill="#382519"/>
      <circle cx="35" cy="16" r="2" fill="#d67c41"/>
      <path d="M41 15Q43 17 45 15" stroke="#382519" stroke-width="1.5" fill="none"/>
      <path d="M28 12Q28 3 38 4Q45 4 46 11Z" fill="#0077b6" stroke="#043b65" stroke-width="1.3"/>
      <path d="M29 12L45 10 51 11" stroke="#092e54" stroke-width="3" fill="none"/>
      <path d="M31 8L35 6" stroke="#76d2f9" stroke-width="1.6"/>
    </g>
    ${tea ? `
      <!-- Bent arm, steaming cup and a visible tea surface -->
      <path d="M31 26L40 35 53 26" fill="none" stroke="#b75c2b" stroke-width="5.5"/>
      <path d="M31 26L35 30" stroke="#005d95" stroke-width="7"/>
      <g transform="rotate(-18 45 19)">
        <path d="M59 21C68 18 67 28 58 27" fill="none" stroke="#7a230f" stroke-width="3.5"/>
        <path d="M59 21C68 18 67 28 58 27" fill="none" stroke="#fff" stroke-width="1.7"/>
        <path d="M45 19H61L59 28Q53 32 47 28Z" fill="#ea3919" stroke="#762009" stroke-width="1.5"/>
        <path d="M47 24H59" stroke="#ffd883" stroke-width="2"/>
        <ellipse cx="53" cy="19" rx="8" ry="2" fill="#813e18" stroke="white" stroke-width="1.5"/>
      </g>
      <path d="M51 28L55 26" stroke="#f6ad64" stroke-width="5"/>
      <path d="M53 11C57 7 50 6 54 2M60 10C63 7 58 5 61 2" stroke="#79452d" stroke-width="1.7" fill="none"/>` : `
      <path d="M31 26L42 36 44 23" fill="none" stroke="#b75c2b" stroke-width="5.5"/>
      <path d="M31 26L36 31" stroke="#005d95" stroke-width="7"/>
      <path d="M44 24L41 21" stroke="#f6ad64" stroke-width="6"/>`}`;
}

const teaPose = seatedSweeper(true);
const restingPose = seatedSweeper(false);

export function teaBreakIcon(deviceChanged: boolean): L.DivIcon {
  return L.divIcon({
    className: 'sweeper-tea-break',
    html: `<svg width="68" height="72" viewBox="0 0 68 72" role="img" aria-label="On break"
                style="display:block;overflow:visible;filter:drop-shadow(0 2px 2px #0f172ab3)">
      <g stroke-linecap="round" stroke-linejoin="round" style="${outline}">${teaPose}</g>
      <path d="M29 63H39L34 69Z" fill="#075985" stroke="white" stroke-width="1.5"/>
    </svg>${deviceChanged ? '<span style="position:absolute;top:0;left:0">⚠️</span>' : ''}`,
    iconSize: [68,72], iconAnchor: [34,69], popupAnchor: [0,-68]
  });
}

// Leaflet moves the outer element. Mirror the sweeper independently of the
// bearing arrow so his boots stay anchored to the route in either direction.
export class WalkingMarker {
  private readonly root = document.createElement('div');
  private readonly marker: L.Marker;
  private readonly tip: SVGGElement;
  private readonly body: SVGGElement;
  private readonly resting: SVGGElement;
  private readonly tea: SVGGElement;
  private readonly joints: SVGGElement[];
  private readonly broom: SVGGElement;
  private readonly arm: SVGPathElement;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private phase = 0;
  private facing = 1;

  constructor(private readonly map: L.Map, position: L.LatLngTuple) {
    this.root.innerHTML = `
      <svg width="68" height="72" viewBox="0 0 68 72" aria-hidden="true"
           style="display:block;overflow:visible;filter:drop-shadow(0 2px 2px #0f172ab3)">
        <g data-tip><path d="M34 60 39 70 34 68 29 70Z" fill="#075985" stroke="white" stroke-width="1.6" stroke-linejoin="round"/></g>
        <g stroke-linecap="round" stroke-linejoin="round"
           style="${outline}">
        <g data-resting style="display:none">${restingPose}</g>
        <g data-tea style="display:none">${teaPose}</g>
        <g data-body>
          <!-- Boots and articulated legs -->
          <g data-joint>
            <path d="M34 39V49" stroke="#405875" stroke-width="7"/>
            <g data-joint>
              <path d="M34 49V57" stroke="#405875" stroke-width="6"/>
              <path d="M31 56H37L41 58V60H31Z" fill="#14253a"/>
            </g>
          </g>
          <g data-joint>
            <path d="M34 39V49" stroke="#102f52" stroke-width="7"/>
            <g data-joint>
              <path d="M34 49V57" stroke="#102f52" stroke-width="6"/>
              <path d="M31 56H37L41 58V60H31Z" fill="#08182c"/>
              <path d="M32 55H36" stroke="#ffb41f" stroke-width="1.5"/>
            </g>
          </g>
          <!-- Far hand holds the top of the broom -->
          <path d="M37 27L40 31 44 26" fill="none" stroke="#914722" stroke-width="5"/>
          <path d="M36 17V24" stroke="#b25d30" stroke-width="6"/>
          <path d="M29 12Q30 5 39 8Q43 10 43 15L45 17 43 18Q43 23 36 22L30 18Z" fill="#e49657"/>
          <path d="M29 11H39L36 15 34 15 33 19Q27 18 29 11Z" fill="#382519"/>
          <circle cx="34" cy="16" r="1.8" fill="#d67c41"/>
          <circle cx="41" cy="14.7" r="1.1" fill="#172439"/>
          <path d="M39 19Q40 20 42 19" fill="none" stroke="#753720"/>
          <path d="M27 12Q27 3 36 4Q43 4 43 11Z" fill="#0077b6" stroke="#043b65" stroke-width="1.3"/>
          <path d="M28 12L43 10 47 11" stroke="#092e54" stroke-width="3" fill="none"/>
          <path d="M30 8L34 6" stroke="#76d2f9" stroke-width="1.6"/>
          <!-- High-visibility work vest -->
          <path d="M26 40L29 27Q30 21 36 22L40 24 41 40Z" fill="#ff8613" stroke="#863900" stroke-width="1.4"/>
          <path d="M37 24L38 34M29 35H40" stroke="#fff690" stroke-width="3"/>
          <path d="M28 40H40" stroke="#152d45" stroke-width="2"/>
          <!-- Shaft and flared straw bristles share the same handle pivot -->
          <g data-broom>
            <path d="M41 20L56 50" stroke="#542e14" stroke-width="4"/>
            <path d="M41 20L56 50" stroke="#ffce80" stroke-width="1.8"/>
            <path d="M52 49L58 46 68 55Q63 61 52 62Z" fill="#ffc134" stroke="#713a0b" stroke-width="1.5"/>
            <path d="M55 51L56 60M57 50L61 58M59 49L65 56" stroke="#aa570b" stroke-width="1.6"/>
            <path d="M52 49L58 46" stroke="#b62e15" stroke-width="3.5"/>
            <path d="M43 27L45 26" stroke="#ffcf47" stroke-width="5"/>
            <path d="M47 36L50 34" stroke="#ffcf47" stroke-width="6"/>
          </g>
          <path data-arm d="M32 27L38 36 48.5 35" fill="none" stroke="#bb622e" stroke-width="5"/>
          <path d="M32 27L35 32" stroke="#005d95" stroke-width="7"/>
        </g>
        </g>
      </svg>`;
    this.tip = this.root.querySelector<SVGGElement>('[data-tip]')!;
    this.body = this.root.querySelector<SVGGElement>('[data-body]')!;
    this.resting = this.root.querySelector<SVGGElement>('[data-resting]')!;
    this.tea = this.root.querySelector<SVGGElement>('[data-tea]')!;
    this.joints = Array.from(this.root.querySelectorAll<SVGGElement>('[data-joint]'));
    this.broom = this.root.querySelector<SVGGElement>('[data-broom]')!;
    this.arm = this.root.querySelector<SVGPathElement>('[data-arm]')!;
    this.marker = L.marker(position, {
      zIndexOffset: 5000, interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'walking-replay', html: this.root, iconSize: [68,72], iconAnchor: [34,65] })
    }).addTo(map);
  }

  update(position: L.LatLngTuple, heading: number | null, elapsedMs: number, pose: SweeperPose): void {
    this.marker.setLatLng(position);
    // Keep the fractional pixel offset for smooth movement at street zoom.
    const px = this.map.project(position);
    this.root.style.transform = 'translate('+(px.x-Math.round(px.x))+'px,'+(px.y-Math.round(px.y))+'px)';
    if (heading !== null) {
      const east = Math.sin(heading * Math.PI / 180);
      if (Math.abs(east) > 0.08) this.facing = east > 0 ? 1 : -1;
      this.tip.setAttribute('transform', 'rotate('+heading+' 34 65)');
    }
    this.tip.style.display = heading === null ? 'none' : '';
    this.body.style.display = pose === 'walking' ? '' : 'none';
    this.resting.style.display = pose === 'resting' ? '' : 'none';
    this.tea.style.display = pose === 'tea' ? '' : 'none';
    if (pose !== 'walking') return;
    const moving = heading !== null && elapsedMs > 0 && !this.reduced;
    if (moving) this.phase += elapsedMs * 2 * Math.PI / 760;
    const stride = moving ? Math.sin(this.phase) : 0;
    const lift = moving ? Math.cos(this.phase) : 0;
    const bob = -Math.abs(lift);
    this.body.setAttribute('transform', `translate(34 ${bob}) scale(${this.facing} 1) translate(-34 0)`);
    const angles = [26*stride-6, 12+32*Math.max(0,lift), -26*stride-6, 12+32*Math.max(0,-lift)];
    this.joints.forEach((joint,i) => joint.setAttribute('transform', `rotate(${angles[i]} 34 ${i%2 ? 49 : 39})`));

    // The lower hand follows the rotating handle, nine units below the grip.
    const sweep = stride * 10;
    const rad = sweep * Math.PI / 180;
    const x = 44 + 4.5*Math.cos(rad) - 9*Math.sin(rad);
    const y = 26 + 4.5*Math.sin(rad) + 9*Math.cos(rad);
    this.broom.setAttribute('transform', `rotate(${sweep} 44 26)`);
    this.arm.setAttribute('d', `M32 27L38 36L${x} ${y}`);
  }

  remove(): void { this.marker.remove(); }
}
