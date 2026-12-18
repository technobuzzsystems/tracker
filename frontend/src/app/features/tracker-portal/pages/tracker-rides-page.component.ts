import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { WorkAreaTrackingService, AssignedWorkAreaRoute } from '../../attendance/services/work-area-tracking.service';

@Component({
  selector: 'app-tracker-rides-page',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, MatIconModule, MatSnackBarModule],
  template: `
    <div class="rd-page">
      <div class="rd-head">
        <div>
          <h1>Assign &amp; Track Employee Rides</h1>
          <p>Assign target rides per route &amp; time window (e.g. EMP001 → 3 Rides on Kothrud between 09:00 – 18:00)</p>
        </div>
        <button type="button" class="btn-ref" (click)="loadSchedules()">
          <mat-icon>refresh</mat-icon> Refresh
        </button>
      </div>

      <div class="rd-split">
        <!-- Left: Assign / Edit Ride Schedule Form -->
        <div class="panel-card">
          <h3 class="form-title">
            <mat-icon>two_wheeler</mat-icon>
            {{ editingId ? 'Edit Ride Schedule' : 'Assign Rides to Employee' }}
          </h3>

          <div class="fg">
            <label>Employee *</label>
            <select class="fc" [(ngModel)]="form.employeeId" (ngModelChange)="onEmployeeChange($event)" [disabled]="!!editingId">
              <option value="">-- Select Employee --</option>
              @for (emp of employees(); track emp.id) {
                <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.full_name }}</option>
              }
            </select>
          </div>

          <div class="fg">
            <label>Assigned Route / Area *</label>
            <select class="fc" [(ngModel)]="form.workAreaId" [disabled]="!!editingId">
              <option value="ALL">All Assigned Routes</option>
              @for (rt of selectedEmployeeRoutes(); track rt.id) {
                <option [value]="rt.id">{{ rt.route_name }} ({{ rt.radius_m }}m)</option>
              }
            </select>
            @if (form.employeeId && selectedEmployeeRoutes().length === 0) {
              <small class="warn-txt">Tip: Assign a route first under "Assign Routes" for GPS route matching.</small>
            }
          </div>

          <div class="row-2">
            <div class="fg">
              <label>Schedule Date *</label>
              <input type="date" class="fc" [(ngModel)]="form.scheduleDate" [disabled]="!!editingId" />
            </div>
            @if (!editingId) {
              <div class="fg">
                <label>Repeat Until (Optional)</label>
                <input type="date" class="fc" [(ngModel)]="form.endDate" />
              </div>
            }
          </div>

          <div class="row-2">
            <div class="fg">
              <label>Number of Rides *</label>
              <input type="number" min="1" max="50" class="fc" [(ngModel)]="form.targetRides" placeholder="e.g. 3" />
            </div>
            <div class="fg">
              <label>Max Mins / Ride (Optional)</label>
              <input type="number" min="5" class="fc" [(ngModel)]="form.maxMinutesPerRide" placeholder="e.g. 90" />
            </div>
          </div>

          <div class="row-2">
            <div class="fg">
              <label>Allowed Start Time *</label>
              <input type="time" class="fc" [(ngModel)]="form.allowedStartTime" />
            </div>
            <div class="fg">
              <label>Allowed End Time *</label>
              <input type="time" class="fc" [(ngModel)]="form.allowedEndTime" />
            </div>
          </div>

          <div class="fg">
            <label>Instructions / Notes (Optional)</label>
            <input type="text" class="fc" [(ngModel)]="form.notes" placeholder="e.g. Complete 3 delivery rounds before 6 PM" />
          </div>

          <div class="form-actions">
            @if (editingId) {
              <button type="button" class="btn-sec" (click)="resetForm()">Cancel</button>
            }
            <button type="button" class="btn-pri" [disabled]="isSaving()" (click)="saveSchedule()">
              <mat-icon>save</mat-icon>
              {{ isSaving() ? 'Saving...' : (editingId ? 'Update Rides' : 'Assign Rides') }}
            </button>
          </div>
        </div>

        <!-- Right: Scheduled Rides List & Live Progress -->
        <div class="panel-card">
          <div class="panel-head">
            <h3>Scheduled Employee Rides ({{ schedules().length }})</h3>
            <div class="flt-bar">
              <input type="date" class="fc-sm" [(ngModel)]="filterStartDate" (ngModelChange)="loadSchedules()" />
              <span>to</span>
              <input type="date" class="fc-sm" [(ngModel)]="filterEndDate" (ngModelChange)="loadSchedules()" />
              <select class="fc-sm" [(ngModel)]="filterEmployeeId" (ngModelChange)="loadSchedules()">
                <option value="">All Employees</option>
                @for (emp of employees(); track emp.id) {
                  <option [value]="emp.id">{{ emp.employee_code }} — {{ emp.full_name }}</option>
                }
              </select>
            </div>
          </div>

          @if (schedules().length === 0) {
            <div class="empty-box">
              <mat-icon>two_wheeler</mat-icon>
              <p>No ride schedules assigned for the selected date range.</p>
            </div>
          } @else {
            <div class="table-wrap">
              <table class="data-tbl">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Route &amp; Date</th>
                    <th>Time Window</th>
                    <th>Rides Completed</th>
                    <th>Route Time</th>
                    <th>Status</th>
                    <th style="text-align:right;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (sc of schedules(); track sc.id) {
                    <tr>
                      <td>
                        <strong>{{ sc.employee_name }}</strong>
                        <small class="d-block text-muted">{{ sc.employee_code }}</small>
                      </td>
                      <td>
                        <span class="rt-pill">{{ sc.route_name }}</span>
                        <small class="d-block text-muted mt-1">{{ sc.schedule_date }}</small>
                      </td>
                      <td>
                        <strong>{{ sc.allowed_start_time }} – {{ sc.allowed_end_time }}</strong>
                        @if (sc.max_minutes_per_ride) {
                          <small class="d-block text-muted">Max {{ sc.max_minutes_per_ride }}m/ride</small>
                        }
                      </td>
                      <td>
                        <strong>{{ sc.completed_rides }} / {{ sc.target_rides }}</strong>
                        <div class="ride-mini-pills">
                          @for (rl of sc.ride_logs; track rl.id) {
                            <span class="rl-chip" [class.rl-done]="rl.status === 'completed'" [class.rl-late]="rl.status === 'completed' && !rl.is_on_time">
                              #{{ rl.ride_number }}: {{ rl.status === 'completed' ? (rl.duration_minutes + 'm') : 'Live' }}
                            </span>
                          }
                        </div>
                      </td>
                      <td>
                        <strong>{{ sc.total_route_minutes }} min</strong>
                        @if (sc.first_started_at) {
                          <small class="d-block text-muted">Start: {{ sc.first_started_at | date:'hh:mm a' }}</small>
                        }
                      </td>
                      <td>
                        <span class="st-badge" [ngClass]="'st-' + sc.completion_status">
                          {{ sc.completion_status.replace('_', ' ') }}
                        </span>
                      </td>
                      <td style="text-align:right; white-space:nowrap;">
                        <button type="button" class="btn-edit" (click)="editSchedule(sc)"><mat-icon>edit</mat-icon></button>
                        <button type="button" class="btn-del" (click)="deleteSchedule(sc)"><mat-icon>delete</mat-icon></button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .rd-page { display: flex; flex-direction: column; gap: 16px; }
    .rd-head { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    .rd-head h1 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    .rd-head p { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; }
    .btn-ref { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 13px; border-radius: 10px; font-weight: 600; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

    .rd-split { display: grid; grid-template-columns: 400px 1fr; gap: 18px; align-items: start; }
    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }
    .panel-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
    .panel-head h3 { margin: 0; font-size: 1rem; font-weight: 800; color: #0f172a; }
    .flt-bar { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 0.8rem; color: #64748b; }
    .fc-sm { padding: 6px 9px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.8rem; background: #fff; }

    .form-title { margin: 0 0 14px; font-size: 1.02rem; font-weight: 800; display: flex; align-items: center; gap: 6px; color: #0f172a; }
    .form-title mat-icon { color: #059669; }
    .fg { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
    .fg label { font-size: 0.77rem; font-weight: 700; color: #334155; }
    .fc { padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.85rem; width: 100%; box-sizing: border-box; background: #fff; }
    .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .warn-txt { color: #d97706; font-size: 0.73rem; }
    .form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
    .btn-pri { border: none; background: #059669; color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 700; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-sec { border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 10px 14px; border-radius: 10px; font-weight: 600; cursor: pointer; }

    .empty-box { text-align: center; padding: 40px 16px; color: #64748b; }
    .empty-box mat-icon { font-size: 44px; width: 44px; height: 44px; color: #cbd5e1; }
    .table-wrap { overflow-x: auto; }
    .data-tbl { width: 100%; border-collapse: collapse; font-size: 0.83rem; }
    .data-tbl th { text-align: left; padding: 10px 11px; background: #f8fafc; color: #64748b; font-size: 0.72rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; white-space: nowrap; }
    .data-tbl td { padding: 11px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .rt-pill { background: #eef2ff; color: #4338ca; padding: 3px 9px; border-radius: 8px; font-weight: 700; font-size: 0.76rem; }
    .ride-mini-pills { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
    .rl-chip { background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 6px; font-size: 0.7rem; font-weight: 700; }
    .rl-chip.rl-done { background: #dcfce7; color: #15803d; }
    .rl-chip.rl-late { background: #fef3c7; color: #b45309; }
    .st-badge { padding: 3px 8px; border-radius: 8px; font-size: 0.71rem; font-weight: 800; white-space: nowrap; }
    .st-ALL_COMPLETED { background: #dcfce7; color: #15803d; }
    .st-COMPLETED_LATE { background: #fef3c7; color: #b45309; }
    .st-IN_PROGRESS { background: #e0f2fe; color: #0369a1; }
    .st-DELAYED { background: #fee2e2; color: #b91c1c; }
    .st-NOT_STARTED { background: #f1f5f9; color: #475569; }
    .btn-edit, .btn-del { border: none; width: 30px; height: 30px; border-radius: 7px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; margin-left: 4px; }
    .btn-edit { background: #eef2ff; color: #4f46e5; }
    .btn-del { background: #fee2e2; color: #dc2626; }

    @media (max-width: 1024px) { .rd-split { grid-template-columns: 1fr; } }
  `]
})
export class TrackerRidesPageComponent implements OnInit {
  private trackingService = inject(WorkAreaTrackingService);
  private snackBar = inject(MatSnackBar);

