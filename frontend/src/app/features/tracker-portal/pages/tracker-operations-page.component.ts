import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { ActivatedRoute } from '@angular/router';
import { FieldOperationsService } from '../../../core/services/field-operations.service';
import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';
import { FaceRecognitionService } from '../../../core/services/face-recognition.service';
import { EmployeeOverviewModalComponent } from '../components/employee-overview-modal.component';
import * as L from 'leaflet';

@Component({
  selector: 'app-tracker-operations-page',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, MatIconModule, MatSnackBarModule, EmployeeOverviewModalComponent],
  template: `
    <div class="ops-page">
      <div class="ops-head">
        <div>
          <span class="eyebrow">SIDDHIVINAYAK GROUP • FIELD OPERATIONS WORKFLOW</span>
          <h1>Operations Control Center</h1>
          <p>Roster, 6-state GPS rules, device &amp; 5-capture face approvals, supervisor handoffs, transfers, inspections &amp; disputes</p>
        </div>
        <button type="button" class="btn-ref" (click)="refreshCurrent()">
          <mat-icon>refresh</mat-icon> Refresh
        </button>
      </div>

      <!-- Exact PDF GPS Rules Strip -->
      <div class="rules-strip">
        <div class="rule-item"><strong>~30 sec</strong><span>Target GPS interval</span></div>
        <div class="rule-item"><strong>120 sec</strong><span>Min exit span (≥3 fixes)</span></div>
        <div class="rule-item"><strong>180 sec</strong><span>Signal-loss check</span></div>
        <div class="rule-item"><strong>2 fixes</strong><span>To confirm return</span></div>
        <div class="rule-item"><strong>8 hours</strong><span>480 min daily target</span></div>
      </div>

      <!-- Navigation Tabs -->
      <div class="ops-tabs">
        <button type="button" [class.active]="tab() === 'control'" (click)="setTab('control')">
          <mat-icon>radar</mat-icon> Control Room
        </button>
        <button type="button" [class.active]="tab() === 'attendance'" (click)="setTab('attendance')">
          <mat-icon>photo_camera</mat-icon> Attendance &amp; Photos
        </button>
        <button type="button" [class.active]="tab() === 'face-logs'" (click)="setTab('face-logs')">
          <mat-icon>face_retouching_natural</mat-icon> Face Scan Logs
        </button>
        <button type="button" [class.active]="tab() === 'staff'" (click)="setTab('staff')">
          <mat-icon>person_add</mat-icon> Staff &amp; Add Employee
        </button>
        <button type="button" [class.active]="tab() === 'roster'" (click)="setTab('roster')">
          <mat-icon>calendar_month</mat-icon> Zones &amp; Roster
        </button>
        <button type="button" [class.active]="tab() === 'approvals'" (click)="setTab('approvals')">
          <mat-icon>verified_user</mat-icon> Devices &amp; Face
        </button>
        <button type="button" [class.active]="tab() === 'team'" (click)="setTab('team')">
          <mat-icon>groups</mat-icon> My Team &amp; Transfers
        </button>
        <button type="button" [class.active]="tab() === 'inspections'" (click)="setTab('inspections')">
          <mat-icon>fact_check</mat-icon> Inspections
        </button>
        <button type="button" [class.active]="tab() === 'disputes'" (click)="setTab('disputes')">
          <mat-icon>gavel</mat-icon> Disputes &amp; Revisions
        </button>
      </div>

      <!-- TAB: ATTENDANCE & BEFORE/AFTER WORK PHOTOS (WITH LIVE GPS) -->
      @if (tab() === 'attendance') {
        <div class="kpi-row">
          <div class="kpi"><small>Total Staff</small><strong>{{ attendanceData()?.summary?.total || 0 }}</strong></div>
          <div class="kpi k-green"><small>Present</small><strong>{{ attendanceData()?.summary?.present || 0 }}</strong></div>
          <div class="kpi k-red"><small>Absent / Missing</small><strong>{{ attendanceData()?.summary?.absent || 0 }}</strong></div>
          <div class="kpi k-amber"><small>On Leave</small><strong>{{ attendanceData()?.summary?.onLeave || 0 }}</strong></div>
          <div class="kpi k-blue"><small>Before Photos</small><strong>{{ attendanceData()?.summary?.beforePhotos || 0 }}</strong></div>
          <div class="kpi k-blue"><small>After Photos</small><strong>{{ attendanceData()?.summary?.afterPhotos || 0 }}</strong></div>
          <div class="kpi k-green"><small>Face Registered</small><strong>{{ attendanceData()?.summary?.faceRegistered || 0 }}</strong></div>
          <div class="kpi k-amber"><small>Face Not Registered</small><strong>{{ attendanceData()?.summary?.faceNotRegistered || 0 }}</strong></div>
          <div class="kpi k-red"><small>Failed Face Scans</small><strong>{{ attendanceData()?.summary?.failedFaceAttempts || 0 }}</strong></div>
        </div>

        <div class="panel-card">
          <div class="panel-head-row">
            <div>
              <h3>Daily Attendance, Registered Faces &amp; Work Photos</h3>
              <span class="sub-hint">Admin &amp; Supervisors can see which employees have registered faces (with photo), Punch-In GPS, and scan/register faces directly.</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <input type="text" class="fc" [(ngModel)]="attSearch" (keyup.enter)="attPage = 1; loadAttendance()" placeholder="Search name / code / route..." style="max-width:200px;" />
              <select class="fc" [(ngModel)]="faceFilter" (change)="attPage = 1; loadAttendance()" style="max-width:170px;">
                <option value="all">All Employees</option>
                <option value="registered">Face Registered Only</option>
                <option value="unregistered">Not Registered Only</option>
              </select>
              <input type="date" class="fc" [(ngModel)]="attendanceDate" (change)="attPage = 1; loadAttendance()" style="max-width:160px;" />
              <button type="button" class="btn-pri" (click)="attPage = 1; loadAttendance()">Load</button>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Registered Face</th>
                  <th>Status</th>
                  <th>Face Punch-In / Out Photo &amp; GPS</th>
                  <th>Before / After Work Photos</th>
                  <th>Face &amp; Session Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (row of filteredAttendanceRows(); track row.employee_id) {
                  <tr>
                    <td>
                      <button type="button" (click)="selectedProfileEmpId.set(row.employee_id)" style="border:none;background:transparent;padding:0;text-align:left;cursor:pointer;font-weight:800;color:#0f172a;text-decoration:underline;text-decoration-color:#94a3b8;">
                        {{ row.employee_name }}
                      </button>
                      <small class="d-block text-muted">{{ row.employee_code }} • {{ row.street_name || '—' }}</small>
                      <small class="d-block text-muted">In: <b>{{ row.check_in || '—' }}</b> | Out: <b>{{ row.check_out || '—' }}</b></small>
                      @if (row.failed_face_attempts_today > 0) {
                        <span class="badge b-open" style="margin-top:3px;display:inline-block;">⚠️ {{ row.failed_face_attempts_today }} failed scan(s)</span>
                      }
                    </td>
                    <td>
                      @if (row.has_face_descriptor) {
                        <div style="display:flex;align-items:center;gap:8px;">
                          @if (row.registered_face_photo || row.latest_face_photo) {
                            <img [src]="row.registered_face_photo || row.latest_face_photo" (click)="previewPhoto.set(row.registered_face_photo || row.latest_face_photo)" alt="Registered Face" style="width:48px;height:48px;object-fit:cover;border-radius:10px;cursor:pointer;border:2px solid #16a34a;" />
                          }
                          <span class="badge b-closed">✅ REGISTERED</span>
                        </div>
                      } @else if (row.face_status === 'pending') {
                        <div style="display:flex;align-items:center;gap:8px;">
                          @if (row.latest_face_photo) {
                            <img [src]="row.latest_face_photo" (click)="previewPhoto.set(row.latest_face_photo)" alt="Pending Face" style="width:44px;height:44px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid #f59e0b;" />
                          }
                          <span class="badge b-escalated">⏳ PENDING</span>
                        </div>
                      } @else {
                        <span class="badge b-open">❌ NOT REGISTERED</span>
                      }
                    </td>
                    <td>
                      <span class="badge" [ngClass]="row.attendance_status === 'present' ? 'b-closed' : (row.attendance_status === 'on_leave' ? 'b-escalated' : 'b-open')">
                        {{ (row.attendance_status || 'absent') | uppercase }}
                      </span>
                      <small class="d-block text-muted">{{ row.verification_source }}</small>
                      @if (row.has_active_session) {
                        <small class="d-block" style="color:#0369a1;font-weight:700;">📱 {{ row.active_device_name || 'Active' }}</small>
                      }
                    </td>
                    <td>
                      <div style="display:flex;flex-direction:column;gap:6px;">
                        @if (row.check_in_photo || (row.check_in_lat && row.check_in_lng)) {
                          <div style="display:flex;align-items:center;gap:6px;">
                            @if (row.check_in_photo) {
                              <img [src]="row.check_in_photo" (click)="previewPhoto.set(row.check_in_photo)" alt="In Face" style="width:40px;height:40px;object-fit:cover;border-radius:7px;cursor:pointer;border:2px solid #16a34a;" />
                            }
                            <div style="font-size:0.72rem;line-height:1.25;">
                              <b style="color:#15803d;">IN: {{ row.check_in || '—' }}</b>
                              @if (row.check_in_lat && row.check_in_lng) {
                                <a [href]="'https://www.google.com/maps?q=' + row.check_in_lat + ',' + row.check_in_lng" target="_blank" class="d-block" style="color:#2563eb;font-weight:700;text-decoration:none;">📍 In Map ↗</a>
                              }
                            </div>
                          </div>
                        } @else {
                          <small class="text-muted">No Punch-In photo</small>
                        }
                        @if (row.check_out_photo || (row.check_out_lat && row.check_out_lng)) {
                          <div style="display:flex;align-items:center;gap:6px;">
                            @if (row.check_out_photo) {
                              <img [src]="row.check_out_photo" (click)="previewPhoto.set(row.check_out_photo)" alt="Out Face" style="width:40px;height:40px;object-fit:cover;border-radius:7px;cursor:pointer;border:2px solid #dc2626;" />
                            }
                            <div style="font-size:0.72rem;line-height:1.25;">
                              <b style="color:#b91c1c;">OUT: {{ row.check_out || '—' }}</b>
                              @if (row.check_out_lat && row.check_out_lng) {
                                <a [href]="'https://www.google.com/maps?q=' + row.check_out_lat + ',' + row.check_out_lng" target="_blank" class="d-block" style="color:#2563eb;font-weight:700;text-decoration:none;">📍 Out Map ↗</a>
                              }
                            </div>
                          </div>
                        }
                      </div>
                    </td>
                    <td>
                      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                        @if (row.before_photo_data) {
                          <div style="text-align:center;">
                            <img [src]="row.before_photo_data" (click)="previewPhoto.set(row.before_photo_data)" alt="Before" style="width:44px;height:44px;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid #cbd5e1;" />
                            <small class="d-block" style="font-size:0.65rem;">Before</small>
                          </div>
                        }
                        @if (row.after_photo_data) {
                          <div style="text-align:center;">
                            <img [src]="row.after_photo_data" (click)="previewPhoto.set(row.after_photo_data)" alt="After" style="width:44px;height:44px;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid #cbd5e1;" />
                            <small class="d-block" style="font-size:0.65rem;">After</small>
                          </div>
                        }
                        @if (!row.before_photo_data && !row.after_photo_data) {
                          <span class="text-muted">—</span>
                        }
                      </div>
                    </td>
                    <td class="act-cell">
                      <button type="button" class="btn-sm btn-blue" (click)="openEmpFaceModal(row, 'scan_verify')">Scan Face</button>
                      <button type="button" class="btn-sm btn-amber" (click)="openEmpFaceModal(row, 'direct_enroll')">{{ row.has_face_descriptor ? 'Re-Register Face' : 'Register Face' }}</button>
                      <button type="button" class="btn-sm" style="background:#e0e7ff;color:#3730a3;font-weight:700;" (click)="openHistoryTrail(row)">🗺 Full Path</button>
                      <button type="button" class="btn-sm btn-green" (click)="markAtt(row, 'mark_present')">Present</button>
                      <button type="button" class="btn-sm btn-blue" (click)="markAtt(row, 'check_out')">Out</button>
                      @if (row.has_active_session) {
                        <button type="button" class="btn-sm" style="background:#fee2e2;color:#b91c1c;" (click)="clearEmpSession(row)">Logout Device</button>
                      }
                      <button type="button" class="btn-sm btn-amber" (click)="markAtt(row, 'mark_leave')">Leave</button>
                      <button type="button" class="btn-sm btn-red" (click)="markAtt(row, 'mark_absent')">Absent</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="pager-bar">
            <span>Showing {{ attendanceData()?.rows?.length || 0 }} of {{ attTotal() }} employees (Page {{ attPage }} / {{ attTotalPages() }})</span>
            <div class="pager-btns">
              <select class="fc" [(ngModel)]="attLimit" (change)="attPage = 1; loadAttendance()" style="max-width:90px;">
                <option [ngValue]="25">25 / pg</option>
                <option [ngValue]="50">50 / pg</option>
                <option [ngValue]="100">100 / pg</option>
              </select>
              <button type="button" class="btn-ref" [disabled]="attPage <= 1" (click)="attPage = attPage - 1; loadAttendance()">Prev</button>
              <button type="button" class="btn-ref" [disabled]="attPage >= attTotalPages()" (click)="attPage = attPage + 1; loadAttendance()">Next</button>
            </div>
          </div>
        </div>

        @if (previewPhoto()) {
          <div (click)="previewPhoto.set(null)" style="position:fixed;inset:0;background:rgba(15,23,42,0.8);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;">
            <img [src]="previewPhoto()!" style="max-width:92vw;max-height:88vh;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,0.5);" />
          </div>
        }
      }

      <!-- TAB: FACE SCAN ATTEMPT LOGS (SUCCESS + FAILED WITH PHOTO & GPS) -->
      @if (tab() === 'face-logs') {
        <div class="kpi-row">
          <div class="kpi"><small>Total Scans</small><strong>{{ faceLogsData()?.summary?.total || 0 }}</strong></div>
          <div class="kpi k-green"><small>Success</small><strong>{{ faceLogsData()?.summary?.success || 0 }}</strong></div>
          <div class="kpi k-red"><small>Failed Attempts</small><strong>{{ faceLogsData()?.summary?.failed || 0 }}</strong></div>
        </div>
        <div class="panel-card">
          <div class="panel-head-row">
            <div>
              <h3>Face Scan Attempt Logs (Success &amp; Failed)</h3>
              <span class="sub-hint">Every face punch-in, login, eye-blink failure, mismatch &amp; supervisor scan is stored with photo, time, GPS location &amp; reason.</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <input type="text" class="fc" [(ngModel)]="faceLogSearch" (keyup.enter)="faceLogPage = 1; loadFaceLogs()" placeholder="Search name / code / reason..." style="max-width:200px;" />
              <input type="date" class="fc" [(ngModel)]="faceLogDate" (change)="faceLogPage = 1; loadFaceLogs()" style="max-width:155px;" />
              <select class="fc" [(ngModel)]="faceLogStatus" (change)="faceLogPage = 1; loadFaceLogs()" style="max-width:140px;">
                <option value="all">All Status</option>
                <option value="success">Success Only</option>
                <option value="failed">Failed Only</option>
              </select>
              <button type="button" class="btn-pri" (click)="faceLogPage = 1; loadFaceLogs()">Load</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Employee</th>
                  <th>Type</th>
                  <th>Status &amp; Match</th>
                  <th>Time &amp; GPS Location</th>
                  <th>Reason / Device</th>
                </tr>
              </thead>
              <tbody>
                @for (log of faceLogsData()?.rows || []; track log.id) {
                  <tr>
                    <td>
                      @if (log.photo_data) {
                        <img [src]="log.photo_data" (click)="previewPhoto.set(log.photo_data)" alt="Face Log" style="width:48px;height:48px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid #cbd5e1;" />
                      } @else {
                        <span class="text-muted">No photo</span>
                      }
                    </td>
                    <td>
                      @if (log.employee_id) {
                        <button type="button" (click)="selectedProfileEmpId.set(log.employee_id)" style="border:none;background:transparent;padding:0;text-align:left;cursor:pointer;font-weight:800;color:#0f172a;text-decoration:underline;text-decoration-color:#94a3b8;">
                          {{ log.employee_name || 'Unidentified Face' }}
                        </button>
                      } @else {
                        <strong>{{ log.employee_name || 'Unidentified Face' }}</strong>
                      }
                      <small class="d-block text-muted">{{ log.employee_code || '—' }} • Sup: {{ log.supervisor_name || 'Admin' }}</small>
                    </td>
                    <td><small><b>{{ log.attempt_type }}</b></small></td>
                    <td>
                      <span class="badge" [ngClass]="log.status === 'success' ? 'b-closed' : 'b-open'">{{ log.status | uppercase }}</span>
                      @if (log.match_confidence != null) {
                        <small class="d-block">{{ log.match_confidence }}% match</small>
                      }
                      <small class="d-block text-muted">{{ log.liveness_verified ? '👁 Blink OK' : 'No blink' }}</small>
                    </td>
                    <td>
                      <div>{{ log.attempted_at | date:'dd MMM, hh:mm:ss a' }}</div>
                      @if (log.latitude && log.longitude) {
                        <a [href]="'https://www.google.com/maps?q=' + log.latitude + ',' + log.longitude" target="_blank" style="color:#2563eb;font-size:0.74rem;font-weight:700;">
                          📍 {{ log.address || (log.latitude + ', ' + log.longitude) }} ↗
                        </a>
                      } @else {
                        <small class="text-muted">No GPS</small>
                      }
                    </td>
                    <td>
                      <div>{{ log.reason || '—' }}</div>
                      <small class="text-muted">{{ log.device_name || '—' }}</small>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="pager-bar">
            <span>Showing {{ faceLogsData()?.rows?.length || 0 }} of {{ faceLogTotal() }} scans (Page {{ faceLogPage }} / {{ faceLogTotalPages() }})</span>
            <div class="pager-btns">
              <button type="button" class="btn-ref" [disabled]="faceLogPage <= 1" (click)="faceLogPage = faceLogPage - 1; loadFaceLogs()">Prev</button>
              <button type="button" class="btn-ref" [disabled]="faceLogPage >= faceLogTotalPages()" (click)="faceLogPage = faceLogPage + 1; loadFaceLogs()">Next</button>
            </div>
          </div>
        </div>
      }

      <!-- TAB: STAFF & ADD EMPLOYEE / SUPERVISOR / ROLES -->
      @if (tab() === 'staff') {
        <div class="panel-card">
          <h3>+ Add New Employee / Staff Account (Admin Approval Required)</h3>
          <p class="sub-hint">Admin has full control over every approval: new Employees start as <b>PENDING_APPROVAL</b> and cannot check in or track until Admin clicks <b>Approve</b>. Phone &amp; 5-pose Face Enrollment are also approved by Admin.</p>
          <div class="form-grid">
            <select class="fc" [(ngModel)]="staffForm.role">
              <option value="Employee">Employee (Field Worker)</option>
              <option value="Supervisor">Supervisor</option>
              <option value="Independent Reviewer">Independent Reviewer</option>
              <option value="Inspector">Inspector</option>
              <option value="HR">HR</option>
              <option value="Tracker Admin">Tracker Admin</option>
            </select>
            <input class="fc" [(ngModel)]="staffForm.firstName" placeholder="First Name *" />
            <input class="fc" [(ngModel)]="staffForm.lastName" placeholder="Last Name" />
            <input class="fc" [(ngModel)]="staffForm.phone" placeholder="Mobile Number" />
            <input class="fc" [(ngModel)]="staffForm.email" placeholder="Email (optional for workers)" />
            @if (staffForm.role === 'Employee') {
              <input class="fc" [(ngModel)]="staffForm.employeeCode" placeholder="Code (auto e.g. SG007)" />
              <input class="fc" [(ngModel)]="staffForm.username" placeholder="App Username (auto=code)" />
              <select class="fc" [(ngModel)]="staffForm.supervisorId">
                <option value="">Assign Supervisor</option>
                @for (sup of supervisors(); track sup.id) {
                  <option [value]="sup.id">{{ sup.full_name }} ({{ sup.role }})</option>
                }
              </select>
            }
            <input class="fc" type="password" [(ngModel)]="staffForm.password" placeholder="Password (min 6 chars) *" />
            <button type="button" class="btn-green-lg" (click)="createStaff()">
              <mat-icon>person_add</mat-icon> Create Account
            </button>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-head-row">
            <h3>All Staff &amp; Employees ({{ staffTotal() }})</h3>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <input type="text" class="fc" [(ngModel)]="staffSearch" (keyup.enter)="staffPage = 1; loadStaff()" placeholder="Search name / code / mobile..." style="max-width:210px;" />
              <button type="button" class="btn-pri" (click)="staffPage = 1; loadStaff()">Search</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr><th>Name</th><th>Role</th><th>Code</th><th>Portal Email / App Username</th><th>Supervisor</th><th>Admin Approval</th><th>Action</th></tr>
              </thead>
              <tbody>
                @for (st of staffList(); track st.user_id) {
                  <tr>
                    <td><strong>{{ st.first_name }} {{ st.last_name }}</strong><small class="d-block text-muted">{{ st.contact_number || '—' }}</small></td>
                    <td><span class="badge" [ngClass]="st.role === 'Employee' ? 'b-acknowledged' : 'b-escalated'">{{ st.role }}</span></td>
                    <td>{{ st.employee_code || '—' }}</td>
                    <td>{{ st.email }} @if (st.field_username) { <small class="d-block text-muted">App: <b>{{ st.field_username }}</b></small> }</td>
                    <td>{{ st.supervisor_name || '—' }}</td>
                    <td>
                      @if (st.employee_id) {
                        <span class="badge" [ngClass]="st.approval_status === 'approved' ? 'b-closed' : (st.approval_status === 'rejected' ? 'b-open' : 'b-escalated')">
                          {{ (st.approval_status || 'approved') | uppercase }}
                        </span>
                      } @else {
                        <span class="badge b-closed">ACTIVE</span>
                      }
                    </td>
                    <td class="act-cell">
                      @if (st.employee_id && st.approval_status !== 'approved') {
                        <button type="button" class="btn-sm btn-green" (click)="decideStaff(st, 'approved')">Approve</button>
                      }
                      @if (st.employee_id && st.approval_status !== 'rejected') {
                        <button type="button" class="btn-sm btn-red" (click)="decideStaff(st, 'rejected')">Reject</button>
                      }
                      @if (!st.employee_id) {
                        <span class="text-muted">Admin</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="pager-bar">
            <span>Showing {{ staffList().length }} of {{ staffTotal() }} accounts (Page {{ staffPage }} / {{ staffTotalPages() }})</span>
            <div class="pager-btns">
              <select class="fc" [(ngModel)]="staffLimit" (change)="staffPage = 1; loadStaff()" style="max-width:90px;">
                <option [ngValue]="25">25 / pg</option>
                <option [ngValue]="50">50 / pg</option>
                <option [ngValue]="100">100 / pg</option>
              </select>
              <button type="button" class="btn-ref" [disabled]="staffPage <= 1" (click)="staffPage = staffPage - 1; loadStaff()">Prev</button>
              <button type="button" class="btn-ref" [disabled]="staffPage >= staffTotalPages()" (click)="staffPage = staffPage + 1; loadStaff()">Next</button>
            </div>
          </div>
        </div>
      }

      <!-- TAB 1: CONTROL ROOM & 6 MAP STATES -->
      @if (tab() === 'control') {
        <div class="kpi-row">
          <div class="kpi"><small>Assigned</small><strong>{{ controlRoom()?.rosterCounts?.totalAssigned || 0 }}</strong></div>
          <div class="kpi k-green"><small>Tracking Active</small><strong>{{ controlRoom()?.rosterCounts?.trackingActive || 0 }}</strong></div>
          <div class="kpi k-blue"><small>Awaiting GPS</small><strong>{{ controlRoom()?.rosterCounts?.trackingPending || 0 }}</strong></div>
          <div class="kpi k-amber"><small>On Leave</small><strong>{{ controlRoom()?.rosterCounts?.onLeave || 0 }}</strong></div>
          <div class="kpi k-red"><small>Missing Start</small><strong>{{ controlRoom()?.rosterCounts?.missingStart || 0 }}</strong></div>
        </div>

        <div class="panel-card">
          <h3>6 Live Map States (PDF Spec)</h3>
          <div class="state-legend">
            <span class="st-chip st-inside">● Inside street: <b>{{ controlRoom()?.mapStateCounts?.inside || 0 }}</b></span>
            <span class="st-chip st-checking">● Checking location: <b>{{ controlRoom()?.mapStateCounts?.checking_location || 0 }}</b></span>
            <span class="st-chip st-outside">● Outside street: <b>{{ controlRoom()?.mapStateCounts?.outside || 0 }}</b></span>
            <span class="st-chip st-gps">● GPS unavailable: <b>{{ controlRoom()?.mapStateCounts?.gps_unavailable || 0 }}</b></span>
            <span class="st-chip st-offline">● Device offline: <b>{{ controlRoom()?.mapStateCounts?.device_offline || 0 }}</b></span>
            <span class="st-chip st-break">● Authorized break: <b>{{ controlRoom()?.mapStateCounts?.authorized_break || 0 }}</b></span>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-head-row">
            <h3>Shift &amp; Outside-Street Alerts</h3>
            <span class="sub-hint">Acknowledge, escalate to Independent Reviewer, or close with reason</span>
          </div>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Street</th>
                  <th>Readings / Span</th>
                  <th>Duration</th>
                  <th>Incident Status</th>
                  <th>Notes / Reason</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (al of controlRoom()?.alerts || []; track al.id) {
                  <tr>
                    <td><strong>{{ al.employee_name }}</strong><small class="d-block text-muted">{{ al.employee_code }}</small></td>
                    <td>{{ al.route_name || '—' }}</td>
                    <td>{{ al.readings_count || 1 }} fixes / {{ al.span_seconds || 0 }}s</td>
                    <td>{{ al.duration_minutes || 0 }} min</td>
                    <td><span class="badge" [ngClass]="'b-' + (al.incident_status || 'open')">{{ (al.incident_status || 'open') | uppercase }}</span></td>
                    <td>{{ al.ack_note || al.escalation_reason || al.closure_reason || al.reason_category || '—' }}</td>
                    <td class="act-cell">
                      @if (al.incident_status === 'open') {
                        <button type="button" class="btn-sm btn-blue" (click)="acknowledge(al)">Acknowledge</button>
                      }
                      @if (al.incident_status !== 'escalated' && al.incident_status !== 'closed') {
                        <button type="button" class="btn-sm btn-amber" (click)="escalate(al)">Escalate</button>
                      }
                      @if (al.incident_status !== 'closed') {
                        <button type="button" class="btn-sm btn-green" (click)="closeAlert(al)">Close</button>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="empty-td">No active exit incidents recorded.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 2: ZONES, WARDS, STREETS & ROSTER -->
      @if (tab() === 'roster') {
        <div class="grid-2">
          <div class="panel-card">
            <h3>Add Zone</h3>
            <div class="form-row">
              <input class="fc" [(ngModel)]="zoneForm.name" placeholder="Zone name (e.g. Zone C — Baner)" />
              <input class="fc" [(ngModel)]="zoneForm.code" placeholder="Code (ZN-C)" style="max-width:120px" />
              <button type="button" class="btn-pri" (click)="createZone()">Add Zone</button>
            </div>
            <div class="chip-list">
              @for (z of zones(); track z.id) {
                <span class="info-chip">{{ z.code || 'ZN' }} • {{ z.name }} ({{ z.ward_count || 0 }} wards)</span>
              }
            </div>
          </div>

          <div class="panel-card">
            <h3>Add Ward</h3>
            <div class="form-row">
              <select class="fc" [(ngModel)]="wardForm.zoneId">
                <option value="">Select Zone</option>
                @for (z of zones(); track z.id) {
                  <option [value]="z.id">{{ z.name }}</option>
                }
              </select>
              <input class="fc" [(ngModel)]="wardForm.name" placeholder="Ward name" />
              <input class="fc" [(ngModel)]="wardForm.code" placeholder="WD-01" style="max-width:100px" />
              <button type="button" class="btn-pri" (click)="createWard()">Add Ward</button>
            </div>
            <div class="chip-list">
              @for (w of wards(); track w.id) {
                <span class="info-chip">{{ w.code || 'WD' }} • {{ w.name }} ({{ w.zone_name || '—' }})</span>
              }
            </div>
          </div>
        </div>

        <div class="panel-card">
          <div class="panel-head-row">
            <h3>Daily Roster (Recurring / Temporary Override / Permanent)</h3>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn-pri" (click)="copyYesterdayRoster()">
                <mat-icon>history</mat-icon> Copy Yesterday's Roster
              </button>
              <button type="button" class="btn-green-lg" (click)="publishToday()">
                <mat-icon>publish</mat-icon> Publish Roster for {{ rosterDate }}
              </button>
            </div>
          </div>
          <div class="form-grid">
            <select class="fc" [(ngModel)]="rosterForm.employeeId">
              <option value="">Select Employee</option>
              @for (e of employees(); track e.id) {
                <option [value]="e.id">{{ e.employee_code }} — {{ e.full_name }}</option>
              }
            </select>
            <select class="fc" [(ngModel)]="rosterForm.workAreaId">
              <option value="">Select Street Segment</option>
              @for (s of streets(); track s.id) {
                <option [value]="s.id">{{ s.route_name }}</option>
              }
            </select>
            <select class="fc" [(ngModel)]="rosterForm.rosterType">
              <option value="recurring">Recurring</option>
              <option value="temporary">Temporary (expires back)</option>
              <option value="permanent">Permanent change</option>
            </select>
            <input type="date" class="fc" [(ngModel)]="rosterForm.startDate" />
            <input type="date" class="fc" [(ngModel)]="rosterForm.endDate" placeholder="End Date (for temp)" />
            <button type="button" class="btn-pri" (click)="createRoster()">Assign Roster</button>
          </div>

          <div class="table-wrap mt-12">
            <table class="data-tbl">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Type</th>
                  <th>Zone / Ward / Street</th>
                  <th>Dates</th>
                  <th>Shift</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                @for (r of rosters(); track r.id) {
                  <tr>
                    <td><strong>{{ r.employee_name }}</strong><small class="d-block text-muted">{{ r.employee_code }}</small></td>
                    <td><span class="badge" [ngClass]="r.roster_type === 'temporary' ? 'b-escalated' : 'b-closed'">{{ r.roster_type | uppercase }}</span></td>
                    <td>{{ r.street_name || '—' }}<small class="d-block text-muted">{{ r.zone_name || '—' }} • {{ r.ward_name || '—' }}</small></td>
                    <td>{{ r.start_date | date:'dd MMM' }} – {{ r.end_date ? (r.end_date | date:'dd MMM') : 'Ongoing' }}</td>
                    <td>{{ r.shift_start }} – {{ r.shift_end }}</td>
                    <td><span class="badge b-closed">{{ r.is_leave ? 'ON LEAVE' : (r.is_published ? 'PUBLISHED' : 'DRAFT') }}</span></td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="empty-td">No roster entries found for {{ rosterDate }}.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
        <div class="panel-card">
          <div class="panel-head-row">
            <div>
              <h3>Previous Assigned Routes (Re-Assign Easily)</h3>
              <span class="sub-hint">Yesterday or earlier routes assigned to employees — click <b>Re-Assign</b> to assign the exact same route for {{ rosterDate }}.</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <input type="text" class="fc" [(ngModel)]="prevRouteSearch" (keyup.enter)="prevRoutePage = 1; loadPreviousRoutes()" placeholder="Search employee / route..." style="max-width:190px;" />
              <button type="button" class="btn-ref" (click)="prevRoutePage = 1; loadPreviousRoutes()">Refresh</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Previous Route</th>
                  <th>Zone / Ward</th>
                  <th>Last Assigned Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                @for (pr of previousRoutes(); track pr.roster_id) {
                  <tr>
                    <td><strong>{{ pr.employee_name }}</strong><small class="d-block text-muted">{{ pr.employee_code }}</small></td>
                    <td><strong>{{ pr.street_name || 'Assigned Route' }}</strong><small class="d-block text-muted">{{ pr.route_type === 'path' ? 'Drawn Path' : (pr.radius_m || 250) + 'm' }}</small></td>
                    <td>{{ pr.zone_name || '—' }} / {{ pr.ward_name || '—' }}</td>
                    <td>{{ pr.last_assigned_date | date:'dd MMM yyyy' }}</td>
                    <td>
                      <button type="button" class="btn-sm btn-green" (click)="reassignPrevRoute(pr)">
                        Re-Assign for {{ rosterDate }}
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="empty-td">No previous routes recorded yet.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <div class="pager-bar">
            <span>Showing {{ previousRoutes().length }} of {{ prevRouteTotal() }} routes (Page {{ prevRoutePage }} / {{ prevRouteTotalPages() }})</span>
            <div class="pager-btns">
              <button type="button" class="btn-ref" [disabled]="prevRoutePage <= 1" (click)="prevRoutePage = prevRoutePage - 1; loadPreviousRoutes()">Prev</button>
              <button type="button" class="btn-ref" [disabled]="prevRoutePage >= prevRouteTotalPages()" (click)="prevRoutePage = prevRoutePage + 1; loadPreviousRoutes()">Next</button>
            </div>
          </div>
        </div>
      }

      <!-- TAB 3: DEVICE APPROVALS & 5-CAPTURE FACE ENROLLMENTS (SEPARATE QUEUES!) -->
      @if (tab() === 'approvals') {
        <div class="panel-card" [style.border]="pendingDeviceAlertCount() > 0 ? '2px solid #f59e0b' : null">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <h3 style="margin:0;">
              1. New Device Login Requests (Lost Phone / Device Change)
              @if (pendingDeviceAlertCount() > 0) {
                <span class="badge b-escalated" style="margin-left:8px;">{{ pendingDeviceAlertCount() }} PENDING</span>
              }
            </h3>
            <button type="button" class="btn-ref" (click)="loadApprovals()"><mat-icon>refresh</mat-icon> Refresh</button>
          </div>
          <p class="text-muted" style="margin:0 0 10px;font-size:0.82rem;">
            When an employee tries to log in from a new/second phone, their request appears here. Clicking <strong>Approve New Phone</strong> logs out the old phone and allows login on the new phone.
          </p>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr><th>Employee</th><th>Old Device</th><th>New Device Requested</th><th>Requested At</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                @for (al of deviceAlerts(); track al.id) {
                  <tr [style.background]="al.status === 'unreviewed' ? '#fffbeb' : null">
                    <td><strong>{{ al.employee_name }}</strong><small class="d-block text-muted">{{ al.employee_code }} • {{ al.branch_name || 'Main' }}</small></td>
                    <td>{{ al.previous_device_name || al.previous_device_id || '—' }}</td>
                    <td><strong style="color:#b45309;">{{ al.new_device_name || al.new_device_id }}</strong></td>
                    <td>{{ al.created_at | date:'dd MMM yyyy, hh:mm a' }}</td>
                    <td>
                      <span class="badge" [ngClass]="al.status === 'approved_new_device' ? 'b-closed' : (al.status === 'flagged' ? 'b-open' : 'b-escalated')">
                        {{ al.status === 'approved_new_device' ? 'APPROVED' : (al.status === 'flagged' ? 'REJECTED' : 'PENDING APPROVAL') }}
                      </span>
                    </td>
                    <td class="act-cell">
                      @if (al.status === 'unreviewed') {
                        <button type="button" class="btn-sm btn-green" (click)="resolveNewDeviceRequest(al, 'approved_new_device')">Approve New Phone</button>
                        <button type="button" class="btn-sm btn-red" (click)="resolveNewDeviceRequest(al, 'flagged')">Reject</button>
                      } @else {
                        <span class="text-muted">Reviewed</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="empty-td">No new device login requests yet.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel-card">
          <h3>2. Registered Phone / Device Links</h3>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr><th>Employee</th><th>Device</th><th>Role</th><th>Status</th><th>Reason / Note</th><th>Action</th></tr>
              </thead>
              <tbody>
                @for (d of devices(); track d.employee_id) {
                  <tr>
                    <td><strong>{{ d.employee_name }}</strong><small class="d-block text-muted">{{ d.employee_code }}</small></td>
                    <td>{{ d.device_name || d.device_id }}</td>
                    <td>{{ d.device_role || 'employee' }}</td>
                    <td><span class="badge" [ngClass]="d.approval_status === 'approved' ? 'b-closed' : (d.approval_status === 'revoked' ? 'b-open' : 'b-escalated')">{{ d.approval_status | uppercase }}</span></td>
                    <td>{{ d.revocation_reason || '—' }}</td>
                    <td class="act-cell">
                      @if (d.approval_status !== 'approved') {
                        <button type="button" class="btn-sm btn-green" (click)="approveDev(d)">Approve Phone</button>
                      }
                      @if (d.approval_status !== 'revoked') {
                        <button type="button" class="btn-sm btn-red" (click)="revokeDev(d)">Revoke</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel-card">
          <h3>3. Face Enrollment Queue (Eye-Blink Single Capture / 5-Pose Compatible)</h3>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr><th>Photo</th><th>Employee</th><th>Consent</th><th>Captures</th><th>Status</th><th>Reviewer Reason</th><th>Action</th></tr>
              </thead>
              <tbody>
                @for (f of faceEnrollments(); track f.id) {
                  <tr>
                    <td>
                      @if (f.captures?.[0]?.photoData) {
                        <img [src]="f.captures[0].photoData" (click)="previewPhoto.set(f.captures[0].photoData)" alt="Face" style="width:46px;height:46px;object-fit:cover;border-radius:8px;cursor:pointer;border:1px solid #cbd5e1;" />
                      } @else {
                        <span class="text-muted">—</span>
                      }
                    </td>
                    <td><strong>{{ f.employee_name }}</strong><small class="d-block text-muted">{{ f.employee_code }}</small></td>
                    <td>{{ f.consent_accepted ? '✅ Accepted' : 'No' }}</td>
                    <td>{{ f.capture_count || 1 }} capture(s)</td>
                    <td><span class="badge" [ngClass]="f.status === 'approved' ? 'b-closed' : (f.status === 'pending' ? 'b-escalated' : 'b-open')">{{ f.status | uppercase }}</span></td>
                    <td>{{ f.review_reason || '—' }}</td>
                    <td class="act-cell">
                      @if (f.status === 'pending') {
                        <button type="button" class="btn-sm btn-green" (click)="reviewFace(f, 'approved')">Approve</button>
                        <button type="button" class="btn-sm btn-amber" (click)="reviewFace(f, 'resubmission_requested')">Request Retake</button>
                      } @else {
                        <span class="text-muted">Reviewed</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 4: MY TEAM, SUPERVISOR 1:MANY SCAN & STREET TRANSFERS -->
      @if (tab() === 'team') {
        <div class="panel-card">
          <h3>My Team — Supervisor Scan (1:Many) → Present / Tracking Pending</h3>
          <p class="sub-hint">Confirms match inside your assigned team, prevents duplicate check-in, and sends a receipt to the worker's phone to tap Start Tracking without a second face scan.</p>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead>
                <tr><th>Employee</th><th>Street</th><th>Device / Face</th><th>Attendance</th><th>GPS Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                @for (m of team(); track m.employee_id) {
                  <tr>
                    <td><button type="button" (click)="selectedProfileEmpId.set(m.employee_id)" style="border:none;background:transparent;padding:0;text-align:left;cursor:pointer;font-weight:800;color:#0f172a;text-decoration:underline;text-decoration-color:#94a3b8;">{{ m.employee_name }}</button><small class="d-block text-muted">{{ m.employee_code }}</small></td>
                    <td>{{ m.street_name || '—' }}<small class="d-block text-muted">{{ m.ward_name || '—' }}</small></td>
                    <td>
                      <div style="display:flex;align-items:center;gap:8px;">
                        @if (m.registered_face_photo) {
                          <img [src]="m.registered_face_photo" (click)="previewPhoto.set(m.registered_face_photo)" alt="Face" style="width:40px;height:40px;object-fit:cover;border-radius:8px;cursor:pointer;border:2px solid #16a34a;" />
                        }
                        <div>
                          <span class="badge" [ngClass]="m.has_face_descriptor ? 'b-closed' : (m.face_status === 'pending' ? 'b-escalated' : 'b-open')">
                            {{ m.has_face_descriptor ? '✅ FACE OK' : (m.face_status === 'pending' ? '⏳ PENDING' : '❌ NO FACE') }}
                          </span>
                          <small class="d-block text-muted">📱 {{ m.device_status || 'none' }}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <strong>{{ m.check_in || 'Not started' }}</strong>
                      @if (m.handoff_status === 'tracking_pending') {
                        <span class="badge b-acknowledged d-block mt-4">Present / Tracking pending ({{ m.unverified_minutes || 0 }}m gap)</span>
                      }
                    </td>
                    <td>
                      @if (m.map_state) {
                        <span class="st-chip" [ngClass]="'st-' + m.map_state.replace('_location','').replace('_unavailable','').replace('device_','').replace('authorized_','')">{{ m.map_state.replace('_', ' ') }}</span>
                      } @else {
                        <span class="text-muted">—</span>
                      }
                    </td>
                    <td class="act-cell">
                      @if (!m.check_in) {
                        <button type="button" class="btn-sm btn-blue" (click)="openEmpFaceModal(m, 'scan_verify')">
                          <mat-icon>face</mat-icon> Scan Face
                        </button>
                      } @else {
                        <span class="text-muted">Checked In</span>
                      }
                      <button type="button" class="btn-sm btn-amber" (click)="openEmpFaceModal(m, 'direct_enroll')">Register Face</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel-card">
          <h3>Temporary Street Transfers (Street A → Street B)</h3>
          <div class="form-row">
            <select class="fc" [(ngModel)]="transferForm.employeeId">
              <option value="">Employee</option>
              @for (e of employees(); track e.id) {
                <option [value]="e.id">{{ e.employee_code }} — {{ e.full_name }}</option>
              }
            </select>
            <select class="fc" [(ngModel)]="transferForm.toWorkAreaId">
              <option value="">Destination Street</option>
              @for (s of streets(); track s.id) {
                <option [value]="s.id">{{ s.route_name }}</option>
              }
            </select>
            <input class="fc" [(ngModel)]="transferForm.reason" placeholder="Reason for transfer" />
            <button type="button" class="btn-pri" (click)="createTransfer()">Authorize Transfer</button>
          </div>
          <div class="table-wrap mt-12">
            <table class="data-tbl">
              <thead><tr><th>Employee</th><th>From → To</th><th>Effective</th><th>Minutes</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                @for (t of transfers(); track t.id) {
                  <tr>
                    <td><strong>{{ t.employee_name }}</strong></td>
                    <td>{{ t.from_street_name || 'Street A' }} → <strong>{{ t.to_street_name }}</strong></td>
                    <td>{{ t.effective_at | date:'dd MMM, hh:mm a' }}</td>
                    <td>{{ t.transfer_minutes || 0 }} min</td>
                    <td><span class="badge" [ngClass]="t.status === 'active' ? 'b-acknowledged' : 'b-closed'">{{ t.status | uppercase }}</span></td>
                    <td>
                      @if (t.status === 'active') {
                        <button type="button" class="btn-sm btn-green" (click)="endTransfer(t)">End Transfer</button>
                      } @else { — }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 5: CLEANING INSPECTIONS (PASS / REWORK / UNINSPECTED) -->
      @if (tab() === 'inspections') {
        <div class="panel-card">
          <h3>Record Field Cleaning Inspection</h3>
          <p class="sub-hint">If no inspection takes place, reports show <b>Uninspected</b>. A GPS visit alone cannot give a street a passing result.</p>
          <div class="form-grid">
            <select class="fc" [(ngModel)]="inspForm.workAreaId">
              <option value="">Select Street Segment</option>
              @for (s of streets(); track s.id) {
                <option [value]="s.id">{{ s.route_name }}</option>
              }
            </select>
            <select class="fc" [(ngModel)]="inspForm.outcome">
              <option value="pass">Pass (Close Inspection)</option>
              <option value="rework">Rework Required</option>
              <option value="failure">Failure</option>
            </select>
            <input class="fc" [(ngModel)]="inspForm.notes" placeholder="Observations / findings" />
            <input class="fc" [(ngModel)]="inspForm.reworkNotes" placeholder="Corrective action (if rework)" />
            <button type="button" class="btn-pri" (click)="createInspection()">Save Inspection</button>
          </div>
        </div>

        <div class="panel-card">
          <h3>Inspection Log &amp; Rework Queue</h3>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead><tr><th>Date</th><th>Street</th><th>Inspector</th><th>Outcome</th><th>Observations</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                @for (i of inspections(); track i.id) {
                  <tr>
                    <td>{{ i.inspection_date | date:'dd MMM yyyy' }}</td>
                    <td><strong>{{ i.street_name || '—' }}</strong><small class="d-block text-muted">{{ i.ward_name || '' }}</small></td>
                    <td>{{ i.inspector_name || '—' }}</td>
                    <td><span class="badge" [ngClass]="i.outcome === 'pass' ? 'b-closed' : 'b-open'">{{ i.outcome | uppercase }}</span></td>
                    <td>{{ i.notes }}<small class="d-block text-muted">{{ i.rework_notes || '' }}</small></td>
                    <td>{{ i.status }}</td>
                    <td>
                      @if (i.status === 'rework_open') {
                        <button type="button" class="btn-sm btn-green" (click)="reinspectPass(i)">Re-inspect &amp; Pass</button>
                      } @else { — }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 6: DISPUTES, INDEPENDENT REVIEWER, REPORT SCHEDULES & REVISIONS -->
      @if (tab() === 'disputes') {
        <div class="panel-card">
          <h3>Disputes &amp; Admin Review Queue</h3>
          <p class="sub-hint">Admin has full authority to approve or reject disputes with a reason (self-approval is still blocked). Approved manual corrections stay distinguishable from face check-ins.</p>
          <div class="table-wrap">
            <table class="data-tbl">
              <thead><tr><th>Employee</th><th>Date / Event</th><th>Employee Reason</th><th>Supervisor Context</th><th>Decision</th><th>Actions</th></tr></thead>
              <tbody>
                @for (d of disputes(); track d.id) {
                  <tr>
                    <td><strong>{{ d.employee_name }}</strong><small class="d-block text-muted">{{ d.employee_code }}</small></td>
                    <td>{{ d.attendance_date | date:'dd MMM yyyy' }}<small class="d-block text-muted">{{ d.event_type }}</small></td>
                    <td>{{ d.reason }} @if (d.appealed) { <span class="badge b-escalated d-block mt-4">APPEALED: {{ d.appeal_reason }}</span> }</td>
                    <td>{{ d.supervisor_note || '—' }}</td>
                    <td>
                      <span class="badge" [ngClass]="d.reviewer_decision === 'approved' ? 'b-closed' : (d.reviewer_decision === 'rejected' ? 'b-open' : 'b-escalated')">
                        {{ d.reviewer_decision | uppercase }}
                      </span>
                      @if (d.manual_correction_type) {
                        <small class="d-block text-muted">{{ d.manual_correction_type }}</small>
                      }
                    </td>
                    <td class="act-cell">
                      <button type="button" class="btn-sm btn-blue" (click)="addSupNote(d)">Add Note</button>
                      @if (d.reviewer_decision === 'pending') {
                        <button type="button" class="btn-sm btn-green" (click)="decideDispute(d, 'approved')">Approve</button>
                        <button type="button" class="btn-sm btn-red" (click)="decideDispute(d, 'rejected')">Reject</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="grid-2">
          <div class="panel-card">
            <h3>Report Schedule (IST)</h3>
            @for (slot of schedules().slots || []; track slot.slot) {
              <div class="sched-row">
                <div><strong>{{ slot.label }}</strong><small class="d-block text-muted">{{ slot.description }}</small></div>
                <button type="button" class="btn-sm btn-blue" (click)="runSlot(slot.slot)">Run Now</button>
              </div>
            }
          </div>

          <div class="panel-card">
            <h3>Report Revision History</h3>
            @for (rev of revisions(); track rev.id) {
              <div class="sched-row">
                <div>
                  <strong>{{ rev.report_code }} v{{ rev.revision_number }} ({{ rev.work_date | date:'dd MMM yyyy' }})</strong>
                  <small class="d-block text-muted">{{ rev.reason }}</small>
                </div>
                <small class="text-muted">{{ rev.changed_by_name || 'System' }}</small>
              </div>
            } @empty {
              <p class="text-muted">No material revisions recorded yet.</p>
            }
          </div>
        </div>
      }
      <!-- FULL MOVEMENT HISTORY MAP MODAL (WORKS AFTER PUNCH-OUT & FOR ANY PAST DATE!) -->
      @if (historyData(); as hd) {
        <div style="position:fixed;inset:0;background:rgba(15,23,42,0.82);z-index:2100;display:flex;align-items:center;justify-content:center;padding:16px;">
          <div style="background:#fff;border-radius:16px;max-width:980px;width:100%;max-height:92vh;overflow-y:auto;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,0.45);">
            <div style="padding:14px 20px;background:#0f172a;color:#fff;display:flex;justify-content:space-between;align-items:center;border-radius:16px 16px 0 0;">
              <div>
                <h3 style="margin:0;color:#fff;">🗺 Full Movement History — {{ hd.employee?.employee_name }} ({{ hd.employee?.employee_code }})</h3>
                <small style="color:#cbd5e1;">Date: <b>{{ hd.date }}</b> • {{ hd.trail?.length || 0 }} GPS points • {{ (hd.total_walked_m || 0) >= 1000 ? ((hd.total_walked_m/1000).toFixed(2) + ' km') : ((hd.total_walked_m || 0) + ' m') }} walked • {{ hd.outside_points_count || 0 }} outside pts</small>
              </div>
              <button type="button" (click)="closeHistoryTrail()" style="border:none;background:rgba(255,255,255,0.2);color:#fff;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:800;">✕ Close</button>
            </div>
            <div style="padding:14px 18px;display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#f8fafc;border-bottom:1px solid #e2e8f0;">
              <div style="display:flex;gap:10px;align-items:center;">
                @if (hd.attendance?.check_in_photo) {
                  <img [src]="hd.attendance.check_in_photo" (click)="previewPhoto.set(hd.attendance.check_in_photo)" style="width:56px;height:56px;object-fit:cover;border-radius:10px;border:2px solid #16a34a;cursor:pointer;" />
                }
                <div style="font-size:0.8rem;">
                  <strong style="color:#15803d;">🟢 Punch In: {{ hd.attendance?.check_in || '—' }}</strong>
                  @if (hd.attendance?.check_in_lat) {
                    <a [href]="'https://www.google.com/maps?q=' + hd.attendance.check_in_lat + ',' + hd.attendance.check_in_lng" target="_blank" class="d-block" style="color:#2563eb;font-weight:700;">📍 {{ hd.attendance.check_in_address || 'Open Map' }} ↗</a>
                  }
                </div>
              </div>
              <div style="display:flex;gap:10px;align-items:center;">
                @if (hd.attendance?.check_out_photo) {
                  <img [src]="hd.attendance.check_out_photo" (click)="previewPhoto.set(hd.attendance.check_out_photo)" style="width:56px;height:56px;object-fit:cover;border-radius:10px;border:2px solid #dc2626;cursor:pointer;" />
                }
                <div style="font-size:0.8rem;">
                  <strong style="color:#b91c1c;">🔴 Punch Out: {{ hd.attendance?.check_out || 'Still Active / Not Out' }}</strong>
                  @if (hd.attendance?.check_out_lat) {
                    <a [href]="'https://www.google.com/maps?q=' + hd.attendance.check_out_lat + ',' + hd.attendance.check_out_lng" target="_blank" class="d-block" style="color:#2563eb;font-weight:700;">📍 {{ hd.attendance.check_out_address || 'Open Map' }} ↗</a>
                  }
                </div>
              </div>
            </div>
            <div id="histTrailMap" style="height:400px;width:100%;background:#e2e8f0;"></div>
            @if ((hd.trail || []).length === 0) {
              <div style="padding:14px;text-align:center;color:#64748b;font-weight:600;">No GPS movement points recorded on {{ hd.date }}.</div>
            }
          </div>
        </div>
      }

      <!-- INLINE LIVE EYE-BLINK CAMERA MODAL FOR ADMIN / SUPERVISOR -->
      @if (empFaceModalEmp()) {
        <div style="position:fixed;inset:0;background:rgba(15,23,42,0.75);z-index:2000;display:flex;align-items:center;justify-content:center;padding:16px;">
          <div style="background:#fff;border-radius:16px;max-width:420px;width:100%;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <div>
                <h3 style="margin:0;font-size:1.05rem;">
                  {{ empFaceModalMode() === 'direct_enroll' ? 'Register Face (Eye Blink)' : 'Scan Face for Attendance' }}
                </h3>
                <small style="color:#64748b;">{{ empFaceModalEmp()?.employee_name }} ({{ empFaceModalEmp()?.employee_code }})</small>
              </div>
              <button type="button" (click)="closeEmpFaceModal()" style="border:none;background:#f1f5f9;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">✕</button>
            </div>
            <div style="border-radius:12px;overflow:hidden;background:#0f172a;position:relative;margin-bottom:10px;">
              <video id="supEmpFaceVideo" autoplay muted playsinline style="width:100%;height:260px;object-fit:cover;display:block;"></video>
              <button type="button" (click)="toggleEmpFaceCamera()" style="position:absolute;top:8px;right:8px;border:none;background:rgba(15,23,42,0.85);color:#fff;padding:6px 11px;border-radius:8px;font-size:0.75rem;font-weight:700;cursor:pointer;">
                🔄 {{ empFaceFacingMode() === 'environment' ? 'Front Cam' : 'Back Cam' }}
              </button>
              <div style="padding:8px 10px;background:rgba(15,23,42,0.9);color:#e2e8f0;font-size:0.8rem;text-align:center;font-weight:700;">
                {{ empFaceModalStatus() }}
              </div>
            </div>
            <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
              <button type="button" class="btn-ref" (click)="closeEmpFaceModal()">Cancel</button>
              @if (empFaceStreamActive()) {
                <button type="button" class="btn-sm btn-amber" (click)="captureEmpFaceNow()">📸 Capture Now</button>
              }
              <button type="button" class="btn-pri" [disabled]="empFaceModalBusy()" (click)="runEmpFaceCapture()">
                {{ empFaceModalBusy() ? 'Scanning...' : 'Start Scan (' + (empFaceFacingMode() === 'environment' ? 'Back' : 'Front') + ')' }}
              </button>
            </div>
          </div>
        </div>
      }
      @if (selectedProfileEmpId()) {
        <app-employee-overview-modal
          [employeeId]="selectedProfileEmpId()!"
          (close)="selectedProfileEmpId.set(null)"
          (changed)="refreshCurrent()">
        </app-employee-overview-modal>
      }
    </div>
  `,
  styles: [`
    .ops-page { display: flex; flex-direction: column; gap: 16px; padding-bottom: 84px; }
    .ops-head { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .eyebrow { display: inline-block; font-size: 0.68rem; font-weight: 800; letter-spacing: 0.08em; color: #059669; margin-bottom: 4px; }
    .ops-head h1 { margin: 0; font-size: 1.35rem; font-weight: 800; color: #0f172a; }
    .ops-head p { margin: 4px 0 0; font-size: 0.82rem; color: #64748b; }
    .btn-ref { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 14px; border-radius: 10px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

    .rules-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; background: linear-gradient(135deg, #064e3b, #0f172a); color: #fff; padding: 14px 18px; border-radius: 14px; }
    .rule-item strong { display: block; font-size: 1.05rem; color: #6ee7b7; }
    .rule-item span { font-size: 0.72rem; color: #cbd5e1; }

    .ops-tabs { display: flex; flex-wrap: wrap; gap: 6px; padding-bottom: 2px; }
    .ops-tabs button { border: 1px solid #e2e8f0; background: #fff; color: #475569; padding: 9px 14px; border-radius: 11px; font-weight: 700; font-size: 0.82rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap; }
    .ops-tabs button mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .ops-tabs button.active { background: #059669; color: #fff; border-color: #059669; }

    .kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
    .kpi { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; }
    .kpi small { font-size: 0.74rem; color: #64748b; font-weight: 600; display: block; }
    .kpi strong { font-size: 1.55rem; color: #0f172a; font-weight: 800; }
    .kpi.k-green strong { color: #059669; }
    .kpi.k-blue strong { color: #2563eb; }
    .kpi.k-amber strong { color: #d97706; }
    .kpi.k-red strong { color: #dc2626; }

    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 20px; }
    .panel-card h3 { margin: 0 0 10px; font-size: 1rem; font-weight: 800; color: #0f172a; }
    .panel-head-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 10px; }
    .sub-hint { font-size: 0.78rem; color: #64748b; margin: 0 0 10px; }

    .state-legend { display: flex; flex-wrap: wrap; gap: 8px; }
    .st-chip { padding: 6px 12px; border-radius: 20px; font-size: 0.76rem; font-weight: 700; text-transform: capitalize; }
    .st-inside { background: #dcfce7; color: #166534; }
    .st-checking { background: #fef3c7; color: #92400e; }
    .st-outside { background: #fee2e2; color: #991b1b; }
    .st-gps { background: #e2e8f0; color: #334155; }
    .st-offline { background: #cbd5e1; color: #0f172a; }
    .st-break { background: #dbeafe; color: #1e40af; }

    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 16px; }
    .form-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 8px; align-items: center; }
    .fc { border: 1px solid #cbd5e1; border-radius: 9px; padding: 8px 10px; font-size: 0.83rem; background: #fff; min-width: 0; flex: 1; }
    .chip-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .info-chip { background: #f1f5f9; color: #334155; border-radius: 8px; padding: 5px 10px; font-size: 0.76rem; font-weight: 600; }

    .btn-pri { border: none; background: #0f172a; color: #fff; padding: 8px 14px; border-radius: 9px; font-weight: 700; font-size: 0.82rem; cursor: pointer; }
    .btn-green-lg { border: none; background: #059669; color: #fff; padding: 9px 14px; border-radius: 10px; font-weight: 700; font-size: 0.82rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

    .table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .pager-bar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 12px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 0.78rem; color: #475569; font-weight: 600; }
    .pager-btns { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .data-tbl { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    .data-tbl th { text-align: left; padding: 9px 10px; background: #f8fafc; color: #64748b; font-size: 0.71rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; }
    .data-tbl td { padding: 10px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .empty-td { text-align: center; color: #64748b; padding: 24px !important; }
    .d-block { display: block; }
    .mt-4 { margin-top: 4px; }
    .mt-12 { margin-top: 12px; }
    .text-muted { color: #64748b; }

    .badge { padding: 3px 8px; border-radius: 7px; font-size: 0.69rem; font-weight: 800; display: inline-block; }
    .b-open { background: #fee2e2; color: #b91c1c; }
    .b-acknowledged { background: #dbeafe; color: #1d4ed8; }
    .b-escalated { background: #fef3c7; color: #b45309; }
    .b-closed { background: #dcfce7; color: #15803d; }

    .act-cell { white-space: nowrap; }
    .btn-sm { border: none; padding: 5px 9px; border-radius: 7px; font-size: 0.73rem; font-weight: 700; cursor: pointer; margin-right: 4px; display: inline-flex; align-items: center; gap: 3px; }
    .btn-sm mat-icon { font-size: 14px; width: 14px; height: 14px; }
    .btn-blue { background: #2563eb; color: #fff; }
    .btn-amber { background: #f59e0b; color: #fff; }
    .btn-green { background: #059669; color: #fff; }
    .btn-red { background: #dc2626; color: #fff; }

    .sched-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #f1f5f9; }
    .sched-row:last-child { border-bottom: none; }
  `]
})
export class TrackerOperationsPageComponent implements OnInit {
  private ops = inject(FieldOperationsService);
  private tracking = inject(WorkAreaTrackingService);
  private faceService = inject(FaceRecognitionService);
  private route = inject(ActivatedRoute);
  private snack = inject(MatSnackBar);

