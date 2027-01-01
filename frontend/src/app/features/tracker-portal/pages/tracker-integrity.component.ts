import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: ` <main>
    <header>
      <div>
        <h1>Attendance review</h1>
        <p>Resolve exceptions before payroll.</p>
      </div>
      <select aria-label="Company" [disabled]="busy()" [(ngModel)]="company" (change)="changeCompany()">
        @for (c of context()?.companies; track c.id) {
          <option [value]="c.id">{{ c.name }}</option>
        }
      </select>
      @if (context()?.admin) {
        <button class="plain" [disabled]="busy()" (click)="toggleSettings()">
          {{ settingsOpen ? 'Back to shifts' : 'Attendance settings' }}
        </button>
      }
    </header>
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
    @if (message()) {
      <p class="ok" role="status">{{ message() }}</p>
    }
    @if (busy()) {
      <p role="status">Loading…</p>
    }
    @if (settingsOpen) {
      <section>
        <h2>Company rules</h2>
        <p>
          Changes apply to new shifts. Path tolerance applies to mapped lines. Circular areas retain their own
          radius. Enter times in the units shown.
        </p>
        <form (ngSubmit)="save()">
          <div class="grid">
            @for (key of keys; track key) {
              <label
                >{{ context().fields[key][0] }}
                <input
                  required
                  type="number"
                  step="1"
                  [name]="key"
                  [min]="context().fields[key][2]"
                  [max]="context().fields[key][3]"
                  [(ngModel)]="settings[key]"
                />
                <small
                  >{{ context().fields[key][2] }}–{{ context().fields[key][3] }} · Default
                  {{ context().fields[key][1] }}</small
                >
              </label>
            }
          </div>
          <p>
            GPS gaps must allow two updates. Warnings come before escalation and review. Uncertainty that
            changes pay always requires a decision.
          </p>
          <button [disabled]="busy() || !company">Save settings</button>
        </form>
      </section>
    } @else if (detail(); as d) {
      <button class="plain" (click)="back()" [disabled]="busy()">← All shifts</button>
      <section>
        <h2>{{ d.name }} · {{ d.day }}</h2>
        <p>
          {{ label(d.shift.state) }} · {{ d.shift.checkIn || 'No check-in' }} –
          {{ d.shift.checkOut || 'No punch-out' }}
        </p>
        <p class="warn">{{ d.summary.flags?.join(' · ') }}</p>
        <div class="grid">
          @for (metric of metrics; track metric[0]) {
            <div class="metric">
              <small>{{ metric[1] }}</small
              ><strong>{{ duration(d.summary[metric[0]]) }}</strong>
            </div>
          }
        </div>
        <p>Approved time {{ d.shift.hours ?? '—' }} h · {{ d.shift.remarks }}</p>
        <div class="bar">
          @if (d.inPhoto) {
            <figure>
              <img [src]="d.inPhoto" alt="Punch in" />
              <figcaption>Punch in</figcaption>
            </figure>
          }
          @if (d.outPhoto) {
            <figure>
              <img [src]="d.outPhoto" alt="Punch out" />
              <figcaption>Punch out</figcaption>
            </figure>
          }
          <a routerLink="/tracker/operations" [queryParams]="{ tab: 'attendance', date: d.day }"
            >Attendance register</a
          >
        </div>
        @if (d.routeChanges?.length) {
          <details open>
            <summary>Route changes</summary>
            @for (change of d.routeChanges; track $index) {
              <p>{{ time(change.effective_at) }} · {{ change.codes.join(', ') || 'Waiting for route' }}
                · {{ change.revision === 0 ? 'At shift start' : change.actor || 'Admin' }}</p>
            }
          </details>
        }
        <details open>
          <summary>Exceptions and explanations ({{ d.exits.length }})</summary>
          @for (ex of d.exits; track $index) {
            <p>
              {{ time(ex.exit_time) }} – {{ time(ex.return_time) }} ·
              {{ ex.reason_category || 'Awaiting explanation' }} {{ ex.reason_remarks }}
            </p>
          }
          <div class="scroll">
            @for (g of d.summary.intervals; track $index) {
              <p>
                {{ time(g.from) }} – {{ time(g.to) }} · {{ g.type === 'unknown' ? 'Unverified' : g.type }}
              </p>
            } @empty {
              <p>No gaps recorded.</p>
            }
          </div>
        </details>
        <details (toggle)="trailOpen = $any($event.target).open">
          <summary>GPS history ({{ d.trail.length }})</summary>
          @if (trailOpen) {
            <div class="scroll">
              @for (pt of d.trail; track $index) {
                <p>
                  {{ time(pt.recorded_at) }} ·
                  {{ pt.is_reliable ? (pt.is_outside ? 'Outside' : 'Inside') : 'Low accuracy' }}
                  {{ pt.is_delayed_sync ? '· Synced later' : '' }}
                  <a
                    [href]="'https://www.google.com/maps?q=' + pt.lat + ',' + pt.lng"
                    target="_blank"
                    rel="noopener noreferrer"
                    >{{ pt.lat }}, {{ pt.lng }}</a
                  >
                </p>
              }
            </div>
          }
        </details>
        <details>
          <summary>Decision history ({{ d.history.length }})</summary>
          @for (h of d.history; track h.id) {
            <p>
              {{ h.created_at | date: 'medium' }} · {{ h.reviewer || h.actor }} · {{ h.action }}<br />
              {{ label(h.previous?.state) }} ({{ h.previous?.hours ?? '—' }} h) →
              {{ label(h.decision?.state) }} ({{ h.decision?.hours ?? '—' }} h) · {{ h.reason }}
            </p>
          }
        </details>
      </section>
      @if (
        context()?.admin ||
        ['tracking_pending', 'active', 'pending_review', 'incomplete'].includes(d.shift.state)
      ) {
        <section>
          <h2>Record decision</h2>
          <p>
            Half day {{ duration(d.policy.half) }} · Full day {{ duration(d.policy.full) }} · Overtime after
            {{ duration(d.policy.overtime) }}
          </p>
          <form (ngSubmit)="decide(d)">
            <div class="grid">
              <label
                >Decision
                <select name="action" required [(ngModel)]="action" (change)="suggest(d)">
                  <option value="">Choose…</option>
                  <option value="approve">Approve full day</option>
                  <option value="on_duty">On duty</option>
                  <option value="half_day">Half day</option>
                  <option value="absent">Confirm absent</option>
                  @if (!context()?.admin) {
                    <option value="escalate">Escalate to admin</option>
                  }
                </select></label
              >
              @if (action !== 'escalate') {
                <label
                  >Approved minutes<input
                    type="number"
                    required
                    name="minutes"
                    min="0"
                    [max]="d.policy.maxShift * 60"
                    [(ngModel)]="amount"
                /></label>
              }
            </div>
            <label
              >Reason<textarea required name="reason" maxlength="1000" [(ngModel)]="reason"></textarea>
            </label>
            @if (!d.shift.checkOut && action !== 'escalate') {
              <label class="bar"
                ><input type="checkbox" name="close" [(ngModel)]="close" /> Close this shift with the approved
                minutes. The missing punch remains visible.</label
              >
            }
            <button
              [disabled]="
                busy() || !reason.trim() || !action || (!d.shift.checkOut && action !== 'escalate' && !close)
              "
            >
              Save decision
            </button>
            @if (error()) {
              <p class="error">{{ error() }}</p>
            }
          </form>
        </section>
      }
    } @else {
      <form class="bar" (ngSubmit)="load(1)">
        <label>Shift date<input type="date" [(ngModel)]="date" name="date" /></label>
        <label
          >Show<select name="state" [(ngModel)]="state">
            <option value="review">Needs attention</option>
            <option value="all">All shifts</option>
            @for (s of states; track s) {
              <option [value]="s">{{ label(s) }}</option>
            }
          </select></label
        >
        <label
          >Employee or supervisor<input
            type="search"
            name="search"
            placeholder="Name or employee code"
            [(ngModel)]="search"
        /></label>
        <button [disabled]="busy()">Apply filters</button>
      </form>
      <section>
        <h2>{{ total }} shifts</h2>
        @for (r of rows(); track r.id) {
          <article>
            <div>
              <b>{{ r.employee }} · {{ r.employee_code }}</b
              ><small>{{ r.day }} · {{ r.supervisor || 'Unassigned' }} · {{ r.routes || 'No route' }}</small>
            </div>
            <div>
              <b>{{ label(r.field_state) }}</b
              ><small>{{ r.field_flags?.join(' · ') }}</small>
            </div>
            <div>
              Inside {{ duration(r.inside) }}<small>Unverified {{ duration(r.unknown) }}</small>
            </div>
            <button [disabled]="busy()" (click)="open(r.id)">Review</button>
          </article>
        } @empty {
          @if (!busy()) {
            <p>No shifts match these filters.</p>
          }
        }
        <div class="bar">
          <button class="plain" [disabled]="page <= 1 || busy()" (click)="load(page - 1)">Previous</button>
          Page {{ page }}
          <button class="plain" [disabled]="page * 40 >= total || busy()" (click)="load(page + 1)">
            Next
          </button>
        </div>
      </section>
    }
  </main>`,
  styles: [
    `
      main {
        max-width: 1150px;
        margin: auto;
        color: #16334b;
        padding: clamp(10px, 2vw, 26px);
        overflow-wrap: anywhere;
      }
      header,
      .bar {
        display: flex;
        gap: 12px;
        align-items: center;
        flex-wrap: wrap;
        margin: 14px 0;
      }
      header div {
        margin-right: auto;
      }
      h1,
      h2,
      p,
      figure {
        margin: 6px 0;
      }
      h1 {
        font-size: 1.55rem;
      }
      h2 {
        font-size: 1.1rem;
      }
      section {
        background: white;
        border: 1px solid #dce5ed;
        border-radius: 16px;
        padding: 18px;
        margin-top: 16px;
      }
      label,
      small,
      strong {
        display: block;
      }
      label {
        font-weight: 600;
        font-size: 14px;
        margin: 8px 0;
        min-width: 0;
      }
      small,
      p {
        color: #50657a;
        line-height: 1.6;
        font-weight: 400;
      }
      strong {
        font-size: 1.25rem;
      }
      input,
      textarea,
      select,
      button {
        font: inherit;
        max-width: 100%;
        min-height: 44px;
        border-radius: 9px;
        padding: 9px;
        border: 1px solid #b5c7d6;
        background: white;
        color: inherit;
      }
      label input:not([type='checkbox']),
      label select,
      textarea {
        width: 100%;
        display: block;
        margin-top: 5px;
      }
      button {
        background: #125abb;
        color: white;
        font-weight: 600;
        border: none;
        cursor: pointer;
        padding: 10px 16px;
      }
      button.plain,
      .metric {
        background: #eef5fa;
        color: #174c79;
      }
      button:disabled {
        opacity: 0.5;
        cursor: default;
      }
      summary {
        cursor: pointer;
        font-weight: 600;
        padding: 14px 0;
      }
      details,
      article {
        border-top: 1px solid #dae2eb;
      }
      article,
      .grid {
        display: grid;
        align-items: center;
        gap: 12px;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
      }
      article {
        grid-template-columns: 2fr 1.5fr 1fr auto;
        padding: 16px 0;
      }
      .metric,
      .ok,
      .error {
        padding: 12px;
        border-radius: 10px;
      }
      .error {
        color: #991b1b;
        background: #fff1f2;
      }
      .ok {
        color: #065f46;
        background: #ecfdf5;
      }
      .warn {
        color: #92400e;
      }
      .scroll {
        max-height: 275px;
        overflow: auto;
      }
      img {
        max-width: 150px;
        border-radius: 10px;
      }
      @media (max-width: 760px) {
        article {
          grid-template-columns: 1fr;
        }
        .bar label {
          width: 100%;
        }
      }
    `,
  ],
})
export class TrackerIntegrityComponent {
  private http = inject(HttpClient);
  private url = environment.apiBaseUrl + '/field-operations/integrity';
  private query = inject(ActivatedRoute).snapshot.queryParams;
  context = signal<any>(null);
  busy = signal(false);
  error = signal('');
  message = signal('');
  detail = signal<any>(null);
  rows = signal<any[]>([]);
  company = '';
  settingsOpen = false;
  settings: any = {};
  keys: string[] = [];
  total = 0;
  page = 1;
  date = this.query['date'] || '';
  search = this.query['search'] || '';
  state = this.search ? 'all' : 'review';
  action = '';
  amount = 0;
  reason = '';
  close = false;
  trailOpen = false;
  states = [
    'tracking_pending',
    'active',
    'pending_review',
    'escalated',
    'incomplete',
    'verified',
    'approved',
    'on_duty',
    'half_day',
    'absent',
  ];
  metrics = [
    ['elapsedMinutes', 'Shift'],
    ['insideMinutes', 'Verified on route'],
    ['outsideMinutes', 'Outside'],
    ['unknownMinutes', 'Unverified'],
    ['breakMinutes', 'Break'],
    ['transferMinutes', 'Authorized transfer'],
    ['creditMinutes', 'Calculated time'],
  ];
  label(s: string) {
    return s === 'verified' ? 'Verified present' : s?.replace(/_/g, ' ') || '—';
  }
  time(t: any) {
    return t ? new Date(t).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Open';
  }
  duration(n: any) {
    return n == null ? '—' : Math.floor(n / 60) + 'h ' + (n % 60) + 'm';
  }
  async run(fn: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await fn();
    } catch (e: any) {
      this.error.set(e?.error?.message || 'Unable to save or load attendance. Please retry.');
    } finally {
      this.busy.set(false);
    }
  }
  get(path: string, params: any = {}) {
    return firstValueFrom(
      this.http.get<any>(this.url + path, { params: { company: this.company, ...params } }),
    );
  }
  ngOnInit() {
    void this.run(async () => {
      const ctx = await this.get('/context');
      this.context.set(ctx);
      this.keys = Object.keys(ctx.fields);
      this.company =
        ctx.companies.find((c: any) => c.id === this.query['company'])?.id || ctx.companies[0]?.id || '';
      await this.fetch(1);
    });
  }
  async fetch(page: number) {
    const data = await this.get('/shifts', { date: this.date, state: this.state, search: this.search, page });
    this.rows.set(data.rows);
    this.total = data.total;
    this.page = page;
  }
  load(page: number) {
    void this.run(() => this.fetch(page));
  }
  changeCompany() {
    this.detail.set(null);
    this.settingsOpen = false;
    this.rows.set([]);
    this.total = 0;
    this.load(1);
  }
  toggleSettings() {
    if (this.settingsOpen) {
      this.settingsOpen = false;
      this.load(1);
      return;
    }
    void this.run(async () => {
      this.settings = await this.get('/policy');
      this.detail.set(null);
      this.settingsOpen = true;
    });
  }
  save() {
    void this.run(async () => {
      this.settings = await firstValueFrom(
        this.http.put(this.url + '/policy', { company: this.company, settings: this.settings }),
      );
      this.message.set('Settings saved for new shifts.');
    });
  }
  open(id: string) {
    void this.run(async () => {
      const d = await this.get('/shifts/' + id);
      this.detail.set(d);
      this.reason = '';
      this.action = '';
      this.close = false;
      this.trailOpen = false;
      this.amount = d.summary.creditMinutes;
    });
  }
  suggest(d: any) {
    this.amount =
      this.action === 'absent'
        ? 0
        : this.action === 'half_day'
          ? d.policy.half
          : Math.max(d.policy.full, d.summary.creditMinutes);
  }
  back() {
    this.detail.set(null);
    this.load(this.page);
  }
  decide(d: any) {
    void this.run(async () => {
      await firstValueFrom(
        this.http.post(this.url + '/shifts/' + d.id, {
          action: this.action,
          reason: this.reason,
          minutes: this.amount,
          version: d.shift.version,
          confirmClose: this.close,
        }),
      );
      this.detail.set(null);
      this.message.set('Decision recorded.');
      await this.fetch(1);
    });
  }
}
