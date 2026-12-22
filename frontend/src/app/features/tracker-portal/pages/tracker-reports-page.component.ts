import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import * as XLSX from 'xlsx';

import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';
import { FieldOperationsService, ReportDirectoryItem, ReportResponse } from '../../../core/services/field-operations.service';

@Component({
  selector: 'app-tracker-reports-page',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, MatIconModule, MatSnackBarModule],
  template: `
    <div class="rep-page">
      <div class="rep-head">
        <div>
          <h1>Report Centre (R01–R18) &amp; Exports</h1>
          <p>All 18 Siddhivinayak Group workflow reports with PDF &amp; Excel downloads, revisions &amp; role privacy checks</p>
        </div>
        <div class="rep-tabs">
          <button type="button" [class.active]="tab() === 'official'" (click)="switchTab('official')">
            <mat-icon>menu_book</mat-icon> 18 Official Reports (R01–R18)
          </button>
          <button type="button" [class.active]="tab() === 'rides'" (click)="switchTab('rides')">
            <mat-icon>two_wheeler</mat-icon> Rides &amp; Route Time
          </button>
          <button type="button" [class.active]="tab() === 'exits'" (click)="switchTab('exits')">
            <mat-icon>wrong_location</mat-icon> Out-of-Area Reasons
          </button>
        </div>
      </div>

      <!-- TAB 1: ALL 18 OFFICIAL WORKFLOW REPORTS (R01-R18) -->
      @if (tab() === 'official') {
        <div class="official-grid">
          <aside class="dir-card">
            <h4>REPORT DIRECTORY / R01–R18</h4>
            <div class="dir-list">
              @for (item of reportDirectory(); track item.code) {
                <button type="button" class="dir-btn" [class.active]="selectedCode() === item.code" (click)="selectOfficialReport(item.code)">
                  <span class="r-code">{{ item.code }}</span>
                  <span class="r-name">{{ item.name }}</span>
                  @if (item.sensitive) { <mat-icon class="lock-ico" title="Authorized users only">lock</mat-icon> }
                </button>
              }
            </div>
          </aside>

          <section class="panel-card">
            <div class="flt-row">
              <div class="fi">
                <label>From Date</label>
                <input type="date" class="fc" [(ngModel)]="officialFilters.startDate" />
              </div>
              <div class="fi">
                <label>To Date</label>
                <input type="date" class="fc" [(ngModel)]="officialFilters.endDate" />
              </div>
              <div class="fi">
                <label>Zone</label>
                <select class="fc" [(ngModel)]="officialFilters.zoneId">
                  <option value="">All Zones</option>
                  @for (z of zones(); track z.id) { <option [value]="z.id">{{ z.name }}</option> }
                </select>
              </div>
              <div class="fi">
                <label>Ward</label>
                <select class="fc" [(ngModel)]="officialFilters.wardId">
                  <option value="">All Wards</option>
                  @for (w of wards(); track w.id) { <option [value]="w.id">{{ w.name }}</option> }
                </select>
              </div>
              <div class="fi">
                <label>Shift</label>
                <select class="fc" [(ngModel)]="officialFilters.shift">
                  <option value="">All Shifts</option>
                  <option value="Morning">Morning (08:00–16:30)</option>
                  <option value="Afternoon">Afternoon (14:00–22:30)</option>
                  <option value="Night">Night (22:00–06:30)</option>
                </select>
              </div>
              <div class="fi">
                <label>Street</label>
                <select class="fc" [(ngModel)]="officialFilters.streetId">
                  <option value="">All Streets</option>
                  @for (st of streets(); track st.id) { <option [value]="st.id">{{ st.route_name }}</option> }
                </select>
              </div>
              <div class="fi">
                <label>Employee</label>
                <select class="fc" [(ngModel)]="officialFilters.employeeId">
                  <option value="">All Employees</option>
                  @for (emp of employees(); track emp.id) {
                    <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.full_name }}</option>
                  }
                </select>
              </div>
              <div class="flt-btns">
                <button type="button" class="btn-pri" (click)="loadOfficialReport()"><mat-icon>search</mat-icon> Load</button>
                <button type="button" class="btn-xls" (click)="previewOfficial('excel')" title="Preview Excel on screen first, then download"><mat-icon>table_view</mat-icon> Excel Preview</button>
                <button type="button" class="btn-pdf" (click)="previewOfficial('pdf')" title="Preview PDF on screen first, then download"><mat-icon>picture_as_pdf</mat-icon> PDF Preview</button>
              </div>
            </div>

            @if (officialReport()) {
              <div class="rep-meta-bar">
                <div>
                  <strong>{{ officialReport()!.code }} — {{ officialReport()!.name }}</strong>
                  <span class="rev-pill">v{{ officialReport()!.revision }}</span>
                  <span class="cat-pill">{{ officialReport()!.category }}</span>
                </div>
                <span class="priv-note">{{ officialReport()!.privacyNotice }}</span>
              </div>

              <div class="table-wrap">
                <table class="data-tbl">
                  <thead>
                    <tr>
                      @for (col of officialReport()!.columns; track col) {
                        <th>{{ col.replace('_', ' ').replace('_', ' ') }}</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of officialReport()!.rows; track $index) {
                      <tr>
                        @for (col of officialReport()!.columns; track col) {
                          <td>{{ row[col] === null || row[col] === undefined ? '—' : row[col] }}</td>
                        }
                      </tr>
                    } @empty {
                      <tr><td [attr.colspan]="officialReport()!.columns.length" class="empty-box">No records found for selected filters.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        </div>
      }

      <!-- TAB 2: RIDES & ROUTE TIME REPORT -->
      @if (tab() === 'rides') {
        <div class="panel-card">
          <div class="flt-row">
            <div class="fi"><label>From Date</label><input type="date" class="fc" [(ngModel)]="rideFilters.startDate" /></div>
            <div class="fi"><label>To Date</label><input type="date" class="fc" [(ngModel)]="rideFilters.endDate" /></div>
            <div class="fi">
              <label>Employee</label>
              <select class="fc" [(ngModel)]="rideFilters.employeeId">
                <option value="">All Employees</option>
                @for (emp of employees(); track emp.id) {
                  <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.full_name }}</option>
                }
              </select>
            </div>
              <div class="flt-btns">
                <button type="button" class="btn-pri" (click)="loadRidesReport()"><mat-icon>search</mat-icon> Filter</button>
                <button type="button" class="btn-xls" (click)="previewRidesExcel()" [disabled]="rideRecords().length === 0">
                  <mat-icon>visibility</mat-icon> Preview / Excel
                </button>
              </div>
          </div>

          <div class="table-wrap">
            <table class="data-tbl">
              <thead><tr><th>Date</th><th>Employee</th><th>Route</th><th>Rides</th><th>Minutes</th><th>Status</th></tr></thead>
              <tbody>
                @for (r of rideRecords(); track r.id) {
                  <tr>
                    <td>{{ r.schedule_date }}</td>
                    <td><strong>{{ r.employee_name }}</strong></td>
                    <td>{{ r.route_name }}</td>
                    <td>{{ r.completed_rides }} / {{ r.target_rides }}</td>
                    <td>{{ r.total_route_minutes }} min</td>
                    <td>{{ r.completion_status }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="empty-box">No ride records found for the selected filters.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 3: OUT-OF-AREA & REASON REPORT -->
      @if (tab() === 'exits') {
        <div class="panel-card">
          <div class="flt-row">
            <div class="fi"><label>From Date</label><input type="date" class="fc" [(ngModel)]="exitFilters.startDate" /></div>
            <div class="fi"><label>To Date</label><input type="date" class="fc" [(ngModel)]="exitFilters.endDate" /></div>
            <div class="flt-btns">
              <button type="button" class="btn-pri" (click)="loadExitsReport()"><mat-icon>search</mat-icon> Filter</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead><tr><th>Employee</th><th>Route</th><th>Exit Time</th><th>Duration</th><th>Reason</th><th>Status</th></tr></thead>
              <tbody>
                @for (ex of exitRecords(); track ex.id) {
                  <tr>
                    <td><strong>{{ ex.employee_name }}</strong></td>
                    <td>{{ ex.route_name || '—' }}</td>
                    <td>{{ ex.exit_time | date:'dd MMM, hh:mm a' }}</td>
                    <td>{{ ex.duration_minutes || 0 }} min</td>
                    <td>{{ ex.reason_category || 'Pending' }}</td>
                    <td>{{ ex.incident_status || ex.admin_status || 'open' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="empty-box">No out-of-area incidents found.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- IN-SCREEN PDF / EXCEL PREVIEW MODAL -->
      @if (previewOpen()) {
        <div class="pv-backdrop" (click)="closePreview()">
          <div class="pv-modal" (click)="$event.stopPropagation()">
            <div class="pv-head">
              <div class="pv-title-wrap">
                <mat-icon class="pv-ico" [class.pdf]="previewType() === 'pdf'">{{ previewType() === 'pdf' ? 'picture_as_pdf' : 'table_view' }}</mat-icon>
                <div>
                  <h3>{{ previewTitle() }}</h3>
                  <span class="pv-sub">{{ previewSubtitle() }}</span>
                </div>
              </div>
              <div class="pv-actions">
                @if (previewType() === 'pdf' && previewRawUrl()) {
                  <button type="button" class="btn-sec" (click)="openPdfInNewTab()">
                    <mat-icon>open_in_new</mat-icon> Open Tab
                  </button>
                }
                <button type="button" class="btn-dl" [disabled]="previewLoading() || !previewBlob()" (click)="downloadFromPreview()">
                  <mat-icon>download</mat-icon> Download {{ previewType() === 'pdf' ? 'PDF' : 'Excel' }}
                </button>
                <button type="button" class="btn-close" (click)="closePreview()" title="Close preview">
                  <mat-icon>close</mat-icon>
                </button>
              </div>
            </div>

            <div class="pv-body">
              @if (previewLoading()) {
                <div class="pv-state">Loading {{ previewType() === 'pdf' ? 'PDF' : 'Excel' }} preview...</div>
              } @else if (previewError()) {
                <div class="pv-state pv-err">{{ previewError() }}</div>
              } @else if (previewType() === 'pdf' && previewPdfUrl()) {
                <iframe class="pv-iframe" [src]="previewPdfUrl()!" title="PDF Report Preview"></iframe>
              } @else if (previewType() === 'excel') {
                @if (excelSheets().length > 1) {
                  <div class="sheet-tabs">
                    @for (sh of excelSheets(); track sh.name; let idx = $index) {
                      <button type="button" [class.active]="activeSheetIdx() === idx" (click)="activeSheetIdx.set(idx)">
                        {{ sh.name }} ({{ sh.rows.length }})
                      </button>
                    }
                  </div>
                }
                <div class="pv-table-wrap">
                  <table class="pv-xls-table">
                    <tbody>
                      @for (row of currentSheetRows(); track $index; let ri = $index) {
                        <tr [class.hdr-row]="ri === 0">
                          <td class="row-num">{{ ri + 1 }}</td>
                          @for (cell of row; track $index) {
                            <td>{{ cell === null || cell === undefined ? '' : cell }}</td>
                          }
                        </tr>
                      } @empty {
                        <tr><td class="empty-box">This sheet has no rows.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .rep-page { display: flex; flex-direction: column; gap: 16px; padding-bottom: 84px; }
    .rep-head { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .rep-head h1 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    .rep-head p { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; }
    .rep-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
    .rep-tabs button { border: 1px solid #e2e8f0; background: #f8fafc; color: #475569; padding: 8px 13px; border-radius: 10px; font-weight: 700; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .rep-tabs button.active { background: #059669; color: #fff; border-color: #059669; }
    .rep-tabs button mat-icon { font-size: 17px; width: 17px; height: 17px; }

    .official-grid { display: grid; grid-template-columns: 290px minmax(0, 1fr); gap: 16px; align-items: start; }
    @media (max-width: 960px) { .official-grid { grid-template-columns: 1fr; } }

    .dir-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 14px; }
    .dir-card h4 { margin: 0 0 10px; font-size: 0.71rem; letter-spacing: 0.08em; color: #64748b; font-weight: 800; }
    .dir-list { display: flex; flex-direction: column; gap: 4px; max-height: 540px; overflow-y: auto; }
    .dir-btn { display: flex; align-items: center; gap: 8px; border: 1px solid transparent; background: #f8fafc; color: #1e293b; padding: 8px 10px; border-radius: 9px; text-align: left; cursor: pointer; font-size: 0.78rem; }
    .dir-btn:hover { background: #ecfdf5; }
    .dir-btn.active { background: #064e3b; color: #fff; }
    .r-code { font-weight: 800; font-size: 0.72rem; color: #059669; min-width: 30px; }
    .dir-btn.active .r-code { color: #6ee7b7; }
    .r-name { flex: 1; font-weight: 600; }
    .lock-ico { font-size: 14px; width: 14px; height: 14px; color: #d97706; }

    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px; min-width: 0; }
    .flt-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; margin-bottom: 14px; }
    .fi { display: flex; flex-direction: column; gap: 4px; min-width: 120px; flex: 1; }
    .fi label { font-size: 0.71rem; font-weight: 700; color: #64748b; }
    .fc { border: 1px solid #cbd5e1; border-radius: 9px; padding: 7px 10px; font-size: 0.82rem; background: #fff; }
    .flt-btns { display: flex; gap: 6px; flex-wrap: wrap; }
    .btn-pri, .btn-xls, .btn-pdf { border: none; padding: 8px 12px; border-radius: 9px; font-weight: 700; font-size: 0.79rem; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; color: #fff; }
    .btn-pri { background: #0f172a; }
    .btn-xls { background: #059669; }
    .btn-pdf { background: #dc2626; }
    .btn-pri mat-icon, .btn-xls mat-icon, .btn-pdf mat-icon { font-size: 16px; width: 16px; height: 16px; }

    .rep-meta-bar { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    .rev-pill { background: #0f172a; color: #6ee7b7; padding: 2px 7px; border-radius: 6px; font-size: 0.7rem; font-weight: 800; margin-left: 8px; }
    .cat-pill { background: #e0f2fe; color: #0369a1; padding: 2px 7px; border-radius: 6px; font-size: 0.7rem; font-weight: 700; margin-left: 6px; }
    .priv-note { font-size: 0.72rem; color: #b45309; font-weight: 600; }

    .table-wrap { overflow-x: auto; }
    .data-tbl { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    .data-tbl th { text-align: left; padding: 9px 10px; background: #f8fafc; color: #64748b; font-size: 0.69rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .data-tbl td { padding: 9px 10px; border-bottom: 1px solid #f1f5f9; white-space: nowrap; }
    .empty-box { text-align: center; padding: 28px !important; color: #64748b; }

    /* In-screen Preview Modal */
    .pv-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 14px; backdrop-filter: blur(2px); }
    .pv-modal { background: #fff; border-radius: 16px; width: min(1240px, 100%); height: min(88vh, 880px); display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35); }
    .pv-head { background: #0f172a; color: #f8fafc; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .pv-title-wrap { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .pv-ico { color: #34d399; font-size: 26px; width: 26px; height: 26px; }
    .pv-ico.pdf { color: #f87171; }
    .pv-head h3 { margin: 0; font-size: 0.98rem; font-weight: 800; color: #fff; }
    .pv-sub { font-size: 0.73rem; color: #94a3b8; }
    .pv-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .btn-dl, .btn-sec, .btn-close { border: none; border-radius: 9px; padding: 8px 13px; font-weight: 700; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .btn-dl { background: #059669; color: #fff; }
    .btn-dl:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-sec { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .btn-close { background: #334155; color: #fff; padding: 7px 9px; }
    .btn-dl mat-icon, .btn-sec mat-icon, .btn-close mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .pv-body { flex: 1; display: flex; flex-direction: column; min-height: 0; background: #f1f5f9; }
    .pv-iframe { flex: 1; width: 100%; border: none; background: #fff; }
    .pv-state { flex: 1; display: flex; align-items: center; justify-content: center; font-weight: 700; color: #334155; padding: 32px; text-align: center; }
    .pv-err { color: #b91c1c; }
    .sheet-tabs { display: flex; gap: 6px; padding: 8px 12px; background: #e2e8f0; border-bottom: 1px solid #cbd5e1; overflow-x: auto; }
    .sheet-tabs button { border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 5px 11px; border-radius: 7px; font-size: 0.76rem; font-weight: 700; cursor: pointer; white-space: nowrap; }
    .sheet-tabs button.active { background: #059669; border-color: #059669; color: #fff; }
    .pv-table-wrap { flex: 1; overflow: auto; background: #fff; }
    .pv-xls-table { width: max-content; min-width: 100%; border-collapse: collapse; font-size: 0.79rem; }
    .pv-xls-table td { border: 1px solid #e2e8f0; padding: 6px 10px; white-space: nowrap; color: #0f172a; }
    .pv-xls-table tr.hdr-row td { background: #0f172a; color: #fff; font-weight: 700; position: sticky; top: 0; z-index: 1; }
    .pv-xls-table td.row-num { background: #f8fafc; color: #64748b; font-weight: 700; text-align: right; min-width: 34px; position: sticky; left: 0; }
    .pv-xls-table tr.hdr-row td.row-num { background: #1e293b; color: #94a3b8; z-index: 2; }
  `]
})
export class TrackerReportsPageComponent implements OnInit, OnDestroy {
  private tracking = inject(WorkAreaTrackingService);
  private ops = inject(FieldOperationsService);
  private snack = inject(MatSnackBar);
  private sanitizer = inject(DomSanitizer);