  tab = signal<'control' | 'attendance' | 'face-logs' | 'staff' | 'roster' | 'approvals' | 'team' | 'inspections' | 'disputes'>('control');
  rosterDate = new Date().toISOString().slice(0, 10);
  attendanceDate = this.rosterDate;
  faceFilter: 'all' | 'registered' | 'unregistered' = 'all';
  faceLogDate = this.rosterDate;
  faceLogStatus = 'all';

  filteredAttendanceRows(): any[] {
    const rows: any[] = this.attendanceData()?.rows || [];
    if (this.faceFilter === 'registered') return rows.filter((r) => Boolean(r.has_face_descriptor));
    if (this.faceFilter === 'unregistered') return rows.filter((r) => !r.has_face_descriptor);
    return rows;
  }

  controlRoom = signal<any>(null);
  attendanceData = signal<any>(null);
  faceLogsData = signal<any>(null);
  previewPhoto = signal<string | null>(null);
  historyData = signal<any>(null);
  private histMap: L.Map | null = null;
  empFaceModalEmp = signal<any>(null);
  empFaceModalMode = signal<'scan_verify' | 'direct_enroll'>('scan_verify');
  empFaceModalStatus = signal<string>('Tap "Start Scan" to open camera (Back/Front switch available)');
  empFaceModalBusy = signal<boolean>(false);
  empFaceFacingMode = signal<'user' | 'environment'>('environment');
  empFaceStreamActive = signal<boolean>(false);
  private empFaceStream: MediaStream | null = null;
  staffList = signal<any[]>([]);
  supervisors = signal<any[]>([]);
  zones = signal<any[]>([]);
  wards = signal<any[]>([]);
  streets = signal<any[]>([]);
  employees = signal<any[]>([]);
  rosters = signal<any[]>([]);
  previousRoutes = signal<any[]>([]);
  deviceAlerts = signal<any[]>([]);
  selectedProfileEmpId = signal<string | null>(null);
  pendingDeviceAlertCount = computed(() => this.deviceAlerts().filter((a) => a.status === 'unreviewed').length);
  devices = signal<any[]>([]);
  faceEnrollments = signal<any[]>([]);
  team = signal<any[]>([]);
  transfers = signal<any[]>([]);
  inspections = signal<any[]>([]);
  disputes = signal<any[]>([]);
  schedules = signal<any>({ slots: [], runs: [] });
  revisions = signal<any[]>([]);

