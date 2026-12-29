import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';

@Component({
  selector: 'app-tracker-devices-page',
  standalone: true,
  imports: [CommonModule, DatePipe, MatIconModule, MatSnackBarModule],
  template: `
    <div class="dv-page">
      <div class="dv-head">
        <div>
          <h1>Mobile / Device Change Security Alerts</h1>
          <p>Triggers immediately if an employee starts tracking or a ride from a different mobile device</p>
        </div>
        <button type="button" class="btn-ref" (click)="loadAlerts()"><mat-icon>refresh</mat-icon> Refresh</button>
      </div>

      <div class="panel-card">
        @if (alerts().length === 0) {
          <div class="empty-box">
            <mat-icon>verified_user</mat-icon>
            <h3>No Device Change Alerts</h3>
            <p>All employees are tracking from their registered primary phones.</p>
          </div>
        } @else {
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Previous Registered Phone</th>
                  <th>New Phone Used</th>
                  <th>Time &amp; Location</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                @for (al of alerts(); track al.id) {
                  <tr [class.row-alert]="al.status === 'unreviewed'">
                    <td>
                      <strong>{{ al.employee_name }}</strong>
                      <small class="d-block text-muted">{{ al.employee_code }} • {{ al.branch_name || 'Main' }}</small>
                    </td>
                    <td>{{ al.previous_device_name || al.previous_device_id }}</td>
                    <td><strong class="c-red">{{ al.new_device_name || al.new_device_id }}</strong></td>
                    <td>
                      <div>{{ al.created_at | date:'dd MMM yyyy, hh:mm a' }}</div>
                      @if (al.latitude && al.longitude) {
                        <a [href]="'https://www.google.com/maps?q=' + al.latitude + ',' + al.longitude" target="_blank" class="map-link">
                          📍 {{ al.address || (al.latitude + ', ' + al.longitude) }} ↗
                        </a>
                      }
                    </td>
                    <td>
                      <span class="badge" [ngClass]="al.status === 'approved_new_device' ? 'b-ok' : (al.status === 'flagged' ? 'b-flg' : 'b-pend')">
                        {{ al.status === 'approved_new_device' ? 'APPROVED NEW PHONE' : (al.status === 'flagged' ? 'REJECTED' : 'PENDING APPROVAL') }}
                      </span>
                    </td>
                    <td style="white-space:nowrap;">
                      @if (al.status === 'unreviewed') {
                        <button type="button" class="btn-ok" (click)="resolve(al, 'approved_new_device')">Approve New Phone</button>
                        <button type="button" class="btn-flg" (click)="resolve(al, 'flagged')">Reject</button>
                      } @else {
                        <span class="text-muted">Reviewed</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .dv-page { display: flex; flex-direction: column; gap: 16px; }
    .dv-head { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    .dv-head h1 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    .dv-head p { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; }
    .btn-ref { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 13px; border-radius: 10px; font-weight: 600; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }
    .empty-box { text-align: center; padding: 44px 16px; color: #64748b; }
    .empty-box mat-icon { font-size: 46px; width: 46px; height: 46px; color: #16a34a; }
    .empty-box h3 { margin: 10px 0 4px; color: #0f172a; }
    .table-wrap { overflow-x: auto; }
    .data-tbl { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
    .data-tbl th { text-align: left; padding: 10px 12px; background: #f8fafc; color: #64748b; font-size: 0.73rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; }
    .data-tbl td { padding: 11px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .row-alert { background: #fff7ed; }
    .c-red { color: #dc2626; }
    .map-link { color: #2563eb; text-decoration: none; font-weight: 600; font-size: 0.79rem; }
    .badge { padding: 3px 8px; border-radius: 8px; font-size: 0.71rem; font-weight: 800; }
    .b-ok { background: #dcfce7; color: #15803d; }
    .b-flg { background: #fee2e2; color: #b91c1c; }
    .b-pend { background: #fef3c7; color: #b45309; }
    .btn-ok { border: none; background: #10b981; color: #fff; padding: 5px 10px; border-radius: 7px; font-size: 0.76rem; font-weight: 700; cursor: pointer; margin-right: 6px; }
    .btn-flg { border: 1px solid #ef4444; background: #fef2f2; color: #dc2626; padding: 5px 10px; border-radius: 7px; font-size: 0.76rem; font-weight: 700; cursor: pointer; }
  `]
})
export class TrackerDevicesPageComponent implements OnInit {
  private trackingService = inject(WorkAreaTrackingService);
  private snackBar = inject(MatSnackBar);

  alerts = signal<any[]>([]);

  ngOnInit(): void { this.loadAlerts(); }

  loadAlerts(): void {
    this.trackingService.listDeviceAlerts().subscribe({
      next: (res) => { if (res?.success) this.alerts.set(res.data?.alerts || []); },
      error: () => {}
    });
  }

  resolve(al: any, action: 'approved_new_device' | 'flagged'): void {
    this.trackingService.resolveDeviceAlert(al.id, action).subscribe({
      next: (res) => {
        this.snackBar.open(res?.message || 'Updated alert!', 'OK', { duration: 3000 });
        this.loadAlerts();
      },
      error: () => {}
    });
  }
}