  tab = signal<'official' | 'rides' | 'exits'>('official');
  selectedCode = signal('R01');
  reportDirectory = signal<ReportDirectoryItem[]>([]);
  officialReport = signal<ReportResponse | null>(null);
  zones = signal<any[]>([]);
  wards = signal<any[]>([]);
  streets = signal<any[]>([]);
  employees = signal<any[]>([]);
  rideRecords = signal<any[]>([]);
  exitRecords = signal<any[]>([]);

  // In-screen Preview Modal state
  previewOpen = signal(false);
  previewType = signal<'pdf' | 'excel'>('pdf');
  previewLoading = signal(false);
  previewError = signal('');
  previewTitle = signal('');
  previewSubtitle = signal('');
  previewFilename = signal('report.pdf');
  previewBlob = signal<Blob | null>(null);
  previewRawUrl = signal<string | null>(null);
  previewPdfUrl = signal<SafeResourceUrl | null>(null);
  excelSheets = signal<{ name: string; rows: any[][] }[]>([]);
  activeSheetIdx = signal(0);

  today = new Date().toISOString().slice(0, 10);
  officialFilters: any = { code: 'R01', startDate: this.today, endDate: this.today, shift: '', zoneId: '', wardId: '', streetId: '', employeeId: '' };
  rideFilters: any = { startDate: this.today, endDate: this.today, employeeId: '' };
  exitFilters: any = { startDate: this.today, endDate: this.today };