  zoneForm = { name: '', code: '' };
  wardForm = { zoneId: '', name: '', code: '' };
  rosterForm = { employeeId: '', workAreaId: '', rosterType: 'recurring', startDate: this.rosterDate, endDate: '' };
  transferForm = { employeeId: '', toWorkAreaId: '', reason: '' };
  inspForm = { workAreaId: '', outcome: 'pass', notes: '', reworkNotes: '' };
  staffForm = { role: 'Employee', firstName: '', lastName: '', phone: '', email: '', employeeCode: '', username: '', supervisorId: '', password: '' };

  ngOnInit(): void {
    this.loadCommon();
    this.route.queryParams.subscribe((params) => {
      const t = params['tab'];
      const valid = ['control', 'attendance', 'face-logs', 'staff', 'roster', 'approvals', 'team', 'inspections', 'disputes'];
      if (t && valid.includes(t)) {
        this.setTab(t);
      } else {
        this.loadControlRoom();
      }
    });
  }

  setTab(t: any): void {
    this.tab.set(t);
    this.refreshCurrent();
  }

  refreshCurrent(): void {
    const t = this.tab();
    if (t === 'control') this.loadControlRoom();
    if (t === 'attendance') this.loadAttendance();
    if (t === 'face-logs') this.loadFaceLogs();
    if (t === 'staff') this.loadStaff();
    if (t === 'roster') this.loadRoster();
    if (t === 'approvals') this.loadApprovals();
    if (t === 'team') this.loadTeam();
    if (t === 'inspections') this.loadInspections();
    if (t === 'disputes') this.loadDisputes();
  }