  employees = signal<any[]>([]);
  allRoutes = signal<AssignedWorkAreaRoute[]>([]);
  schedules = signal<any[]>([]);
  isSaving = signal(false);

  editingId: string | null = null;
  filterStartDate = this.todayYMD();
  filterEndDate = this.todayYMD();
  filterEmployeeId = '';

  form = {
    employeeId: '',
    workAreaId: 'ALL',
    scheduleDate: this.todayYMD(),
    endDate: '',
    targetRides: 3,
    allowedStartTime: '09:00',
    allowedEndTime: '18:00',
    maxMinutesPerRide: null as number | null,
    notes: ''
  };

  private _empId = signal('');
  selectedEmployeeRoutes = computed(() => {
    const id = this._empId();
    return id ? this.allRoutes().filter((r) => String(r.employee_id) === String(id)) : [];
  });

  ngOnInit(): void {
    this.trackingService.listTrackingEmployees().subscribe({
      next: (res) => { if (res?.success) this.employees.set(res.data?.employees || []); },
      error: () => {}
    });
    this.trackingService.listRoutes().subscribe({
      next: (res) => { if (res?.success) this.allRoutes.set(res.data?.routes || []); },
      error: () => {}
    });
    this.loadSchedules();
  }

  private todayYMD(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  onEmployeeChange(empId: string): void {
    this._empId.set(empId || '');
    const empRts = this.allRoutes().filter((r) => String(r.employee_id) === String(empId));
    this.form.workAreaId = empRts.length === 1 ? empRts[0].id : 'ALL';
  }

  loadSchedules(): void {
    this.trackingService.listRideSchedules({
      startDate: this.filterStartDate,
      endDate: this.filterEndDate || this.filterStartDate,
      employeeId: this.filterEmployeeId || undefined
    }).subscribe({
      next: (res) => { if (res?.success) this.schedules.set(res.data?.schedules || []); },
      error: () => {}
    });
  }

  saveSchedule(): void {
    if (!this.form.employeeId) {
      this.snackBar.open('Please select an Employee.', 'OK', { duration: 3000 });
      return;
    }
    this.isSaving.set(true);

    if (this.editingId) {
      this.trackingService.updateRideSchedule(this.editingId, {
        targetRides: Number(this.form.targetRides),
        allowedStartTime: this.form.allowedStartTime,
        allowedEndTime: this.form.allowedEndTime,
        maxMinutesPerRide: this.form.maxMinutesPerRide || null,
        notes: this.form.notes
      }).subscribe({
        next: (res) => {
          this.isSaving.set(false);
          this.snackBar.open(res?.message || 'Updated!', 'OK', { duration: 3000 });
          this.resetForm();
          this.loadSchedules();
        },
        error: (err) => {
          this.isSaving.set(false);
          this.snackBar.open(err?.error?.message || 'Update failed', 'OK', { duration: 3500 });
        }
      });
      return;
    }

    const pickedRoute = this.allRoutes().find((r) => String(r.id) === String(this.form.workAreaId));
    this.trackingService.createRideSchedule({
      employeeId: this.form.employeeId,
      workAreaId: this.form.workAreaId,
      routeName: pickedRoute ? pickedRoute.route_name : 'All Assigned Routes',
      scheduleDate: this.form.scheduleDate,
      endDate: this.form.endDate || this.form.scheduleDate,
      targetRides: Number(this.form.targetRides) || 1,
      allowedStartTime: this.form.allowedStartTime,
      allowedEndTime: this.form.allowedEndTime,
      maxMinutesPerRide: this.form.maxMinutesPerRide || null,
      notes: this.form.notes
    }).subscribe({
      next: (res) => {
        this.isSaving.set(false);
        this.snackBar.open(res?.message || 'Rides assigned!', 'OK', { duration: 3000 });
        if (this.form.scheduleDate < this.filterStartDate) this.filterStartDate = this.form.scheduleDate;
        if ((this.form.endDate || this.form.scheduleDate) > this.filterEndDate) this.filterEndDate = this.form.endDate || this.form.scheduleDate;
        this.resetForm();
        this.loadSchedules();
      },
      error: (err) => {
        this.isSaving.set(false);
        this.snackBar.open(err?.error?.message || 'Failed to assign rides', 'OK', { duration: 3500 });
      }
    });
  }

  editSchedule(sc: any): void {
    this.editingId = sc.id;
    this._empId.set(sc.employee_id);
    this.form = {
      employeeId: sc.employee_id,
      workAreaId: sc.work_area_id || 'ALL',
      scheduleDate: sc.schedule_date,
      endDate: '',
      targetRides: Number(sc.target_rides),
      allowedStartTime: sc.allowed_start_time,
      allowedEndTime: sc.allowed_end_time,
      maxMinutesPerRide: sc.max_minutes_per_ride || null,
      notes: sc.notes || ''
    };
  }

  deleteSchedule(sc: any): void {
    if (!confirm(`Delete ride schedule (${sc.target_rides} rides on ${sc.route_name}) for ${sc.employee_name}?`)) return;
    this.trackingService.deleteRideSchedule(sc.id).subscribe({
      next: () => { this.snackBar.open('Schedule deleted.', 'OK', { duration: 2500 }); this.loadSchedules(); },
      error: () => {}
    });
  }

  resetForm(): void {
    this.editingId = null;
    this._empId.set('');
    this.form = {
      employeeId: '',
      workAreaId: 'ALL',
      scheduleDate: this.todayYMD(),
      endDate: '',
      targetRides: 3,
      allowedStartTime: '09:00',
      allowedEndTime: '18:00',
      maxMinutesPerRide: null,
      notes: ''
    };
  }
}