  ngOnInit(): void {
    this.tracking.listTrackingEmployees().subscribe({ next: (r: any) => this.employees.set(r?.data?.employees || []) });
    this.ops.listZones().subscribe({ next: (r: any) => this.zones.set(r?.data || []) });
    this.ops.listWards().subscribe({ next: (r: any) => this.wards.set(r?.data || []) });
    this.ops.listStreets().subscribe({ next: (r: any) => this.streets.set(r?.data || []) });
    this.loadOfficialReport();
  }

  switchTab(t: 'official' | 'rides' | 'exits'): void {
    this.tab.set(t);
    if (t === 'official') this.loadOfficialReport();
    if (t === 'rides') this.loadRidesReport();
    if (t === 'exits') this.loadExitsReport();
  }

  selectOfficialReport(code: string): void {
    this.selectedCode.set(code);
    this.officialFilters.code = code;
    this.loadOfficialReport();
  }

  loadOfficialReport(): void {
    this.ops.getReport(this.officialFilters).subscribe({
      next: (r) => {
        if (r?.data) {
          this.reportDirectory.set(r.data.directory || []);
          this.officialReport.set(r.data);
        }
      },
      error: (e) => this.snack.open(e?.error?.message || 'Access denied or failed to load report', 'OK', { duration: 4000 }),
    });
  }