  // Server-side pagination state (handles 3,000+ employees smoothly)
  attPage = 1; attLimit = 25; attSearch = '';
  attTotal = signal(0); attTotalPages = signal(1);
  faceLogPage = 1; faceLogLimit = 25; faceLogSearch = '';
  faceLogTotal = signal(0); faceLogTotalPages = signal(1);
  staffPage = 1; staffLimit = 25; staffSearch = '';
  staffTotal = signal(0); staffTotalPages = signal(1);
  prevRoutePage = 1; prevRouteLimit = 25; prevRouteSearch = '';
  prevRouteTotal = signal(0); prevRouteTotalPages = signal(1);

  loadAttendance(): void {
    const statusParam = this.faceFilter === 'registered' ? 'face_registered' : (this.faceFilter === 'unregistered' ? 'face_missing' : 'all');
    this.ops.getAttendanceRegister(this.attendanceDate, {
      page: this.attPage,
      limit: this.attLimit,
      search: this.attSearch,
      status: statusParam,
    }).subscribe({
      next: (r: any) => {
        this.attendanceData.set(r?.data || null);
        this.attTotal.set(r?.data?.pagination?.total ?? r?.data?.rows?.length ?? 0);
        this.attTotalPages.set(r?.data?.pagination?.totalPages ?? 1);
      },
    });
  }

