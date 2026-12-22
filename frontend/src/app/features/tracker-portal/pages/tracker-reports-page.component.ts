import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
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
                <button type="button" class="btn-xls" (click)="downloadOfficial('excel')"><mat-icon>table_view</mat-icon> Excel</button>
                <button type="button" class="btn-pdf" (click)="downloadOfficial('pdf')"><mat-icon>picture_as_pdf</mat-icon> PDF</button>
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
              <button type="button" class="btn-xls" (click)="exportRidesExcel()" [disabled]="rideRecords().length === 0">
                <mat-icon>download</mat-icon> Export Excel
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
  `]
})
export class TrackerReportsPageComponent implements OnInit {
  private tracking = inject(WorkAreaTrackingService);
  private ops = inject(FieldOperationsService);
  private snack = inject(MatSnackBar);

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

  downloadOfficial(format: 'excel' | 'pdf'): void {
    this.ops.downloadReport(this.officialFilters, format);
    this.snack.open(`Downloading ${this.selectedCode()} as ${format.toUpperCase()}...`, 'OK', { duration: 2500 });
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

  exportRidesExcel(): void {
    const ws = XLSX.utils.json_to_sheet(this.rideRecords());
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rides');
    XLSX.writeFile(wb, `Siddhivinayak_Rides_${this.today}.xlsx`);
  }
}