  ngOnDestroy(): void {
    this.revokePreviewUrl();
  }

  currentSheetRows(): any[][] {
    const sheets = this.excelSheets();
    return sheets[this.activeSheetIdx()]?.rows || [];
  }

  private revokePreviewUrl(): void {
    const u = this.previewRawUrl();
    if (u) {
      window.URL.revokeObjectURL(u);
      this.previewRawUrl.set(null);
    }
    this.previewPdfUrl.set(null);
  }

  closePreview(): void {
    this.revokePreviewUrl();
    this.previewOpen.set(false);
    this.previewBlob.set(null);
    this.excelSheets.set([]);
    this.previewError.set('');
  }

  openPdfInNewTab(): void {
    const u = this.previewRawUrl();
    if (u) window.open(u, '_blank', 'noopener');
  }

  downloadFromPreview(): void {
    const blob = this.previewBlob();
    if (!blob) return;
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.previewFilename();
    a.click();
    window.URL.revokeObjectURL(url);
    this.snack.open(`Downloaded ${this.previewFilename()}`, 'OK', { duration: 2500 });
  }

  previewOfficial(format: 'excel' | 'pdf'): void {
    const code = this.selectedCode();
    const repName = this.officialReport()?.name || code;
    const ext = format === 'pdf' ? 'pdf' : 'xlsx';
    this.revokePreviewUrl();
    this.previewType.set(format);
    this.previewTitle.set(`${code} — ${repName}`);
    this.previewSubtitle.set(`${format.toUpperCase()} Preview • ${this.officialFilters.startDate} to ${this.officialFilters.endDate} (click Download to save)`);
    this.previewFilename.set(`Siddhivinayak_${code}_${this.officialFilters.startDate || this.today}.${ext}`);
    this.previewBlob.set(null);
    this.excelSheets.set([]);
    this.activeSheetIdx.set(0);
    this.previewError.set('');
    this.previewLoading.set(true);
    this.previewOpen.set(true);

    this.ops.fetchReportBlob(this.officialFilters, format).subscribe({
      next: async (blob) => {
        try {
          if (format === 'pdf') {
            const pdfBlob = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(pdfBlob);
            this.previewBlob.set(pdfBlob);
            this.previewRawUrl.set(url);
            this.previewPdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
          } else {
            const buf = await blob.arrayBuffer();
            const wb = XLSX.read(buf, { type: 'array' });
            const parsed = wb.SheetNames.map((name) => ({
              name,
              rows: XLSX.utils.sheet_to_json<any[]>(wb.Sheets[name], { header: 1, defval: '' }),
            }));
            this.previewBlob.set(blob);
            this.excelSheets.set(parsed);
          }
          this.previewLoading.set(false);
        } catch (err: any) {
          this.previewError.set(err?.message || 'Failed to render preview.');
          this.previewLoading.set(false);
        }
      },
      error: (e) => {
        this.previewError.set(e?.error?.message || `Failed to load ${format.toUpperCase()} preview.`);
        this.previewLoading.set(false);
      },
    });
  }