  openHistoryTrail(row: any): void {
    this.tracking.getHistoryTrail(row.employee_id, this.attendanceDate).subscribe({
      next: (r: any) => {
        this.historyData.set(r?.data || null);
        setTimeout(() => this.renderHistoryMap(r?.data), 120);
      },
      error: (e) => this.snack.open(e?.error?.message || 'Failed to load history trail', 'OK', { duration: 3500 }),
    });
  }

  closeHistoryTrail(): void {
    if (this.histMap) {
      this.histMap.remove();
      this.histMap = null;
    }
    this.historyData.set(null);
  }

  private renderHistoryMap(hd: any): void {
    const el = document.getElementById('histTrailMap');
    if (!el || !hd) return;
    if (this.histMap) {
      this.histMap.remove();
      this.histMap = null;
    }
    this.histMap = L.map(el, { center: [18.5204, 73.8567], zoom: 14 });
    L.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', { maxZoom: 20, attribution: '&copy; Google Maps' }).addTo(this.histMap);
    const bounds = L.latLngBounds([]);

    // Assigned route(s)
    for (const rt of hd.routes || []) {
      if (rt.route_type === 'path' && Array.isArray(rt.path_points) && rt.path_points.length >= 2) {
        const pts: L.LatLngExpression[] = rt.path_points.map((p: any) => [Number(p.lat), Number(p.lng)]);
        L.polyline(pts, { color: '#f59e0b', weight: 4, opacity: 0.8 }).addTo(this.histMap);
        pts.forEach((p) => bounds.extend(p));
      } else if (Number.isFinite(rt.latitude) && Number.isFinite(rt.longitude)) {
        L.circle([rt.latitude, rt.longitude], { radius: rt.radius_m || 250, color: '#0284c7', fillOpacity: 0.12 }).addTo(this.histMap);
        bounds.extend([rt.latitude, rt.longitude]);
      }
    }

    const trail: any[] = hd.trail || [];
    if (trail.length > 0) {
      for (let i = 1; i < trail.length; i++) {
        const p = trail[i - 1], c = trail[i];
        const out = Boolean(c.is_outside || p.is_outside);
        L.polyline([[p.latitude, p.longitude], [c.latitude, c.longitude]], { color: '#fff', weight: 7, opacity: 0.8 }).addTo(this.histMap);
        L.polyline([[p.latitude, p.longitude], [c.latitude, c.longitude]], { color: out ? '#dc2626' : '#16a34a', weight: 4, dashArray: out ? '8 5' : undefined }).addTo(this.histMap);
      }
      trail.forEach((pt, idx) => {
        bounds.extend([pt.latitude, pt.longitude]);
        if (idx === 0 || idx === trail.length - 1 || idx % 5 === 0 || pt.is_outside !== trail[idx - 1]?.is_outside) {
          const tm = new Date(pt.recorded_at).toLocaleTimeString('en-IN');
          L.circleMarker([pt.latitude, pt.longitude], {
            radius: idx === 0 || idx === trail.length - 1 ? 7 : 4,
            color: '#fff', weight: 2,
            fillColor: idx === 0 ? '#059669' : (idx === trail.length - 1 ? '#dc2626' : (pt.is_outside ? '#dc2626' : '#16a34a')),
            fillOpacity: 1
          }).addTo(this.histMap!).bindPopup(`<b>${idx === 0 ? '▶ START' : (idx === trail.length - 1 ? '🏁 END' : (pt.is_outside ? '🚨 OUTSIDE' : '✅ INSIDE'))}</b><br/>Time: ${tm}<br/>Dist: ${Math.round(pt.distance_from_area_m || 0)}m<br/><a href="https://www.google.com/maps?q=${pt.latitude},${pt.longitude}" target="_blank">Open Map ↗</a>`);
        }
      });
    }
    if (bounds.isValid()) this.histMap.fitBounds(bounds, { padding: [45, 45], maxZoom: 17 });
  }

