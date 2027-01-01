import { Component, Input, OnChanges, OnDestroy, SimpleChanges, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import * as L from 'leaflet';
import { WorkAreaTrackingService } from '../../services/work-area-tracking.service';

type State = 'inside' | 'outside' | 'uncertain';
interface Fix {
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
interface Point extends Fix {
  state: State;
  until: string;
  gap: string;
  gap_seconds: number;
  stop_seconds?: number;
  incident?: string;
}
interface History {
  trail: Point[];
  raw_trail: Fix[];
  total_walked_m: number;
  confirmed_outside_seconds: number;
  gap_count: number;
  stop_count: number;
}
const colors = { inside: '#059669', outside: '#dc2626', uncertain: '#ea8508' };
const labels = { inside: 'Inside route', outside: 'Confirmed outside', uncertain: 'Unconfirmed' };
const clock = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second: '2-digit' });
const coords = (p: Fix): L.LatLngTuple => [p.latitude, p.longitude];

@Component({
  standalone: true,
  selector: 'app-movement-history',
  template: `
    @if (error()) {
      <p role="alert">{{ error() }} <button type="button" (click)="load()">Retry</button></p>
    }
    @if (history(); as h) {
      <div class="heading"><strong>Movement history · IST</strong>
        @if (h.trail.length) { <button type="button" (click)="fit()">Fit path</button> }
      </div>
      @if (h.trail.length) {
        <div class="metrics">
          <span><b>{{ distance(h.total_walked_m) }}</b>Est. walked</span>
          <span><b>{{ duration(h.confirmed_outside_seconds) }}</b>Outside*</span>
          <span><b>{{ h.stop_count }} / {{ h.gap_count }}</b>Stops / gaps</span>
        </div>
        <div class="key">
          <span><i style="background:#2563eb"></i>Assigned</span>
          <span><i style="background:#059669"></i>Inside</span>
          <span><i style="background:#dc2626"></i>Confirmed outside</span>
          <span><i style="background:#ea8508"></i>Uncertain</span>
          <span><i style="background:#64748b"></i>Gap</span>
        </div>
        <small>*Only reliable intervals in confirmed exits. Stops are estimates of 2 min or more. Replay skips gaps and stationary time.</small>
        @if (h.raw_trail[h.raw_trail.length-1]?.recorded_at !== h.trail[h.trail.length-1].until) {
          <p>Some later GPS readings were excluded. See Raw GPS for details.</p>
        }
        <div class="controls">
          <button class="play" type="button" [disabled]="h.trail.length < 2" (click)="toggle()">
            {{ playing() ? 'Ⅱ Pause' : index() >= 0 && index() < h.trail.length - 1 ? '▶ Resume' : '▶ Replay' }}
          </button>
          <select aria-label="Replay speed" (change)="changeSpeed(+$any($event.target).value)">
            @for (rate of [1,2,5,10]; track rate) { <option [value]="rate" [selected]="rate === speed">{{ rate }}×</option> }
          </select>
          <button type="button" (click)="reset()">{{ session && index() >= 0 ? 'Go live' : 'Reset' }}</button>
        </div>
        <input type="range" aria-label="Replay position" min="0" [max]="h.trail.length-1"
               [value]="index() < 0 ? 0 : index()" (input)="seek(+$any($event.target).value)" />
        <div class="heading">
          <button type="button" (click)="seek(0)">Start {{ time(h.trail[0].recorded_at) }}</button>
          <button type="button" (click)="seek(h.trail.length-1)">{{ session ? 'Latest' : 'End' }} {{ time(h.trail[h.trail.length-1].until) }}</button>
        </div>
        @if (h.trail[index()]; as point) {
          <p>Replay · {{ time(point.recorded_at) }} · {{ title(point) }} · {{ accuracy(point) }}</p>
        }
      } @else {
        <p>{{ h.raw_trail.length ? 'No reliable walking path yet. Inspect the GPS readings below.' : 'No GPS readings recorded for this shift.' }}</p>
      }
      @if (h.raw_trail.length) {
        <div class="tabs">
          <button type="button" [class.active]="view === 'timeline'" (click)="switchView('timeline')">Timeline</button>
          <button type="button" [class.active]="view === 'events'" (click)="switchView('events')">Stops &amp; gaps</button>
          <button type="button" [class.active]="view === 'raw'" (click)="switchView('raw')">Raw GPS ({{ h.raw_trail.length }})</button>
        </div>
        @if (view === 'events' && !count) { <small>No stops or gaps between recorded positions.</small> }
        @if (view === 'raw') { <small>Original readings, newest first. Outside readings alone do not confirm an exit. Tap a reading to locate it.</small> }
        <div class="list">
          @for (pt of pageRows; track $index) {
            <button type="button" class="entry" [style.border-left-color]="color(pt)" (click)="focus(pt)">
              <b>{{ title(pt) }}</b><span>{{ time(pt.recorded_at) }}</span>
              <small>{{ location(pt) }} · {{ accuracy(pt) }}{{ pt.is_delayed_sync ? ' · Synced later' : '' }}</small>
            </button>
          }
        </div>
        @if (page || (page + 1)*20 < count) {
          <div class="heading">
            <button type="button" [disabled]="!page" (click)="paginate(page-1)">Newer</button>
            <span>Page {{ page+1 }}</span>
            <button type="button" [disabled]="(page+1)*20 >= count" (click)="paginate(page+1)">Older</button>
          </div>
        }
      }
    } @else if (!error()) { <p>Loading movement history…</p> }
  `,
  styles: [`
    :host{display:block;font-size:12px;line-height:1.45;color:#17324b;border-top:1px solid #dbe4ef;padding:10px 0}
    .heading,.controls,.key,.tabs{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:6px 0}
    .heading{justify-content:space-between}
    strong{font-size:14px}
    .key{gap:4px 10px;font-size:11px}
    i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:4px}
    .metrics{display:grid;grid-template-columns:repeat(3,1fr);background:#f1f5f9;border-radius:10px;padding:8px;gap:5px;font-size:11px;color:#475569}
    .metrics b{display:block;color:#0f253c;font-size:14px}
    button,select{border:1px solid #ccd8e4;border-radius:8px;padding:7px;background:white;color:#164669;font:inherit;font-weight:600;cursor:pointer}
    .controls button,.tabs button{flex:1}
    .play,.active{background:#075985;color:white;border-color:#075985}
    button:disabled{opacity:.5;cursor:default}
    button:hover:not(:disabled){border-color:#0284c7}
    input{width:100%;accent-color:#0369a1;margin:4px 0}
    small{display:block;font-size:11px;color:#526379}
    p{margin:6px 0;padding:6px;background:#f1f5f9;border-radius:6px}
    .list{max-height:168px;overflow:auto;overscroll-behavior:contain}
    .entry{display:grid;grid-template-columns:1fr auto;gap:2px 6px;width:100%;text-align:left;margin-top:4px;border-left:4px solid}
    .entry small{grid-column:1/-1}
    .entry span{font-size:11px}
  `]
})
export class MovementHistoryComponent implements OnChanges, OnDestroy {
  @Input() map!: L.Map;
  @Input() session?: {employee_id: string; shift_date: string; id: string};
  @Input() data?: History;
  @Input() visible = true;
  private api = inject(WorkAreaTrackingService);
  readonly history = signal<History | null>(null);
  readonly error = signal('');
  readonly index = signal(-1);
  readonly playing = signal(false);
  private request?: Subscription;
  private layer = L.layerGroup();
  private marker?: L.Marker;
  private timer?: ReturnType<typeof setTimeout>;
  private remaining = 0;
  private startedAt = 0;
  private key = '';
  private pending?: History;
  speed = 5;
  view: 'raw' | 'timeline' | 'events' = 'timeline';
  page = 0;
  count = 0;
  pageRows: (Point | Fix)[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.map) return;
    if (changes['map']) {
      this.layer.remove();
      this.layer.addTo(this.map);
    }
    if (this.data && (changes['map'] || changes['data'])) this.apply(this.data);
    else if (this.session && (changes['map'] || changes['session'])) this.load();
    if (changes['visible']) {
      if (!this.visible) this.reset();
      this.draw();
    }
  }

  load(): void {
    const s = this.session;
    if (!s) return;
    if (this.key !== s.id) {
      this.request?.unsubscribe();
      this.pending = undefined;
      this.reset();
      this.key = s.id;
      this.history.set(null);
      this.layer.clearLayers();
      this.view = 'timeline';
      this.page = 0;
    } else if (this.request && !this.request.closed) return;
    this.error.set('');
    this.request = this.api.getHistoryTrail(s.employee_id, s.shift_date, true).subscribe({
      next: result => {
        if (this.index() >= 0) this.pending = result.data;
        else this.apply(result.data);
      },
      error: () => this.error.set('Could not refresh GPS history.')
    });
  }

  private apply(data: History): void {
    const first = !this.history()?.trail.length;
    this.history.set(data);
    this.paginate(this.page);
    this.draw();
    if (first && this.visible && this.session) this.fit();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.pause();
    this.marker?.remove();
    this.layer.remove();
  }

  time(value: string): string { return clock.format(new Date(value)); }
  distance(m: number): string { return m >= 1000 ? (m/1000).toFixed(2)+' km' : m+' m'; }
  duration(sec: number): string {
    return sec >= 3600 ? Math.floor(sec/3600)+'h '+Math.floor(sec%3600/60)+'m' :
      sec >= 60 ? Math.floor(sec/60)+'m '+sec%60+'s' : sec+'s';
  }
  accuracy(p: Fix): string { return p.accuracy ? '±'+Math.ceil(p.accuracy)+' m' : 'Accuracy unknown'; }
  location(p: Fix): string {
    return this.valid(p) ? p.latitude.toFixed(5)+', '+p.longitude.toFixed(5) : 'No location';
  }
  private valid(p: Fix): boolean {
    return Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && Math.abs(p.latitude)<=90 &&
      Math.abs(p.longitude)<=180 && !!(p.latitude || p.longitude);
  }
  color(p: Fix | Point): string {
    if ('gap' in p && p.gap) return '#64748b';
    if (!('until' in p) && p.reason) return '#d97706';
    return p.state ? colors[p.state] : '#64748b';
  }
  title(p: Fix | Point): string {
    if (!('until' in p)) return (p.is_outside ? 'Outside reading' : 'GPS reading') + (p.reason ? ' · '+p.reason : '');
    const parts = [labels[p.state]];
    if (p.gap) parts.unshift(p.gap+' '+this.duration(p.gap_seconds));
    if (p.stop_seconds) parts.push('Stop '+this.duration(p.stop_seconds));
    return parts.join(' · ');
  }
  switchView(view: 'raw' | 'timeline' | 'events'): void { this.view = view; this.paginate(0); }
  paginate(page: number): void {
    const h = this.history();
    const items = (this.view === 'raw' ? h?.raw_trail :
      this.view === 'events' ? h?.trail.filter(p => p.gap || p.stop_seconds) : h?.trail) || [];
    this.count = items.length;
    this.page = Math.max(0, Math.min(page, Math.ceil(this.count/20)-1));
    const end = this.count-this.page*20;
    this.pageRows = items.slice(Math.max(0,end-20),end).reverse();
  }

  private popup(p: Point | Fix): HTMLElement {
    const text = document.createElement('div');
    text.style.whiteSpace = 'pre-line';
    text.textContent = this.title(p)+'\n'+this.time(p.recorded_at)+' IST · '+this.accuracy(p)+'\n'+this.location(p);
    if (p.address) text.append('\n'+p.address);
    const link = document.createElement('a');
    link.href = 'https://www.google.com/maps?q='+p.latitude+','+p.longitude;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Open in Google Maps ↗';
    text.append(document.createElement('br'), link);
    return text;
  }

  private draw(): void {
    this.layer.clearLayers();
    const pts = this.history()?.trail;
    if (!this.visible || !pts?.length) return;
    if (!this.map.getPane('movement')) this.map.createPane('movement').style.zIndex = '440';
    const paths: Record<State, L.LatLngTuple[][]> = { inside: [], outside: [], uncertain: [] };
    let previousState: State | undefined;
    let arrows = 0;
    const stride = Math.max(1, Math.ceil(pts.length / 12));
    for (let i=0; i<pts.length; i++) {
      const p = pts[i], prev = pts[i-1];
      if (prev && !p.gap) {
        const state = p.state === prev.state && p.incident === prev.incident ? p.state : 'uncertain';
        const lines = paths[state];
        if (previousState !== state) lines.push([coords(prev)]);
        lines[lines.length-1].push(coords(p));
        previousState = state;
        const length = this.map.distance(coords(prev),coords(p));
        if (length > 8 && i >= arrows) {
          const angle = Math.atan2(prev.latitude-p.latitude, (p.longitude-prev.longitude)*Math.cos(p.latitude*Math.PI/180))*180/Math.PI;
          L.marker([(prev.latitude+p.latitude)/2,(prev.longitude+p.longitude)/2], {
            interactive: false, keyboard: false, zIndexOffset: -600,
            icon: L.divIcon({className:'trail-arrow',iconSize:[16,16],
              html:'<div style="font:bold 19px/16px Arial;color:white;text-shadow:0 1px 3px #111,0 0 2px #111;transform:rotate('+angle+'deg)">➤</div>'})
          }).addTo(this.layer);
          arrows = i + stride;
        }
      } else previousState = undefined;
    }
    for (const state of ['inside','outside','uncertain'] as const) {
      const lines = paths[state];
      if (!lines.length) continue;
      L.polyline(lines,{pane:'movement',color:'#fff',opacity:.85,weight:6,interactive:false}).addTo(this.layer);
      L.polyline(lines,{pane:'movement',color:colors[state],weight:3.5,opacity:1,interactive:false,
        dashArray:state==='inside' ? undefined : state==='outside' ? '9 5' : '3 5'}).addTo(this.layer);
    }
    const first = pts[0], last = pts[pts.length-1];
    // Keep only one incidental marker per small area. The timeline retains every event.
    const occupied = new Set<string>();
    const together = this.map.distance(coords(first),coords(last)) < 12;
    for (let i=0; i<pts.length; i++) {
      const p = pts[i];
      const endpoint = i === 0 || i === pts.length-1;
      if (!endpoint && !p.gap && !p.stop_seconds && !pts[i+1]?.gap && p.state===pts[i-1].state) continue;
      const cell = Math.round(p.latitude*6000)+','+Math.round(p.longitude*6000);
      if (!endpoint && !p.stop_seconds && occupied.has(cell)) continue;
      occupied.add(cell);
      const color = p.gap || pts[i+1]?.gap ? '#64748b' : colors[p.state];
      const dot = L.circleMarker(coords(p),{pane:'movement',color:'white',weight:2,radius:endpoint || p.stop_seconds ? 6 : 4,
        fillColor:color,fillOpacity:1}).addTo(this.layer).bindPopup(this.popup(p));
      let label = p.stop_seconds ? 'Ⅱ '+this.duration(p.stop_seconds) : '';
      if (endpoint && (!together || i === 0)) {
        const end = this.session ? 'Latest' : 'End';
        label = (together ? 'Start / '+end : i===0 ? 'Start' : end)+(label ? ' · '+label : '');
      }
      if (label) dot.bindTooltip(label,{permanent:true,direction:'bottom',offset:[0,8]});
    }
  }

  fit(): void {
    const trail = this.history()?.trail;
    if (!trail?.length) return;
    const size = this.map.getSize();
    const right = this.session && size.x > 768 ? 367 : 35;
    const bottom = this.session && size.x <= 768 ? Math.floor(size.y*.48)+46 : 52;
    this.map.fitBounds(L.latLngBounds(trail.map(coords)),{
      paddingTopLeft:[40,42], paddingBottomRight:[right,bottom], maxZoom:18, animate:false
    });
  }

  focus(p: Point | Fix): void {
    if (!this.valid(p)) return;
    this.pause();
    this.map.setView(coords(p), Math.max(17,this.map.getZoom()), {animate:false});
    const phone = this.session && this.map.getSize().x <= 768;
    if (phone) this.map.panBy([0,Math.round(this.map.getSize().y*.21)],{animate:false});
    L.popup().setLatLng(coords(p)).setContent(this.popup(p)).openOn(this.map);
  }

  private pause(): void {
    clearTimeout(this.timer);
    if (this.playing()) this.remaining = Math.max(0, this.remaining - (performance.now()-this.startedAt)*this.speed);
    this.playing.set(false);
  }
  reset(): void {
    this.pause();
    this.marker?.remove();
    this.marker = undefined;
    this.index.set(-1);
    this.remaining = 0;
    this.map.closePopup();
    if (this.pending) {
      this.apply(this.pending);
      this.pending = undefined;
    }
  }
  seek(i: number): void {
    this.pause();
    this.display(i);
  }
  private display(i: number): void {
    const p = this.history()?.trail[i];
    if (!p) return;
    this.remaining = 0;
    this.index.set(i);
    if (!this.marker) {
      this.marker = L.marker(coords(p), {zIndexOffset:3000, interactive:false, keyboard:false,
        icon:L.divIcon({ className:'replay-position', iconSize:[24,24],
          html:'<div style="width:18px;height:18px;border-radius:50%;background:#0f172a;border:3px solid white;box-shadow:0 0 0 5px #0ea5e990"></div>' })
      }).addTo(this.map);
    }
    this.marker.setLatLng(coords(p));
    const size = this.map.getSize();
    const px = this.map.latLngToContainerPoint(coords(p));
    const width = this.session && size.x>768 ? size.x-360 : size.x;
    const height = this.session && size.x<=768 ? size.y*.45 : size.y;
    if (px.x < 24 || px.x > width-24 || px.y < 24 || px.y > height-40) {
      this.map.panBy([px.x-width/2,px.y-height/2],{animate:false});
    }
  }
  changeSpeed(rate: number): void {
    const resume = this.playing();
    this.pause();
    this.speed = rate;
    if (resume) { this.playing.set(true); this.schedule(); }
  }
  toggle(): void {
    if (this.playing()) { this.pause(); return; }
    const pts = this.history()?.trail;
    if (!pts?.length) return;
    this.map.closePopup();
    if (this.index() < 0 || this.index() >= pts.length-1) this.display(0);
    this.playing.set(true);
    this.schedule();
  }
  private schedule(): void {
    clearTimeout(this.timer);
    const pts = this.history()?.trail, i = this.index();
    if (!pts || !pts[i+1]) { this.pause(); return; }
    // Replay recorded movement intervals. Skip unavailable time and stationary waits.
    if (!this.remaining) this.remaining = Date.parse(pts[i+1].recorded_at) - Date.parse(pts[i].until);
    this.startedAt = performance.now();
    this.timer = setTimeout(() => {
      this.display(i+1);
      this.schedule();
    }, pts[i+1].gap ? 700 : Math.max(150,this.remaining/this.speed));
  }
}