  downloadOfficial(format: 'excel' | 'pdf'): void {
    this.previewOfficial(format);
  }

  loadRidesReport(): void {
    this.tracking.getRidesReport(this.rideFilters).subscribe({
      next: (r: any) => this.rideRecords.set(r?.data?.records || []),
      error: () => {},
    });
  }

  loadExitsReport(): void {
    this.tracking.getReport(this.exitFilters).subscribe({
      next: (r: any) => this.exitRecords.set(r?.data?.incidents || []),
      error: () => {},
    });
  }

  previewRidesExcel(): void {
    const ws = XLSX.utils.json_to_sheet(this.rideRecords());
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rides');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    this.revokePreviewUrl();
    this.previewType.set('excel');
    this.previewTitle.set('Rides & Route Time Report');
    this.previewSubtitle.set(`Excel Preview • ${this.rideFilters.startDate} to ${this.rideFilters.endDate}`);
    this.previewFilename.set(`Siddhivinayak_Rides_${this.today}.xlsx`);
    this.previewBlob.set(blob);
    this.excelSheets.set([{ name: 'Rides', rows: XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' }) }]);
    this.activeSheetIdx.set(0);
    this.previewError.set('');
    this.previewLoading.set(false);
    this.previewOpen.set(true);
  }

  exportRidesExcel(): void {
    this.previewRidesExcel();
  }
}
