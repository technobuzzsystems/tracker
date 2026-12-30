import { Component, Input, Output, EventEmitter, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';
import { MonthlyAttendanceReportModalComponent } from './monthly-attendance-report-modal.component';

@Component({
  selector: 'app-employee-overview-modal',
  standalone: true,
  imports: [CommonModule, DatePipe, FormsModule, RouterModule, MatIconModule, MatSnackBarModule, MonthlyAttendanceReportModalComponent],
  template: `
    <div class="eo-backdrop" (click)="close.emit()">
      <div class="eo-modal" (click)="$event.stopPropagation()">
        <div class="eo-head">
          <div>
            <h2>{{ data()?.employee?.full_name || 'Employee Profile' }}</h2>
            <small>
              {{ data()?.employee?.employee_code || '—' }}
              • {{ data()?.employee?.branch_name || 'Main Branch' }}
              • Sup: <b>{{ data()?.employee?.supervisor_name || 'Admin' }}</b>
            </small>
          </div>
          <button type="button" class="eo-close" (click)="close.emit()"><mat-icon>close</mat-icon></button>
        </div>

        <div class="eo-tabs">
          <button type="button" [class.active]="tab() === 'profile'" (click)="tab.set('profile')">Profile &amp; Actions</button>
          <button type="button" [class.active]="tab() === 'face'" (click)="tab.set('face')">Face &amp; Logs</button>
          <button type="button" [class.active]="tab() === 'attendance'" (click)="tab.set('attendance')">Attendance ({{ data()?.recentAttendance?.length || 0 }})</button>
          <button type="button" [class.active]="tab() === 'routes'" (click)="tab.set('routes')">Routes ({{ data()?.routes?.length || 0 }})</button>
        </div>

        <div class="eo-body">
          @if (loading()) {
            <div class="eo-empty">Loading employee details...</div>
          } @else if (data(); as d) {
            @if (tab() === 'profile') {
              <div class="eo-grid">
                <div class="eo-card">
                  <h4>Basic Details</h4>
                  <div class="eo-kv"><span>Phone:</span> <b>{{ d.employee.phone || '—' }}</b></div>
                  <div class="eo-kv"><span>Email:</span> <b>{{ d.employee.email || '—' }}</b></div>
                  <div class="eo-kv"><span>Login ID:</span> <b>{{ d.employee.tracker_username || d.employee.employee_code }}</b></div>
                  <div class="eo-kv"><span>Department:</span> <b>{{ d.employee.department_name || '—' }}</b></div>
                  <div class="eo-kv"><span>Active Phone:</span> <b>{{ d.employee.active_device_name || d.employee.registered_device_name || 'Not bound' }}</b></div>
                  @if (d.employee.active_session_id) {
                    <button type="button" class="btn-outline-red mt-10" (click)="resetDevice()">Reset Device Lock (Logout Phone)</button>
                  }
                </div>

                <div class="eo-card">
                  <h4>Assign / Change Supervisor</h4>
                  <select class="eo-select" [(ngModel)]="selectedSupervisorId">
                    <option value="">Admin (No specific supervisor)</option>
                    @for (sup of d.supervisors; track sup.id) {
                      <option [value]="sup.id">{{ sup.full_name }} ({{ sup.role }})</option>
                    }
                  </select>
                  <button type="button" class="btn-primary mt-10" [disabled]="savingSup()" (click)="saveSupervisor()">
                    {{ savingSup() ? 'Saving...' : 'Save Supervisor' }}
                  </button>

                  <h4 style="margin-top:16px;">Quick Links</h4>
                  <div class="eo-quick-links">
                    <a routerLink="/tracker/routes" [queryParams]="{ employeeId: d.employee.id }" (click)="close.emit()" class="btn-link">
                      <mat-icon>alt_route</mat-icon> Assign Route
                    </a>
                    <a routerLink="/tracker/live-map" (click)="close.emit()" class="btn-link">
                      <mat-icon>map</mat-icon> Live Map
                    </a>
                  </div>
                </div>
              </div>

              @if (d.activeSession; as s) {
                <div class="eo-card mt-12">
                  <h4>Live Tracking Now</h4>
                  <div class="eo-kv">
                    <span>Zone Status:</span>
                    <b [style.color]="s.current_zone_status === 'outside' ? '#dc2626' : '#16a34a'">
                      {{ s.current_zone_status | uppercase }} ({{ s.last_distance_m ?? 0 }}m)
                    </b>
                  </div>
                  <div class="eo-kv"><span>Location:</span> <b>{{ s.last_address || (s.last_lat + ', ' + s.last_lng) }}</b></div>
                  <div class="eo-kv"><span>Last Ping:</span> <b>{{ s.last_ping_at | date:'dd MMM, hh:mm a' }}</b></div>
                </div>
              }
            }

            @if (tab() === 'face') {
              <div class="eo-card" style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:12px;">
                @if (d.employee.registered_face_photo) {
                  <img [src]="d.employee.registered_face_photo" alt="Registered Face" style="width:84px;height:84px;border-radius:12px;object-fit:cover;border:2px solid #16a34a;" />
                } @else {
                  <div style="width:84px;height:84px;border-radius:12px;background:#fef2f2;border:2px dashed #ef4444;display:flex;align-items:center;justify-content:center;color:#dc2626;font-size:11px;font-weight:800;text-align:center;">No Face</div>
                }
                <div>
                  <div style="font-weight:800;font-size:1rem;">
                    {{ d.employee.has_face_descriptor ? '✅ Face Registered' : '❌ Face Not Registered' }}
                  </div>
                  <small style="color:#64748b;">Enrollment Status: <b>{{ (d.employee.face_status || 'none') | uppercase }}</b></small>
                </div>
              </div>
              <div class="eo-card">
                <h4>Recent Face Scan Logs</h4>
                @for (l of d.recentFaceLogs; track l.id) {
                  <div class="eo-log-row">
                    @if (l.photo_data) {
                      <img [src]="l.photo_data" alt="Scan" style="width:42px;height:42px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;" />
                    }
                    <div style="flex:1;">
                      <div style="font-size:0.8rem;">
                        <b>{{ l.attempt_type }}</b> •
                        <span [style.color]="l.status === 'success' ? '#16a34a' : '#dc2626'" style="font-weight:800;">{{ l.status | uppercase }}</span>
                        @if (l.match_confidence != null) { <span> ({{ l.match_confidence }}%)</span> }
                      </div>
                      <small style="color:#64748b;display:block;">{{ l.attempted_at | date:'dd MMM, hh:mm a' }} — {{ l.reason || '' }}</small>
                    </div>
                  </div>
                } @empty {
                  <div class="eo-empty">No face scan logs yet.</div>
                }
              </div>
            }

            @if (tab() === 'attendance') {
              <div style="display:flex;justify-content:flex-end;margin-bottom:10px;">
                <button type="button" (click)="showMonthlyReport.set(true)"
                        style="border:none;background:#0f766e;color:#fff;padding:7px 12px;border-radius:8px;font-size:0.79rem;font-weight:700;cursor:pointer;">
                  📊 Monthly Attendance &amp; Route-Hours Report
                </button>
              </div>
              <div class="eo-card" style="overflow-x:auto;">
                <table class="eo-tbl">
                  <thead>
                    <tr><th>Date</th><th>Status</th><th>Punch In</th><th>Punch Out</th><th>Source</th></tr>
                  </thead>
                  <tbody>
                    @for (a of d.recentAttendance; track a.date) {
                      <tr>
                        <td><b>{{ a.date | date:'dd MMM yyyy' }}</b></td>
                        <td><span class="eo-badge" [class.ok]="a.status === 'present'">{{ a.status | uppercase }}</span></td>
                        <td>
                          <div style="display:flex;align-items:center;gap:6px;">
                            @if (a.check_in_photo) {
                              <img [src]="a.check_in_photo" alt="In" style="width:34px;height:34px;border-radius:6px;object-fit:cover;" />
                            }
                            <span>{{ a.check_in || '—' }}</span>
                          </div>
                        </td>
                        <td>
                          <div style="display:flex;align-items:center;gap:6px;">
                            @if (a.check_out_photo) {
                              <img [src]="a.check_out_photo" alt="Out" style="width:34px;height:34px;border-radius:6px;object-fit:cover;" />
                            }
                            <span>{{ a.check_out || '—' }}</span>
                          </div>
                        </td>
                        <td><small>{{ a.verification_source || '—' }}</small></td>
                      </tr>
                    } @empty {
                      <tr><td colspan="5" class="eo-empty">No attendance records found.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }

            @if (tab() === 'routes') {
              <div class="eo-card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
                  <h4 style="margin:0;">Assigned Active Routes</h4>
                  <a routerLink="/tracker/routes" [queryParams]="{ employeeId: d.employee.id }" (click)="close.emit()" class="btn-primary" style="text-decoration:none;">+ Assign New Route</a>
                </div>
                @for (rt of d.routes; track rt.id) {
                  <div class="eo-route-row">
                    <div>
                      <strong>{{ rt.route_name }}</strong>
                      <small style="display:block;color:#64748b;">
                        {{ rt.route_type === 'path' ? 'Drawn / Walked Path' : 'Circle Area' }}
                        • Buffer: {{ rt.radius_m }}m
                        • Mode: {{ rt.coverage_mode === 'inside_route' ? 'Inside Route (Circle + Sub-routes)' : 'On Route (Exact)' }}
                      </small>
                    </div>
                  </div>
                } @empty {
                  <div class="eo-empty">No routes assigned yet.</div>
                }
              </div>
            }
          } @else {
            <div class="eo-empty">Could not load employee details.</div>
          }
        </div>
      </div>
    </div>
    @if (showMonthlyReport()) {
      <app-monthly-attendance-report-modal
        [initialEmployeeId]="employeeId"
        [employeeName]="data()?.employee?.full_name || null"
        (close)="showMonthlyReport.set(false)">
      </app-monthly-attendance-report-modal>
    }
  `,
  styles: [`
    .eo-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.65); z-index: 10500; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .eo-modal { background: #f8fafc; width: 100%; max-width: 760px; max-height: 90vh; border-radius: 18px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.35); }
    .eo-head { background: #0f172a; color: #fff; padding: 16px 20px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .eo-head h2 { margin: 0; font-size: 1.15rem; font-weight: 800; }
    .eo-head small { color: #cbd5e1; font-size: 0.78rem; }
    .eo-close { border: none; background: rgba(255,255,255,0.14); color: #fff; border-radius: 10px; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
    .eo-tabs { display: flex; gap: 4px; padding: 10px 14px 0; background: #fff; border-bottom: 1px solid #e2e8f0; overflow-x: auto; }
    .eo-tabs button { border: none; background: transparent; padding: 9px 13px; font-weight: 700; font-size: 0.82rem; color: #64748b; border-bottom: 2.5px solid transparent; cursor: pointer; white-space: nowrap; }
    .eo-tabs button.active { color: #0f172a; border-bottom-color: #16a34a; }
    .eo-body { padding: 14px; overflow-y: auto; flex: 1; }
    .eo-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    @media (max-width: 640px) { .eo-grid { grid-template-columns: 1fr; } }
    .eo-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; }
    .eo-card h4 { margin: 0 0 10px; font-size: 0.85rem; font-weight: 800; color: #0f172a; }
    .eo-kv { display: flex; justify-content: space-between; gap: 8px; font-size: 0.82rem; padding: 4px 0; border-bottom: 1px dashed #f1f5f9; }
    .eo-kv span { color: #64748b; }
    .eo-select { width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.84rem; }
    .btn-primary { border: none; background: #16a34a; color: #fff; padding: 8px 14px; border-radius: 8px; font-weight: 700; font-size: 0.82rem; cursor: pointer; }
    .btn-outline-red { border: 1px solid #ef4444; background: #fef2f2; color: #dc2626; padding: 7px 12px; border-radius: 8px; font-weight: 700; font-size: 0.78rem; cursor: pointer; }
    .eo-quick-links { display: flex; gap: 8px; flex-wrap: wrap; }
    .btn-link { display: inline-flex; align-items: center; gap: 4px; padding: 7px 11px; background: #eff6ff; color: #1d4ed8; border-radius: 8px; text-decoration: none; font-size: 0.8rem; font-weight: 700; }
    .btn-link mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .mt-10 { margin-top: 10px; }
    .mt-12 { margin-top: 12px; }
    .eo-log-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid #f1f5f9; }
    .eo-route-row { padding: 9px 0; border-bottom: 1px solid #f1f5f9; font-size: 0.84rem; }
    .eo-tbl { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    .eo-tbl th { text-align: left; padding: 7px 8px; background: #f8fafc; color: #64748b; font-size: 0.72rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; }
    .eo-tbl td { padding: 8px; border-bottom: 1px solid #f1f5f9; }
    .eo-badge { padding: 2px 7px; border-radius: 6px; font-size: 0.7rem; font-weight: 800; background: #fee2e2; color: #b91c1c; }
    .eo-badge.ok { background: #dcfce7; color: #15803d; }
    .eo-empty { text-align: center; padding: 24px 12px; color: #64748b; font-size: 0.84rem; }
  `]
})
export class EmployeeOverviewModalComponent implements OnInit {
  @Input({ required: true }) employeeId!: string;
  @Output() close = new EventEmitter<void>();
  @Output() changed = new EventEmitter<void>();

  private tracking = inject(WorkAreaTrackingService);
  private snack = inject(MatSnackBar);

  tab = signal<'profile' | 'face' | 'attendance' | 'routes'>('profile');
  loading = signal(true);
  savingSup = signal(false);
  showMonthlyReport = signal(false);
  data = signal<any>(null);
  selectedSupervisorId = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.tracking.getEmployeeOverview(this.employeeId).subscribe({
      next: (r) => {
        this.loading.set(false);
        this.data.set(r?.data || null);
        this.selectedSupervisorId = r?.data?.employee?.supervisor_id || '';
      },
      error: () => {
        this.loading.set(false);
        this.snack.open('Failed to load employee profile.', 'OK', { duration: 3000 });
      }
    });
  }

  saveSupervisor(): void {
    this.savingSup.set(true);
    this.tracking.assignEmployeeSupervisor(this.employeeId, this.selectedSupervisorId || null).subscribe({
      next: (r) => {
        this.savingSup.set(false);
        this.snack.open(r?.message || 'Supervisor updated!', 'OK', { duration: 3000 });
        this.changed.emit();
        this.load();
      },
      error: (e) => {
        this.savingSup.set(false);
        this.snack.open(e?.error?.message || 'Failed to update supervisor.', 'OK', { duration: 3500 });
      }
    });
  }

  resetDevice(): void {
    if (!confirm('Logout this employee from their active phone so they can log in on a new phone?')) return;
    this.tracking.resetEmployeeDevice(this.employeeId).subscribe({
      next: () => {
        this.snack.open('Device lock reset! Employee can now log in on a new phone.', 'OK', { duration: 3500 });
        this.changed.emit();
        this.load();
      },
      error: () => this.snack.open('Failed to reset device lock.', 'OK', { duration: 3000 })
    });
  }
}
