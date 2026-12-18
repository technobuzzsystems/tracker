import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import * as XLSX from 'xlsx';

import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';

@Component({
  selector: 'app-tracker-reports-page',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, MatIconModule, MatSnackBarModule],
  template: `
    <div class="rep-page">
      <div class="rep-head">
        <div>
          <h1>Rides, Route Time &amp; Out-of-Area Reports</h1>
          <p>Download complete Excel reports for Ride Completion, Route Time spent, and Out-of-Area Reasons</p>
        </div>
        <div class="rep-tabs">
          <button type="button" [class.active]="tab() === 'rides'" (click)="switchTab('rides')">
            <mat-icon>two_wheeler</mat-icon> Rides &amp; Route Time Report
          </button>
          <button type="button" [class.active]="tab() === 'exits'" (click)="switchTab('exits')">
            <mat-icon>wrong_location</mat-icon> Out-of-Area &amp; Reason Report
          </button>
        </div>
      </div>

      <!-- TAB 1: RIDES & ROUTE TIME REPORT -->
      @if (tab() === 'rides') {
        <div class="panel-card">
          <div class="flt-row">
            <div class="fi">
              <label>From Date</label>
              <input type="date" class="fc" [(ngModel)]="rideFilters.startDate" />
            </div>
            <div class="fi">
              <label>To Date</label>
              <input type="date" class="fc" [(ngModel)]="rideFilters.endDate" />
            </div>
            <div class="fi">
              <label>Employee</label>
              <select class="fc" [(ngModel)]="rideFilters.employeeId">
                <option value="">All Employees</option>
                @for (emp of employees(); track emp.id) {
                  <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.full_name }}</option>
                }
              </select>
            </div>
            <div class="fi">
              <label>Completion Status</label>
              <select class="fc" [(ngModel)]="rideFilters.completionStatus">
                <option value="all">All</option>
                <option value="ALL_COMPLETED">Completed All Rides ✅</option>
                <option value="INCOMPLETE">Incomplete / Pending</option>
                <option value="DELAYED">Delayed ⏰</option>
                <option value="IN_PROGRESS">In Progress</option>
              </select>
            </div>
            <div class="flt-btns">
              <button type="button" class="btn-pri" (click)="loadRidesReport()"><mat-icon>search</mat-icon> Filter</button>
              <button type="button" class="btn-xls" (click)="exportRidesExcel()" [disabled]="rideRecords().length === 0">
                <mat-icon>download</mat-icon> Export Excel
              </button>
            </div>
          </div>

          <div class="sum-strip">
            <span>Schedules: <b>{{ rideSummary().totalSchedules }}</b></span>
            <span>Rides Done: <b class="c-green">{{ rideSummary().totalCompletedRides }} / {{ rideSummary().totalTargetRides }}</b></span>
            <span>All Rides Completed: <b class="c-green">{{ rideSummary().allCompletedCount }}</b></span>
            <span>Delayed: <b class="c-red">{{ rideSummary().delayedCount }}</b></span>
            <span>Total Route Time: <b>{{ rideSummary().totalRouteMinutes }} mins</b></span>
          </div>

          @if (rideRecords().length === 0) {
            <div class="empty-box"><mat-icon>fact_check</mat-icon><p>No ride records found for the selected filters.</p></div>
          } @else {
            <div class="table-wrap">
              <table class="data-tbl">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Employee</th>
                    <th>Route / Area</th>
                    <th>Allowed Window</th>
                    <th>Rides</th>
                    <th>Actual Route Time</th>
                    <th>Status</th>
                    <th>Ride Details</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of rideRecords(); track r.id) {
                    <tr>
                      <td><strong>{{ r.schedule_date }}</strong></td>
                      <td>
                        <strong>{{ r.employee_name }}</strong>
                        <small class="d-block text-muted">{{ r.employee_code }} • {{ r.branch_name || 'Main' }}</small>
                      </td>
                      <td><span class="rt-pill">{{ r.route_name }}</span></td>
                      <td>{{ r.allowed_start_time }} – {{ r.allowed_end_time }}</td>
                      <td><strong>{{ r.completed_rides }} / {{ r.target_rides }}</strong></td>
                      <td>
                        <strong>{{ r.total_route_minutes }} mins</strong>
                        @if (r.avg_ride_minutes) {
                          <small class="d-block text-muted">Avg {{ r.avg_ride_minutes }}m / ride</small>
                        }
                      </td>
                      <td>
                        <span class="st-badge" [ngClass]="'st-' + r.completion_status">
                          {{ r.completion_status.replace('_', ' ') }}
                        </span>
                      </td>
                      <td>
                        <button type="button" class="btn-detail" (click)="selectedRideDetail.set(r)">
                          View {{ r.ride_logs?.length || 0 }} Ride(s)
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }

      <!-- TAB 2: OUT-OF-AREA & REASON REPORT -->
      @if (tab() === 'exits') {
        <div class="panel-card">
          <div class="flt-row">
            <div class="fi">
              <label>From Date</label>
              <input type="date" class="fc" [(ngModel)]="exitFilters.startDate" />
            </div>
            <div class="fi">
              <label>To Date</label>
              <input type="date" class="fc" [(ngModel)]="exitFilters.endDate" />
            </div>
            <div class="fi">
              <label>Employee</label>
              <select class="fc" [(ngModel)]="exitFilters.employeeId">
                <option value="">All Employees</option>
                @for (emp of employees(); track emp.id) {
                  <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.full_name }}</option>
                }
              </select>
            </div>
            <div class="fi">
              <label>Status</label>
              <select class="fc" [(ngModel)]="exitFilters.status">
                <option value="all">All Incidents</option>
                <option value="outside">Currently Outside</option>
                <option value="reason_submitted">Reason Submitted</option>
                <option value="reason_pending">Reason Pending</option>
                <option value="approved">Approved</option>
                <option value="flagged">Flagged</option>
              </select>
            </div>
            <div class="flt-btns">
              <button type="button" class="btn-pri" (click)="loadExitsReport()"><mat-icon>search</mat-icon> Filter</button>
              <button type="button" class="btn-xls" (click)="exportExitsExcel()" [disabled]="exitRecords().length === 0">
                <mat-icon>download</mat-icon> Export Excel
              </button>
            </div>
          </div>

          <div class="sum-strip">
            <span>Total Exits: <b>{{ exitSummary().totalExits }}</b></span>
            <span>Currently Outside: <b class="c-red">{{ exitSummary().currentlyOutside }}</b></span>
            <span>Reason Given: <b class="c-green">{{ exitSummary().withReason }}</b></span>
            <span>No Reason: <b class="c-amber">{{ exitSummary().withoutReason }}</b></span>
            <span>Duration Outside: <b>{{ exitSummary().totalOutsideMinutes }} mins</b></span>
          </div>

          @if (exitRecords().length === 0) {
            <div class="empty-box"><mat-icon>fact_check</mat-icon><p>No out-of-area incidents found.</p></div>
          } @else {
            <div class="table-wrap">
              <table class="data-tbl">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Route</th>
                    <th>Date &amp; Time</th>
                    <th>Duration</th>
                    <th>Outside Location</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of exitRecords(); track r.id) {
                    <tr>
                      <td>
                        <strong>{{ r.employee_name }}</strong>
                        <small class="d-block text-muted">{{ r.employee_code }}</small>
                      </td>
                      <td>{{ r.route_name || 'Work Area' }}</td>
                      <td>
                        <div><strong>{{ r.exit_date }}</strong></div>
                        <small class="text-muted">
                          {{ r.exit_time | date:'hh:mm a' }} →
                          @if (r.return_time) { {{ r.return_time | date:'hh:mm a' }} } @else { <b class="c-red">Still Outside</b> }
                        </small>
                      </td>
                      <td><strong>{{ r.computed_duration_minutes }}m</strong></td>
                      <td>
                        @if (r.last_outside_lat || r.exit_lat) {
                          <a [href]="'https://www.google.com/maps?q=' + (r.last_outside_lat || r.exit_lat) + ',' + (r.last_outside_lng || r.exit_lng)" target="_blank" class="map-link">
                            📍 {{ r.last_outside_address || r.exit_address || 'Map' }} ↗
                          </a>
                        }
                        <button type="button" class="btn-trail d-block mt-1" (click)="openTrail(r)">🗺️ GPS Trail ({{ r.trail_points_count || 0 }})</button>
                      </td>
                      <td>
                        @if (r.reason_category) {
                          <span class="rsn-pill">{{ r.reason_category }}</span>
                          @if (r.reason_remarks) { <small class="d-block text-muted">{{ r.reason_remarks }}</small> }
                        } @else {
                          <span class="pend-pill">No Reason</span>
                        }
                      </td>
                      <td><span class="rev-badge" [ngClass]="'rev-' + (r.admin_status || 'pending')">{{ (r.admin_status || 'pending') | uppercase }}</span></td>
                      <td style="white-space:nowrap;">
                        <button type="button" class="btn-ok" (click)="reviewExit(r, 'approved')">✓</button>
                        <button type="button" class="btn-flg" (click)="reviewExit(r, 'flagged')">⚑</button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }

      <!-- RIDE-BY-RIDE DETAIL MODAL -->
      @if (selectedRideDetail()) {
        <div class="modal-bg" (click)="selectedRideDetail.set(null)">
          <div class="modal-box" (click)="$event.stopPropagation()">
            <div class="modal-hd">
              <div>
                <h3>Ride-by-Ride Timeline</h3>
                <small>{{ selectedRideDetail()!.employee_name }} • {{ selectedRideDetail()!.route_name }} ({{ selectedRideDetail()!.schedule_date }})</small>
              </div>
              <button type="button" class="cls-x" (click)="selectedRideDetail.set(null)"><mat-icon>close</mat-icon></button>
            </div>
            <div class="modal-bd">
              @for (rl of selectedRideDetail()!.ride_logs; track rl.id) {
                <div class="rl-item">
                  <div class="rl-top">
                    <strong>Ride #{{ rl.ride_number }}</strong>
                    <span class="st-badge" [ngClass]="rl.status === 'completed' ? (rl.is_on_time ? 'st-ALL_COMPLETED' : 'st-COMPLETED_LATE') : 'st-IN_PROGRESS'">
                      {{ rl.status === 'completed' ? (rl.is_on_time ? '✅ ON TIME' : '⏰ DELAYED') : '🔄 IN PROGRESS' }}
                    </span>
                  </div>
                  <div class="rl-meta">
                    <span>Start: <b>{{ rl.started_at | date:'hh:mm:ss a' }}</b></span>
                    <span>End: <b>{{ rl.completed_at ? (rl.completed_at | date:'hh:mm:ss a') : 'Running...' }}</b></span>
                    <span>Duration: <b>{{ rl.duration_minutes }} min</b></span>
                  </div>
                  @if (rl.start_address) { <small class="d-block text-muted">Start Loc: {{ rl.start_address }}</small> }
                  @if (rl.end_address) { <small class="d-block text-muted">End Loc: {{ rl.end_address }}</small> }
                  @if (rl.remarks) { <small class="d-block"><b>Note:</b> {{ rl.remarks }}</small> }
                </div>
              } @empty {
                <p class="text-muted">Employee has not started any rides on this schedule yet.</p>
              }
            </div>
          </div>
        </div>
      }

      <!-- GPS TRAIL MODAL -->
      @if (trailData()) {
        <div class="modal-bg" (click)="trailData.set(null)">
          <div class="modal-box" (click)="$event.stopPropagation()">
            <div class="modal-hd">
              <div>
                <h3>GPS Movement Trail</h3>
                <small>{{ trailData()!.exitRecord.employee_name }} ({{ trailData()!.exitRecord.employee_code }})</small>
              </div>
              <button type="button" class="cls-x" (click)="trailData.set(null)"><mat-icon>close</mat-icon></button>
            </div>
            <div class="modal-bd">
              @for (pt of trailData()!.trail; track pt.id) {
                <div class="rl-item">
                  <strong>{{ pt.recorded_at | date:'hh:mm:ss a' }} — {{ pt.distance_from_area_m }}m from route</strong>
                  <div class="rl-meta">
                    <span>{{ pt.address || (pt.latitude + ', ' + pt.longitude) }}</span>
                    <a [href]="'https://www.google.com/maps?q=' + pt.latitude + ',' + pt.longitude" target="_blank" class="map-link">Map ↗</a>
                  </div>
                </div>
              } @empty {
                <p class="text-muted">No GPS trail points recorded.</p>
              }
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .rep-page { display: flex; flex-direction: column; gap: 16px; }
    .rep-head { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    .rep-head h1 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    .rep-head p { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; }
    .rep-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
    .rep-tabs button { border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 9px 14px; border-radius: 10px; font-weight: 700; font-size: 0.82rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .rep-tabs button.active { background: #059669; color: #fff; border-color: #059669; }

    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }
    .flt-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; margin-bottom: 14px; }
    .fi { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 145px; }
    .fi label { font-size: 0.75rem; font-weight: 700; color: #475569; }
    .fc { padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.83rem; background: #fff; }
    .flt-btns { display: flex; gap: 8px; }
    .btn-pri { border: none; background: #059669; color: #fff; padding: 9px 16px; border-radius: 9px; font-weight: 700; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .btn-xls { border: none; background: #0f172a; color: #fff; padding: 9px 15px; border-radius: 9px; font-weight: 700; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .btn-xls:disabled { opacity: 0.45; cursor: not-allowed; }

    .sum-strip { display: flex; flex-wrap: wrap; gap: 16px; padding: 10px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 14px; font-size: 0.83rem; color: #334155; }
    .c-green { color: #16a34a; } .c-red { color: #dc2626; } .c-amber { color: #d97706; }

    .empty-box { text-align: center; padding: 38px 16px; color: #64748b; }
    .empty-box mat-icon { font-size: 42px; width: 42px; height: 42px; color: #cbd5e1; }
    .table-wrap { overflow-x: auto; }
    .data-tbl { width: 100%; border-collapse: collapse; font-size: 0.83rem; }
    .data-tbl th { text-align: left; padding: 10px 11px; background: #f8fafc; color: #64748b; font-size: 0.72rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .data-tbl td { padding: 11px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .rt-pill { background: #eef2ff; color: #4338ca; padding: 3px 9px; border-radius: 8px; font-weight: 700; font-size: 0.76rem; }
    .st-badge { padding: 3px 8px; border-radius: 8px; font-size: 0.71rem; font-weight: 800; white-space: nowrap; }
    .st-ALL_COMPLETED { background: #dcfce7; color: #15803d; }
    .st-COMPLETED_LATE { background: #fef3c7; color: #b45309; }
    .st-IN_PROGRESS { background: #e0f2fe; color: #0369a1; }
    .st-DELAYED { background: #fee2e2; color: #b91c1c; }
    .st-NOT_STARTED { background: #f1f5f9; color: #475569; }
    .btn-detail, .btn-trail { border: 1px solid #bfdbfe; background: #eff6ff; color: #1d4ed8; padding: 4px 9px; border-radius: 7px; font-size: 0.74rem; font-weight: 700; cursor: pointer; }
    .map-link { color: #2563eb; text-decoration: none; font-weight: 600; font-size: 0.79rem; }
    .rsn-pill { background: #e0f2fe; color: #0369a1; padding: 3px 8px; border-radius: 7px; font-size: 0.74rem; font-weight: 700; }
    .pend-pill { background: #fee2e2; color: #dc2626; padding: 3px 8px; border-radius: 7px; font-size: 0.73rem; font-weight: 700; }
    .rev-badge { padding: 3px 8px; border-radius: 7px; font-size: 0.71rem; font-weight: 800; }
    .rev-pending { background: #fef3c7; color: #b45309; }
    .rev-approved { background: #dcfce7; color: #15803d; }
    .rev-flagged { background: #fee2e2; color: #b91c1c; }
    .btn-ok, .btn-flg { border: none; width: 28px; height: 28px; border-radius: 6px; font-weight: 700; cursor: pointer; margin-right: 4px; }
    .btn-ok { background: #dcfce7; color: #15803d; }
    .btn-flg { background: #fee2e2; color: #dc2626; }

    .modal-bg { position: fixed; inset: 0; background: rgba(15,23,42,0.68); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-box { background: #fff; width: 100%; max-width: 560px; max-height: 82vh; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
    .modal-hd { padding: 15px 18px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; }
    .modal-hd h3 { margin: 0; font-size: 1.02rem; font-weight: 800; }
    .cls-x { border: none; background: #f1f5f9; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .modal-bd { padding: 16px 18px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
    .rl-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 11px; padding: 11px 13px; }
    .rl-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
    .rl-meta { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.8rem; color: #334155; margin-bottom: 4px; }
  `]
})
export class TrackerReportsPageComponent implements OnInit {
  private trackingService = inject(WorkAreaTrackingService);
  private snackBar = inject(MatSnackBar);