  loadFaceLogs(): void {
    this.ops.listFaceLogs({
      date: this.faceLogDate,
      status: this.faceLogStatus,
      page: this.faceLogPage,
      limit: this.faceLogLimit,
      search: this.faceLogSearch,
    }).subscribe({
      next: (r: any) => {
        this.faceLogsData.set(r?.data || null);
        this.faceLogTotal.set(r?.data?.pagination?.total ?? r?.data?.rows?.length ?? 0);
        this.faceLogTotalPages.set(r?.data?.pagination?.totalPages ?? 1);
      },
    });
  }

  clearEmpSession(row: any): void {
    if (!confirm(`Logout ${row.employee_name} from their active device (${row.active_device_name || 'device'})?`)) return;
    this.ops.resetEmployeeSession(row.employee_id).subscribe({
      next: () => { this.snack.open('Active device session cleared! Employee can now login on a new phone.', 'OK', { duration: 3500 }); this.loadAttendance(); },
      error: (e) => this.snack.open(e?.error?.message || 'Failed', 'OK', { duration: 3500 }),
    });
  }

  openEmpFaceModal(emp: any, mode: 'scan_verify' | 'direct_enroll'): void {
    this.empFaceModalEmp.set(emp);
    this.empFaceModalMode.set(mode);
    this.empFaceModalStatus.set(mode === 'direct_enroll' ? 'Ready to register face (Back/Front camera)' : 'Ready to scan face & mark attendance');
    this.empFaceModalBusy.set(false);
    this.empFaceStreamActive.set(false);
  }

