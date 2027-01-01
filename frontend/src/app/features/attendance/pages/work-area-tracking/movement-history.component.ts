import { Component, Input, NgZone, OnChanges, OnDestroy, SimpleChanges, inject, output, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import * as L from 'leaflet';
import { WorkAreaTrackingService } from '../../services/work-area-tracking.service';

import { WalkingMarker } from './walking-marker';
import { coords, legAt, liveEndpoint, makeLegs, positionAt, trailGeometry, type LivePosition, type Point, type Fix, type Leg } from './route-replay';

interface History {
  trail: Point[];
  break_periods?: { started_at: string; ended_at: string | null }[];
  raw_trail: Fix[];
  total_walked_m: number;
  tracked_seconds: number;
  confirmed_outside_seconds: number;
  gap_count: number;
  stop_count: number;
}
const colors = { inside: '#059669', outside: '#dc2626', uncertain: '#ea8508' };
const labels = { inside: 'Inside route', outside: 'Confirmed outside', uncertain: 'Unconfirmed' };
const clock = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second: '2-digit' });

@Component({
  standalone: true,
  selector: 'app-movement-history',
  template: `
    @if (error()) {
      <p role="alert">{{ error() }} <button type="button" (click)="load()">Retry</button></p>
    }
    @if (history(); as h) {
      @if (h.trail.length) {
        <div class="heading">
          <strong>{{ replay() ? 'Replay' : 'Route history' }}</strong>
          @if (replay()) { <b class="clock">{{ time(cursor()) }}</b> }
          <button class="link" type="button" (click)="fit()">Fit path</button>
        </div>
        @if (replay()) {
          <div class="readout" [style.border-color]="statusColor()">{{ status() }}</div>
        }
        <div class="scrub">
          <input type="range" aria-label="Recorded time" [attr.aria-valuetext]="time(cursor())"
                 [min]="start" [max]="end" step="1" [disabled]="!legs.length"
                 [value]="cursor()" (input)="seek(+$any($event.target).value)"
                 (keydown)="stepByKey($event)" />
          <div class="times">
            <button type="button" (click)="seek(start)">Start {{ time(start) }}</button>
            <button type="button" (click)="seek(end)">{{ session ? 'Latest' : 'End' }} {{ time(end) }}</button>
          </div>
        </div>
        <div class="controls">
          <button type="button" (click)="goLive()" [class.active]="session && !replay()">{{ session ? 'Live' : 'Overview' }}</button>
          <button class="play" type="button" [disabled]="!legs.length" (click)="toggle()">
            {{ playing() ? 'Ⅱ Pause' : replay() && cursor() < end ? '▶ Resume' : '▶ Replay' }}
          </button>
          <select aria-label="Replay speed" (change)="speed = +$any($event.target).value">
            @for (rate of [1,2,5,10,20,50,100]; track rate) { <option [value]="rate" [selected]="rate === speed">{{ rate }}×</option> }
          </select>
        </div>
        <div class="metrics">
          <span><b>{{ distance(h.total_walked_m) }}</b>Est. walked</span>
          <span><b>{{ duration(h.tracked_seconds) }}</b>Tracked</span>
          <span><b>{{ duration(h.confirmed_outside_seconds) }}</b>Outside</span>
        </div>
        <div class="key">
          <span><i style="background:#2563eb"></i>Assigned</span>
          <span><i style="background:#059669"></i>Inside</span>
          <span><i style="background:#dc2626"></i>Outside</span>
          <span><i style="background:#ea8508"></i>Estimated</span>
        </div>
        @if (!replay() && h.raw_trail[h.raw_trail.length-1]?.recorded_at !== h.trail[h.trail.length-1].until) {
          <small>{{ liveTarget(h.trail) ? 'The line to the latest pin is estimated.' : 'Path ends at the last reliable reading.' }}</small>
        }
      } @else {
        <p>{{ h.raw_trail.length ? 'Waiting for reliable GPS. Open Details to see the readings.' : 'No GPS readings recorded for this shift.' }}</p>
      }
    } @else if (!error()) { <p>Loading route history…</p> }

    <button type="button" class="details" [attr.aria-expanded]="details()" (click)="details.set(!details())">
      <strong>Details</strong>
      @if (history(); as h) { <span>{{ h.stop_count }} stops · {{ h.gap_count }} gaps</span> }
      <b>{{ details() ? '−' : '+' }}</b>
    </button>
    <section [hidden]="!details()">
      <ng-content></ng-content>
      @if (history(); as h) {
        @if (h.raw_trail.length) {
          <small>Times in IST. Red shows confirmed exits. Orange shows uncertain movement. Straight lines bridge missing readings, breaks and jumps too fast for walking. These links add no distance or tracked time. Replay speeds through gaps and stops of 2 minutes or more.</small>
          <div class="tabs">
            <button type="button" [class.active]="view === 'events'" (click)="switchView('events')">Stops &amp; gaps</button>
            <button type="button" [class.active]="view === 'timeline'" (click)="switchView('timeline')">Timeline</button>
            <button type="button" [class.active]="view === 'raw'" (click)="switchView('raw')">Raw GPS</button>
          </div>
          @if (view === 'events' && !count) { <small>No stops or gaps between recorded positions.</small> }
          @if (view === 'raw') { <small>Original readings, newest first. Tap a reading to locate it.</small> }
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
      }
    </section>
  `,
  styles: [`
    :host{display:block;font-size:12px;line-height:1.45;color:#17324b;font-variant-numeric:tabular-nums}
    .heading,.times,.controls,.key,.tabs,.details{display:flex;align-items:center;gap:6px}
    .heading,.times{justify-content:space-between}
    strong{font-size:14px}
    .clock{color:#0369a1}
    .key{justify-content:space-between;flex-wrap:wrap;margin:9px 0;font-size:11px}
    i{display:inline-block;width:12px;height:4px;vertical-align:middle;border-radius:3px;margin-right:4px}
    .metrics{display:grid;grid-template-columns:repeat(3,1fr);text-align:center;background:#f1f5f9;border-radius:10px;padding:8px 0;font-size:11px;color:#475569}
    .metrics b{display:block;color:#0f253c;font-size:14px}
    .metrics span+span{border-left:1px solid #d6e1e9}
    button,select{border:1px solid #ccd8e4;border-radius:8px;padding:7px;background:white;color:#164669;font:inherit;font-weight:600;cursor:pointer}
    .controls{margin:8px 0 12px}
    .controls button,.controls select{min-height:40px;font-size:13px}
    .controls button{flex:1}
    .controls .play{flex:1.6;background:#006b5a;color:white;border-color:#006b5a}
    .link,.times button{border:none;color:#0369a1;padding:3px 0}
    .times button{font-size:11px;color:#475569}
    .tabs{margin:8px 0}
    .tabs button{flex:1;padding:7px 3px}
    .active{background:#e7f5f4;border-color:#70b9ad;color:#016657}
    .details{width:100%;border:none;border-top:1px solid #e2e8f0;border-radius:0;padding:9px 0 0}
    .details span{color:#526379;font-size:11px}
    .details b{margin-left:auto;font-size:18px}
    section{padding-top:10px}
    button:disabled{opacity:.5;cursor:default}
    button:hover:not(:disabled){border-color:#0284c7}
    .scrub input{display:block;width:100%;height:24px;accent-color:#007966;margin:4px 0 0;cursor:pointer}
    small{display:block;font-size:11px;color:#526379}
    p,.readout{margin:6px 0;padding:6px;background:#f1f5f9;border-radius:6px}
    .readout{border-left:4px solid;font-weight:600}
    .list{max-height:168px;overflow:auto;overscroll-behavior:contain}
    .entry{display:grid;grid-template-columns:1fr auto;gap:2px 6px;width:100%;text-align:left;margin-top:4px;border-left:4px solid}
    .entry small{grid-column:1/-1}
    .entry span{font-size:11px}
    @media(max-width:768px){
      .metrics{padding:4px 0}
      .controls{margin:4px 0 8px}
      .key{margin:6px 0}
    }
  `]
})
export class MovementHistoryComponent implements OnChanges, OnDestroy {
  @Input() map!: L.Map;
  @Input() session?: LivePosition & {employee_id: string; shift_date: string; id: string};
  readonly showPath = output<void>();
  @Input() data?: History;
  @Input() visible = true;
  private api = inject(WorkAreaTrackingService);
  readonly history = signal<History | null>(null);
  readonly error = signal('');
  readonly details = signal(false);
  readonly replay = signal(false);
  readonly cursor = signal(0);
  readonly status = signal('');
  readonly statusColor = signal('');
  private readonly zone = inject(NgZone);
  readonly playing = signal(false);
  private request?: Subscription;
  private layer = L.layerGroup();
  private walker?: WalkingMarker;
  private frame = 0;
  private lastFrame = 0;
  private lastClockUpdate = 0;
  private readonly zoomChanged = () => this.draw();
  private nextPan = 0;
  private position = 0;
  private lastLeg?: Leg;
  legs: Leg[] = [];
  start = 0;
  end = 0;
  private key = '';
  private pending?: History;
  private breakPeriods?: { start: number; end: number }[];
  speed = 10;
  view: 'raw' | 'timeline' | 'events' = 'events';
  page = 0;
  count = 0;
  pageRows: (Point | Fix)[] = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.map) return;
    if (changes['map']) {
      changes['map'].previousValue?.off('zoomend',this.zoomChanged);
      this.map.on('zoomend',this.zoomChanged);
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
      this.details.set(false);
      this.view = 'events';
      this.page = 0;
    } else if (this.request && !this.request.closed) return;
    this.error.set('');
    this.request = this.api.getHistoryTrail(s.employee_id, s.shift_date, true).subscribe({
      next: result => {
        if (this.replay()) this.pending = result.data;
        else this.apply(result.data);
      },
      error: () => this.error.set('Could not refresh GPS history.')
    });
  }

  private apply(data: History): void {
    const first = !this.history()?.trail.length;
    this.legs = makeLegs(data.trail);
    this.breakPeriods = data.break_periods?.map(b => ({
      start: Date.parse(b.started_at), end: b.ended_at ? Date.parse(b.ended_at) : Infinity
    }));
    this.start = data.trail.length ? Date.parse(data.trail[0].recorded_at) : 0;
    this.end = data.trail.length ? Date.parse(data.trail[data.trail.length-1].until) : 0;
    this.cursor.set(this.start);
    this.history.set(data);
    this.paginate(this.page);
    this.draw();
    if (first && this.visible && this.session) this.fit();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    this.map?.off('zoomend',this.zoomChanged);
    this.pause();
    this.livePin(true);
    this.walker?.remove();
    this.layer.remove();
  }

  time(value: string | number): string { return clock.format(new Date(value)); }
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
    if ('gap' in p && p.gap) return colors.uncertain;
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

  liveTarget(points: Point[]): L.LatLngTuple | undefined {
    if (this.replay() || !points.length) return;
    return liveEndpoint(points[points.length-1], this.session);
  }

  private draw(): void {
    this.layer.clearLayers();
    const pts = this.history()?.trail;
    if (!this.visible || !pts?.length) return;
    if (!this.map.getPane('movement')) this.map.createPane('movement').style.zIndex = '440';
    const { outline, paths } = trailGeometry(pts, this.liveTarget(pts));
    // One continuous outline. Keep recorded segments visible over estimated links.
    const stroke = {pane:'movement', interactive:false, opacity:1, smoothFactor:0};
    if (outline.length > 1) L.polyline(outline,{...stroke,color:'#fff',weight:7}).addTo(this.layer);
    for (const state of ['uncertain','inside','outside'] as const) {
      if (paths[state].length) {
        L.polyline(paths[state],{...stroke,color:colors[state],weight:4.5}).addTo(this.layer);
      }
    }
    // Only show direction arrows on observed stretches.
    const first = pts[0], last = pts[pts.length-1];
    const firstPx = this.map.project(coords(first)), lastPx = this.map.project(coords(last));
    const decorations = [firstPx,lastPx];
    const stride = Math.max(1, Math.ceil(this.legs.length / 6));
    let nextArrow = 0;
    this.legs.forEach((leg,i) => {
      if (leg.kind !== 'walk' || leg.heading === null || i < nextArrow || this.map.distance(coords(leg.from),coords(leg.to)) < 14) return;
      const center = positionAt(leg,(leg.start + leg.end)/2);
      const projected = this.map.project(center);
      if (decorations.some(other => other.distanceTo(projected)<40)) return;
      decorations.push(projected);
      L.marker(center, {
        keyboard:false,interactive:false,zIndexOffset:-600,
        icon:L.divIcon({className:'trail-arrow',iconSize:[14,14],
          html:'<svg width="14" height="14" style="transform:rotate('+leg.heading+'deg);filter:drop-shadow(0 1px 1px #123)"><path d="M2 10L7 5L12 10" fill="none" stroke="white" stroke-width="3"/></svg>'})
      }).addTo(this.layer);
      nextArrow = i+stride;
    });

    // Stops only open on tap. Nearby ones share a dot, with all times available in Details.
    const cells = new Set<string>();
    for (const p of pts) {
      if (!p.stop_seconds || p === first || p === last) continue;
      const px = this.map.project(coords(p));
      const key = Math.round(px.x/26)+','+Math.round(px.y/26);
      if (cells.has(key)) continue;
      cells.add(key);
      L.circleMarker(coords(p),{pane:'movement',radius:5,color:'#fff',weight:1.5,
        fillColor:'#334155',fillOpacity:1})
        .addTo(this.layer).bindPopup(this.popup(p),{minWidth:180});
    }
    const same = firstPx.distanceTo(lastPx) < 60;
    this.endpoint(first, same ? (this.session ? 'Start / latest' : 'Start / end') : 'Start', '#00815e');
    if (last !== first && (!this.session || this.replay() || this.needsEndpoint(last))) {
      this.endpoint(last,same ? '' : this.session ? 'Last fix' : 'End','#142e49');
    }
  }

  private needsEndpoint(p: Point): boolean {
    const s = this.session;
    if (s?.last_lat == null || s.last_lng == null) return true;
    return this.map.distance(coords(p), [Number(s.last_lat),Number(s.last_lng)]) > 25;
  }

  private endpoint(p: Point, label: string, color: string): void {
    const marker = L.circleMarker(coords(p),{pane:'movement',radius:7,color:'#fff',weight:2.5,fillColor:color,fillOpacity:1});
    marker.addTo(this.layer).bindPopup(this.popup(p),{minWidth:180});
    if (label && !this.replay()) marker.bindTooltip(label,{permanent:true,direction:'bottom',offset:[0,8]});
  }

  private padding(): L.Point {
    const size = this.map.getSize();
    return !this.session ? L.point(0,0) : size.x > 768 ? L.point(364,0) : L.point(0,Math.round(size.y*.48));
  }

  fit(): void {
    const trail = this.history()?.trail;
    if (!trail?.length) return;
    const pad = this.padding();
    const bounds = L.latLngBounds(trail.map(coords));
    const live = this.liveTarget(trail);
    if (live) bounds.extend(live);
    this.map.fitBounds(bounds,{
      paddingTopLeft:[38,68],paddingBottomRight:[pad.x+35,pad.y+42],maxZoom:18,animate:false
    });
  }

  focus(p: Point | Fix): void {
    if (!this.valid(p)) return;
    this.pause();
    this.map.setView(coords(p),Math.max(17,this.map.getZoom()),{animate:false});
    const pad = this.padding();
    this.map.panBy(pad.divideBy(2),{animate:false});
    L.popup({minWidth:180,autoPanPaddingBottomRight:pad.add([12,12])})
      .setLatLng(coords(p)).setContent(this.popup(p)).openOn(this.map);
  }

  private pause(): void {
    cancelAnimationFrame(this.frame);
    this.playing.set(false);
    this.lastFrame = 0;
  }

  private livePin(visible: boolean): void {
    const pane = this.map?.getPane('liveEmployee');
    if (pane) pane.style.visibility = visible ? '' : 'hidden';
  }

  reset(): void {
    this.pause();
    this.walker?.remove();
    this.walker = undefined;
    this.livePin(true);
    this.replay.set(false);
    this.cursor.set(this.start);
    this.map.closePopup();
    if (this.pending) {
      this.apply(this.pending);
      this.pending = undefined;
    } else this.draw();
  }

  goLive(): void {
    this.reset();
    this.details.set(false);
    const s = this.session;
    if (s?.last_lat != null && s.last_lng != null) {
      this.follow([Number(s.last_lat),Number(s.last_lng)],true);
    } else this.fit();
  }

  private beginReplay(): void {
    this.map.closePopup();
    this.details.set(false);
    this.nextPan = 0;
    if (!this.visible) this.showPath.emit();
    if (!this.replay()) {
      this.replay.set(true);
      this.livePin(false);
      this.draw();
    }
  }

  stepByKey(event: KeyboardEvent): void {
    if (!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    this.seek(this.cursor() + (['ArrowRight','ArrowUp'].includes(event.key) ? 30000 : -30000));
  }

  seek(time: number): void {
    this.pause();
    if (!this.legs.length) {
      const first = this.history()?.trail[0];
      if (first) this.focus(first);
      return;
    }
    this.beginReplay();
    this.position = Math.max(this.start,Math.min(this.end,time));
    this.display(0,true);
  }

  private follow(point: L.LatLngTuple, force = false): void {
    const size = this.map.getSize().subtract(this.padding());
    const delta = this.map.latLngToContainerPoint(point).subtract(size.divideBy(2));
    if (force || Math.abs(delta.x)>size.x*.28 || Math.abs(delta.y)>size.y*.22) {
      this.map.panBy(delta.round(), {animate:!force,duration:0.38});
      this.nextPan = performance.now()+450;
    }
  }

  private display(elapsed: number, force=false): void {
    const leg = this.legs[legAt(this.legs,this.position)];
    const point = positionAt(leg,this.position);
    const done = this.position >= this.end;
    if (!this.walker) {
      this.walker = new WalkingMarker(this.map,point);
      force = true;
    }
    // Use the last recorded zone until the next fix, including across estimated links.
    const outside = (done ? leg.to : leg.from).state === 'outside';
    const onBreak = this.breakPeriods?.some(b => this.position >= b.start && this.position < b.end)
      ?? (leg.kind === 'gap' && leg.to.gap === 'Break' && !done);
    this.walker.update(point,done ? null : leg.heading,leg.kind === 'gap' ? 0 : elapsed,
      onBreak ? 'tea' : outside ? 'resting' : 'walking');
    if (force || performance.now() >= this.nextPan) this.follow(point,force);
    // Update Angular's clock and scrubber less often than the animation.
    const now = performance.now();
    if (force || done || !elapsed || now-this.lastClockUpdate >= 150 || leg !== this.lastLeg) {
      this.lastClockUpdate = now;
      this.lastLeg = leg;
      this.zone.run(() => {
        this.cursor.set(Math.floor(this.position));
        this.statusColor.set(colors[leg.state]);
        this.status.set(done ? 'Replay complete' :
          onBreak ? 'On break' :
          leg.kind === 'gap' ? 'Estimated link · '+leg.to.gap+' · '+this.duration(leg.to.gap_seconds) :
          leg.kind === 'stop' ? (leg.stopSeconds ? 'Stopped · '+this.duration(leg.stopSeconds) : 'Stationary') :
          labels[leg.state]);
        if (done) this.pause();
      });
    }
  }

  toggle(): void {
    if (this.playing()) {
      this.pause();
      this.display(0);
      return;
    }
    if (!this.legs.length) return;
    const restart = !this.replay() || this.position >= this.end;
    this.beginReplay();
    if (restart) {
      this.position = this.start;
      if (this.map.getZoom() < 17) this.map.setZoom(17,{animate:false});
    }
    this.playing.set(true);
    this.display(0,restart);
    this.zone.runOutsideAngular(() => this.frame = requestAnimationFrame(this.tick));
  }

  private readonly tick = (now: number): void => {
    if (!this.playing()) return;
    const ms = this.lastFrame ? Math.max(0,Math.min(100,now-this.lastFrame)) : 0;
    if (this.lastFrame && ms < 30) {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }
    this.lastFrame = now;
    const leg = this.legs[legAt(this.legs,this.position)];
    // Show a brief estimate across missing intervals, preserving their original timestamps.
    const cap = leg.kind === 'gap' ? 1800 : leg.kind === 'stop' ? (leg.stopSeconds ? 2000 : 450) : Infinity;
    const rate = Math.max(this.speed,(leg.end-leg.start)/cap);
    this.position = Math.min(leg.end,this.position+ms*rate);
    this.display(ms);
    if (this.playing()) this.frame = requestAnimationFrame(this.tick);
  };
}