  tab = signal<'rides' | 'exits'>('rides');
  employees = signal<any[]>([]);

  rideFilters = { startDate: this.todayYMD(), endDate: this.todayYMD(), employeeId: '', completionStatus: 'all' };
  rideSummary = signal({ totalSchedules: 0, totalTargetRides: 0, totalCompletedRides: 0, allCompletedCount: 0, delayedCount: 0, totalRouteMinutes: 0 });
  rideRecords = signal<any[]>([]);
  selectedRideDetail = signal<any | null>(null);

  exitFilters = { startDate: this.todayYMD(), endDate: this.todayYMD(), employeeId: '', status: 'all' };
  exitSummary = signal({ totalExits: 0, currentlyOutside: 0, withReason: 0, withoutReason: 0, totalOutsideMinutes: 0 });
  exitRecords = signal<any[]>([]);
  trailData = signal<any | null>(null);

  ngOnInit(): void {
    this.trackingService.listTrackingEmployees().subscribe({
      next: (res) => { if (res?.success) this.employees.set(res.data?.employees || []); },
      error: () => {}
    });
    this.loadRidesReport();
    this.loadExitsReport();
  }

  private todayYMD(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  switchTab(t: 'rides' | 'exits'): void {
    this.tab.set(t);
    if (t === 'rides') this.loadRidesReport();
    else this.loadExitsReport();
  }

  loadRidesReport(): void {
    this.trackingService.getRidesReport(this.rideFilters).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.rideSummary.set(res.data.summary);
          this.rideRecords.set(res.data.records || []);
        }
      },
      error: () => {}
    });
  }

  loadExitsReport(): void {
    this.trackingService.getReport(this.exitFilters).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.exitSummary.set(res.data.summary);
          this.exitRecords.set(res.data.records || []);
        }
      },
      error: () => {}
    });
  }

  openTrail(r: any): void {
    this.trackingService.getExitTrail(r.id).subscribe({
      next: (res) => { if (res?.success) this.trailData.set(res.data); },
      error: () => {}
    });
  }

  reviewExit(r: any, status: 'approved' | 'flagged'): void {
    this.trackingService.reviewExit(r.id, status).subscribe({
      next: () => { this.snackBar.open(`Marked as ${status}`, 'OK', { duration: 2500 }); this.loadExitsReport(); },
      error: () => {}
    });
  }

  exportRidesExcel(): void {
    const rows = this.rideRecords().map((r) => ({
      Date: r.schedule_date,
      'Employee Code': r.employee_code,
      'Employee Name': r.employee_name,
      Branch: r.branch_name || '',
      'Route / Area': r.route_name,
      'Allowed Window': `${r.allowed_start_time} - ${r.allowed_end_time}`,
      'Target Rides': r.target_rides,
      'Completed Rides': r.completed_rides,
      'Total Route Time (Mins)': r.total_route_minutes,
      'Avg Ride Time (Mins)': r.avg_ride_minutes,
      'On-Time Rides': r.on_time_rides,
      'Delayed Rides': r.delayed_rides,
      'Completion Status': r.completion_status
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rides & Route Time');
    XLSX.writeFile(wb, `Rides_Route_Time_Report_${this.rideFilters.startDate}_to_${this.rideFilters.endDate}.xlsx`);
  }

  exportExitsExcel(): void {
    const rows = this.exitRecords().map((r) => ({
      Date: r.exit_date,
      'Employee Code': r.employee_code,
      'Employee Name': r.employee_name,
      Route: r.route_name || '',
      'Exit Time': r.exit_time ? new Date(r.exit_time).toLocaleTimeString('en-IN') : '',
      'Return Time': r.return_time ? new Date(r.return_time).toLocaleTimeString('en-IN') : 'Still Outside',
      'Duration Outside (Mins)': r.computed_duration_minutes,
      Location: r.last_outside_address || r.exit_address || '',
      Reason: r.reason_category || 'No Reason',
      Remarks: r.reason_remarks || '',
      Status: (r.admin_status || 'pending').toUpperCase()
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Out of Area Exits');
    XLSX.writeFile(wb, `Out_Of_Area_Report_${this.exitFilters.startDate}_to_${this.exitFilters.endDate}.xlsx`);
  }
}