  closeEmpFaceModal(): void {
    this.empFaceStream?.getTracks().forEach((t) => t.stop());
    this.empFaceStream = null;
    this.empFaceStreamActive.set(false);
    this.empFaceModalEmp.set(null);
    this.empFaceModalBusy.set(false);
  }

  async toggleEmpFaceCamera(): Promise<void> {
    const next = this.empFaceFacingMode() === 'environment' ? 'user' : 'environment';
    this.empFaceFacingMode.set(next);
    const video = document.getElementById('supEmpFaceVideo') as HTMLVideoElement | null;
    if (video && this.empFaceStreamActive()) {
      try {
        this.empFaceStream?.getTracks().forEach((t) => t.stop());
        this.empFaceStream = await this.faceService.startCamera(video, next);
      } catch {
        this.snack.open('Could not switch camera on this device.', 'OK', { duration: 2500 });
      }
    }
  }

  async captureEmpFaceNow(): Promise<void> {
    const emp = this.empFaceModalEmp();
    const mode = this.empFaceModalMode();
    const video = document.getElementById('supEmpFaceVideo') as HTMLVideoElement | null;
    if (!emp || !video || !this.empFaceStreamActive()) return;
    this.empFaceModalBusy.set(true);
    this.empFaceModalStatus.set('Capturing face...');
    try {
      const det = mode === 'direct_enroll'
        ? await this.faceService.extractAverageFaceDescriptor(video, 2)
        : await this.faceService.extractFaceDescriptor(video);
      if (!det || !det.descriptor) {
        this.empFaceModalBusy.set(false);
        this.empFaceModalStatus.set(this.faceService.getLastRejectionReason() || 'No full face detected! Center full face clearly inside the frame.');
        return;
      }
      await this.submitEmpFaceResult(emp, mode, Array.from(det.descriptor as ArrayLike<number>), det.photoDataUrl || this.faceService.captureVideoSnapshot(video, 280, 210));
    } catch (e: any) {
      this.empFaceModalBusy.set(false);
      this.empFaceModalStatus.set(e?.message || 'Capture failed');
    }
  }

  private async submitEmpFaceResult(emp: any, mode: 'scan_verify' | 'direct_enroll', descriptor: number[], photoDataUrl: string): Promise<void> {
    let coords: any = {};
    try {
      const pos = await this.faceService.getCurrentPosition(false);
      coords = { latitude: pos.latitude, longitude: pos.longitude, address: pos.address };
    } catch {}
    this.empFaceStream?.getTracks().forEach((t) => t.stop());
    this.empFaceStream = null;
    this.empFaceStreamActive.set(false);

    if (mode === 'direct_enroll') {
      this.ops.directEnrollFace({ employeeId: emp.employee_id, descriptor, photoDataUrl, livenessVerified: true }).subscribe({
        next: (r: any) => {
          this.snack.open(r?.data?.message || 'Face registered & approved!', 'OK', { duration: 4000 });
          this.closeEmpFaceModal();
          this.loadAttendance();
          this.loadTeam();
          this.loadApprovals();
        },
        error: (e) => { this.empFaceModalBusy.set(false); this.empFaceModalStatus.set(e?.error?.message || 'Registration failed'); }
      });
    } else {
      this.ops.supervisorScanVerifyEmployee({
        employeeId: emp.employee_id, descriptor, photoDataUrl, livenessVerified: true, workAreaId: emp.work_area_id || null, ...coords
      }).subscribe({
        next: (r: any) => {
          this.snack.open(r?.data?.message || 'Face verified & marked Present!', 'OK', { duration: 4500 });
          this.closeEmpFaceModal();
          this.loadAttendance();
          this.loadTeam();
        },
        error: (e) => {
          this.empFaceModalBusy.set(false);
          this.empFaceModalStatus.set(e?.error?.message || 'Face mismatch!');
          this.snack.open(e?.error?.message || 'Face scan failed (logged)', 'OK', { duration: 4500 });
        }
      });
    }
  }

  async runEmpFaceCapture(): Promise<void> {
    const emp = this.empFaceModalEmp();
    const mode = this.empFaceModalMode();
    if (!emp) return;
    this.empFaceModalBusy.set(true);
    this.empFaceModalStatus.set('Loading face models & camera...');
    try {
      await this.faceService.ensureModelsLoaded();
      let video: HTMLVideoElement | null = null;
      for (let i = 0; i < 25; i++) {
        video = document.getElementById('supEmpFaceVideo') as HTMLVideoElement | null;
        if (video) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      if (!video) throw new Error('Camera element not ready.');
      this.empFaceStream = await this.faceService.startCamera(video, this.empFaceFacingMode());
      this.empFaceStreamActive.set(true);
      await new Promise((r) => setTimeout(r, 500));

      const blinked = await this.faceService.waitForEyeBlink(video, (m) => this.empFaceModalStatus.set(m), 9000);
      if (!this.empFaceStreamActive()) return;
      if (!blinked) {
        this.empFaceModalBusy.set(false);
        this.empFaceModalStatus.set('Tap "Capture Now" while face is in frame!');
        return;
      }

      this.empFaceModalStatus.set(mode === 'direct_enroll' ? 'Capturing 3-frame face profile...' : 'Matching face...');
      const det = mode === 'direct_enroll'
        ? await this.faceService.extractAverageFaceDescriptor(video, 3)
        : await this.faceService.extractFaceDescriptor(video);
      if (!det || !det.descriptor) {
        this.empFaceModalBusy.set(false);
        this.empFaceModalStatus.set('No clear face detected. Tap "Capture Now".');
        return;
      }
      await this.submitEmpFaceResult(emp, mode, Array.from(det.descriptor as ArrayLike<number>), det.photoDataUrl || this.faceService.captureVideoSnapshot(video, 280, 210));
    } catch (e: any) {
      this.empFaceStream?.getTracks().forEach((t) => t.stop());
      this.empFaceStream = null;
      this.empFaceStreamActive.set(false);
      this.empFaceModalBusy.set(false);
      this.empFaceModalStatus.set(e?.message || 'Camera / face scan failed');
    }
  }

  markAtt(row: any, action: 'mark_present' | 'check_out' | 'mark_absent' | 'mark_leave'): void {
    this.ops.manageAttendance({ employeeId: row.employee_id, date: this.attendanceDate, action }).subscribe({
      next: () => {
        this.snack.open(`${row.employee_code}: ${action.replace('_', ' ')} saved!`, 'OK', { duration: 2500 });
        this.loadAttendance();
      },
      error: (e) => this.snack.open(e?.error?.message || 'Failed', 'OK', { duration: 3500 }),
    });
  }

  loadStaff(): void {
    this.ops.listStaff({
      page: this.staffPage,
      limit: this.staffLimit,
      search: this.staffSearch,
    }).subscribe({
      next: (r: any) => {
        const d = r?.data;
        if (d && Array.isArray(d.items)) {
          this.staffList.set(d.items);
          this.staffTotal.set(d.total ?? d.items.length);
          this.staffTotalPages.set(d.totalPages ?? 1);
        } else {
          const arr = Array.isArray(d) ? d : [];
          this.staffList.set(arr);
          this.staffTotal.set(arr.length);
          this.staffTotalPages.set(1);
        }
      },
    });
    this.ops.listSupervisors().subscribe({ next: (r: any) => this.supervisors.set(r?.data || []) });
  }

  createStaff(): void {
    if (!this.staffForm.firstName.trim() || !this.staffForm.password) {
      this.snack.open('First name and password (min 6 chars) are required.', 'OK', { duration: 3500 });
      return;
    }
    this.ops.createStaff(this.staffForm).subscribe({
      next: (r: any) => {
        this.snack.open(r?.data?.message || 'Account created!', 'OK', { duration: 5000 });
        this.staffForm = { role: 'Employee', firstName: '', lastName: '', phone: '', email: '', employeeCode: '', username: '', supervisorId: '', password: '' };
        this.loadStaff();
        this.loadCommon();
      },
      error: (e) => this.snack.open(e?.error?.message || 'Failed to create account', 'OK', { duration: 4500 }),
    });
  }

  decideStaff(st: any, decision: 'approved' | 'rejected'): void {
    const note = decision === 'approved' ? 'Approved by Admin' : (prompt('Reason for rejecting employee:', 'Verification incomplete') || '');
    if (decision === 'rejected' && !note) return;
    this.ops.approveStaff(st.employee_id, decision, note).subscribe({
      next: () => {
        this.snack.open(`Employee ${st.employee_code} ${decision}!`, 'OK', { duration: 3000 });
        this.loadStaff();
      },
      error: (e) => this.snack.open(e?.error?.message || 'Failed', 'OK', { duration: 4000 }),
    });
  }

  loadCommon(): void {
    this.tracking.listTrackingEmployees().subscribe({ next: (r: any) => this.employees.set(r?.data?.employees || []) });
    this.ops.listStreets().subscribe({ next: (r: any) => this.streets.set(r?.data || []) });
  }

  loadControlRoom(): void {
    this.ops.getControlRoom().subscribe({ next: (r: any) => this.controlRoom.set(r?.data || null) });
  }
  loadRoster(): void {
    this.ops.listZones().subscribe({ next: (r: any) => this.zones.set(r?.data || []) });
    this.ops.listWards().subscribe({ next: (r: any) => this.wards.set(r?.data || []) });
    this.ops.listRosters(this.rosterDate).subscribe({ next: (r: any) => this.rosters.set(r?.data || []) });
    this.loadPreviousRoutes();
  }

  loadPreviousRoutes(): void {
    this.ops.listPreviousRoutes(undefined, {
      page: this.prevRoutePage,
      limit: this.prevRouteLimit,
      search: this.prevRouteSearch,
    }).subscribe({
      next: (r: any) => {
        const d = r?.data;
        if (d && Array.isArray(d.items)) {
          this.previousRoutes.set(d.items);
          this.prevRouteTotal.set(d.total ?? d.items.length);
          this.prevRouteTotalPages.set(d.totalPages ?? 1);
        } else {
          const arr = Array.isArray(d) ? d : [];
          this.previousRoutes.set(arr);
          this.prevRouteTotal.set(arr.length);
          this.prevRouteTotalPages.set(1);
        }
      },
    });
  }

  copyYesterdayRoster(): void {
    this.ops.reassignPreviousRoute({ copyAll: true, targetDate: this.rosterDate }).subscribe({
      next: (r: any) => {
        this.snack.open(r?.data?.message || 'Copied previous day roster!', 'OK', { duration: 4000 });
        this.loadRoster();
      },
      error: (e) => this.snack.open(e?.error?.message || 'Failed to copy yesterday roster', 'OK', { duration: 3500 }),
    });
  }

  reassignPrevRoute(pr: any): void {
    this.ops.reassignPreviousRoute({
      employeeId: pr.employee_id,
      workAreaId: pr.work_area_id,
      targetDate: this.rosterDate,
    }).subscribe({
      next: (r: any) => {
        this.snack.open(r?.data?.message || `Re-assigned ${pr.street_name} to ${pr.employee_name}!`, 'OK', { duration: 3500 });
        this.loadRoster();
      },
      error: (e) => this.snack.open(e?.error?.message || 'Failed to re-assign route', 'OK', { duration: 3500 }),
    });
  }
  loadApprovals(): void {
    this.tracking.listDeviceAlerts().subscribe({ next: (r: any) => this.deviceAlerts.set(r?.data?.alerts || []) });
    this.ops.listDevices().subscribe({ next: (r: any) => this.devices.set(r?.data || []) });
    this.ops.listFaceEnrollments().subscribe({ next: (r: any) => this.faceEnrollments.set(r?.data || []) });
  }
  resolveNewDeviceRequest(al: any, action: 'approved_new_device' | 'flagged'): void {
    const label = action === 'approved_new_device'
      ? `Approve new device "${al.new_device_name || al.new_device_id}" for ${al.employee_name}? Old phone will be logged out.`
      : `Reject new device request from ${al.employee_name}?`;
    if (!confirm(label)) return;
    this.tracking.resolveDeviceAlert(al.id, action).subscribe({
      next: () => {
        this.snack.open(
          action === 'approved_new_device'
            ? 'New device approved! Old phone logged out — employee can now log in on the new phone.'
            : 'Device-change request rejected.',
          'OK',
          { duration: 4500 }
        );
        this.loadApprovals();
      },
      error: (e) => this.snack.open(e?.error?.message || 'Failed to update request', 'OK', { duration: 4000 })
    });
  }
  loadTeam(): void {
    this.ops.getMyTeam().subscribe({ next: (r: any) => this.team.set(r?.data || []) });
    this.ops.listTransfers().subscribe({ next: (r: any) => this.transfers.set(r?.data || []) });
  }
  loadInspections(): void {
    this.ops.listInspections().subscribe({ next: (r: any) => this.inspections.set(r?.data || []) });
  }
  loadDisputes(): void {
    this.ops.listDisputes().subscribe({ next: (r: any) => this.disputes.set(r?.data || []) });
    this.ops.getReportSchedules().subscribe({ next: (r: any) => this.schedules.set(r?.data || { slots: [], runs: [] }) });
    this.ops.listReportRevisions().subscribe({ next: (r: any) => this.revisions.set(r?.data || []) });
  }

  acknowledge(al: any): void {
    const note = prompt('Add acknowledgement note:', 'Called worker to confirm status');
    if (note === null) return;
    this.ops.acknowledgeAlert(al.id, note).subscribe({
      next: () => { this.snack.open('Alert acknowledged', 'OK', { duration: 3000 }); this.loadControlRoom(); },
      error: (e) => this.snack.open(e?.error?.message || 'Failed', 'OK', { duration: 4000 }),
    });
  }
  escalate(al: any): void {
    const reason = prompt('Escalation reason for Independent Reviewer:', 'Repeated unverified exit');
    if (!reason) return;
    this.ops.escalateAlert(al.id, reason).subscribe({
      next: () => { this.snack.open('Escalated to Independent Reviewer', 'OK', { duration: 3000 }); this.loadControlRoom(); },
      error: (e) => this.snack.open(e?.error?.message || 'Failed', 'OK', { duration: 4000 }),
    });
  }
  closeAlert(al: any): void {
    const reason = prompt('Closure reason:', 'Verified return to assigned street');
    if (!reason) return;
    this.ops.closeAlert(al.id, reason).subscribe({
      next: () => { this.snack.open('Incident closed', 'OK', { duration: 3000 }); this.loadControlRoom(); },
      error: (e) => this.snack.open(e?.error?.message || 'Failed', 'OK', { duration: 4000 }),
    });
  }

  createZone(): void {
    if (!this.zoneForm.name.trim()) return;
    this.ops.createZone(this.zoneForm).subscribe({
      next: () => { this.zoneForm = { name: '', code: '' }; this.snack.open('Zone created', 'OK', { duration: 2500 }); this.loadRoster(); },
    });
  }
  createWard(): void {
    if (!this.wardForm.name.trim()) return;
    this.ops.createWard(this.wardForm).subscribe({
      next: () => { this.wardForm = { zoneId: '', name: '', code: '' }; this.snack.open('Ward created', 'OK', { duration: 2500 }); this.loadRoster(); },
    });
  }
  createRoster(): void {
    this.ops.createRoster(this.rosterForm).subscribe({
      next: () => { this.snack.open('Roster entry saved', 'OK', { duration: 2500 }); this.loadRoster(); },
      error: (e) => this.snack.open(e?.error?.message || 'Failed', 'OK', { duration: 4000 }),
    });
  }
  publishToday(): void {
    this.ops.publishRoster(this.rosterDate).subscribe({
      next: (r: any) => { this.snack.open(`Published ${r?.data?.publishedCount || 0} roster assignments!`, 'OK', { duration: 3000 }); this.loadRoster(); },
    });
  }

  approveDev(d: any): void {
    this.ops.approveDevice(d.employee_id, 'Verified phone link').subscribe({
      next: () => { this.snack.open('Phone approved', 'OK', { duration: 2500 }); this.loadApprovals(); },
    });
  }
  revokeDev(d: any): void {
    const reason = prompt('Reason for revoking phone:', 'Phone reported lost/replaced');
    if (!reason) return;
    this.ops.revokeDevice(d.employee_id, reason).subscribe({
      next: () => { this.snack.open('Phone revoked', 'OK', { duration: 2500 }); this.loadApprovals(); },
    });
  }
  reviewFace(f: any, decision: string): void {
    const reason = decision === 'approved' ? 'Verified against employee ID record' : (prompt('Reason for retake:', 'Image too dark — please retake') || '');
    if (decision !== 'approved' && !reason) return;
    this.ops.reviewFaceEnrollment(f.id, decision, reason).subscribe({
      next: () => { this.snack.open(`Face enrollment: ${decision}`, 'OK', { duration: 3000 }); this.loadApprovals(); },
      error: (e) => this.snack.open(e?.error?.message || 'Failed', 'OK', { duration: 4000 }),
    });
  }

  supervisorScan(m: any): void {
    this.ops.supervisorScanConfirm({ employeeId: m.employee_id, workAreaId: m.work_area_id, matchConfidence: 97.2, livenessVerified: true }).subscribe({
      next: (r: any) => { this.snack.open(r?.data?.message || 'Attendance confirmed as Present / Tracking pending', 'OK', { duration: 5000 }); this.loadTeam(); },
      error: (e) => this.snack.open(e?.error?.message || 'Scan failed', 'OK', { duration: 4000 }),
    });
  }
  createTransfer(): void {
    if (!this.transferForm.employeeId || !this.transferForm.toWorkAreaId) return;
    this.ops.createTransfer(this.transferForm).subscribe({
      next: () => { this.transferForm = { employeeId: '', toWorkAreaId: '', reason: '' }; this.snack.open('Transfer authorized', 'OK', { duration: 2500 }); this.loadTeam(); },
    });
  }
  endTransfer(t: any): void {
    this.ops.endTransfer(t.id).subscribe({
      next: () => { this.snack.open('Transfer completed', 'OK', { duration: 2500 }); this.loadTeam(); },
    });
  }

  createInspection(): void {
    if (!this.inspForm.workAreaId) return;
    this.ops.createInspection(this.inspForm).subscribe({
      next: () => { this.inspForm = { workAreaId: '', outcome: 'pass', notes: '', reworkNotes: '' }; this.snack.open('Inspection recorded', 'OK', { duration: 2500 }); this.loadInspections(); },
    });
  }
  reinspectPass(i: any): void {
    this.ops.createInspection({ workAreaId: i.work_area_id, outcome: 'pass', notes: 'Re-inspection passed after corrective cleanup', reinspectionOf: i.id }).subscribe({
      next: () => { this.snack.open('Rework closed as Pass!', 'OK', { duration: 2500 }); this.loadInspections(); },
    });
  }

  addSupNote(d: any): void {
    const note = prompt('Supervisor context note for Independent Reviewer:', d.supervisor_note || 'Verified shift assignment and crew presence');
    if (!note) return;
    this.ops.addSupervisorNote(d.id, note).subscribe({
      next: () => { this.snack.open('Supervisor note added', 'OK', { duration: 2500 }); this.loadDisputes(); },
    });
  }
  decideDispute(d: any, decision: string): void {
    const reason = prompt(`Reason for ${decision}:`, decision === 'approved' ? 'Evidence verified; approved manual correction' : 'Insufficient evidence');
    if (!reason) return;
    this.ops.reviewDispute(d.id, { reviewerDecision: decision, reviewerReason: reason }).subscribe({
      next: () => { this.snack.open(`Dispute ${decision}!`, 'OK', { duration: 3000 }); this.loadDisputes(); },
      error: (e) => this.snack.open(e?.error?.message || 'Blocked', 'OK', { duration: 5000 }),
    });
  }
  runSlot(slot: string): void {
    this.ops.runReportSchedule(slot, this.rosterDate).subscribe({
      next: () => { this.snack.open(`Executed schedule slot: ${slot}`, 'OK', { duration: 3000 }); this.loadDisputes(); },
    });
  }
}
