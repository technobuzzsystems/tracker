import { Component, OnInit, OnDestroy, inject, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { FaceRecognitionService, GeoCoordinates } from '../../../../core/services/face-recognition.service';

export interface BranchEmployeeFaceItem {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_name?: string;
  designation_title?: string;
  branch_name?: string;
  is_face_enrolled: boolean;
  face_template_id?: string;
  face_id_code?: string;
  face_descriptor?: number[] | string;
  face_photo_url?: string;
  enrolled_at?: string;
  today_attendance_id?: number;
  today_check_in?: string;
  today_check_out?: string;
  today_status?: string;
}

export interface KioskScanLog {
  id: string;
  employeeName: string;
  employeeCode: string;
  faceIdCode?: string;
  department: string;
  action: 'IN' | 'OUT' | 'ALREADY_IN' | 'DONE';
  alreadyMarked?: boolean;
  message?: string;
  time: string;
  confidence: number;
  photoDataUrl: string;
}

@Component({
  selector: 'app-face-attendance-kiosk',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    DatePipe,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatCheckboxModule
  ],
  template: `
    <div class="kiosk-page">
      <!-- Top Header -->
      <div class="kiosk-header">
        <div class="header-left">
          <div class="header-icon-box">
            <mat-icon>face_retouching_natural</mat-icon>
          </div>
          <div>
            <h1>Face Recognition & Geolocation Attendance Hub</h1>
            <p class="subtitle">
              Branch Scoped 1-to-N Auto Kiosk Scanner • Admin Face + Bulk Attendance • 200+ Employee Face Enrolment • Office Geofencing
            </p>
          </div>
        </div>
        <div class="header-right">
          <div class="stat-pill enrolled-pill">
            <mat-icon>verified_user</mat-icon>
            <span>{{ enrolledCount() }} / {{ employees().length }} Faces Enrolled</span>
          </div>
          <div class="stat-pill present-pill">
            <mat-icon>how_to_reg</mat-icon>
            <span>{{ presentTodayCount() }} Present Today</span>
          </div>
          <a routerLink="/attendance" class="btn-back-att">
            <mat-icon>arrow_back</mat-icon> Back to Attendance
          </a>
        </div>
      </div>

      <!-- Mode Navigation Tabs -->
      <div class="mode-tabs">
        <button
          type="button"
          class="mode-tab"
          [class.active]="activeTab() === 'kiosk'"
          (click)="switchTab('kiosk')">
          <mat-icon>center_focus_strong</mat-icon>
          <div class="tab-txt">
            <strong>1. Live Camera Auto-Scan Kiosk (1-to-N)</strong>
            <span>Scan employees one-by-one via Mobile Back/Front Cam</span>
          </div>
        </button>

        <button
          type="button"
          class="mode-tab"
          [class.active]="activeTab() === 'group'"
          (click)="switchTab('group')">
          <mat-icon>diversity_3</mat-icon>
          <div class="tab-txt">
            <strong>2. Group Photo Multi-Face Scan</strong>
            <span>Take 1 Group Photo → Scan All Faces & Mark Attendance</span>
          </div>
        </button>

        <button
          type="button"
          class="mode-tab"
          [class.active]="activeTab() === 'bulk'"
          (click)="switchTab('bulk')">
          <mat-icon>groups</mat-icon>
          <div class="tab-txt">
            <strong>3. Admin Face + Bulk Select Attendance</strong>
            <span>Verify Admin Face & GPS → Select Multiple Employees</span>
          </div>
        </button>

        <button
          type="button"
          class="mode-tab"
          [class.active]="activeTab() === 'enrol'"
          (click)="switchTab('enrol')">
          <mat-icon>person_add_alt_1</mat-icon>
          <div class="tab-txt">
            <strong>4. Enrol Employee Faces ({{ enrolledCount() }}/{{ employees().length }})</strong>
            <span>Register or Reset 128D Face ID for Branch Staff</span>
          </div>
        </button>

        <button
          type="button"
          class="mode-tab"
          [class.active]="activeTab() === 'geofence'"
          (click)="switchTab('geofence')">
          <mat-icon>share_location</mat-icon>
          <div class="tab-txt">
            <strong>5. Branch Geofence Setup</strong>
            <span>Set Office GPS Coordinates & Allowed Radius</span>
          </div>
        </button>
      </div>

      <!-- ========================================================================= -->
      <!-- TAB 1: LIVE 1-TO-N AUTO-SCAN KIOSK (FOR 200 EMPLOYEES WITHOUT PHONES)     -->
      <!-- ========================================================================= -->
      @if (activeTab() === 'kiosk') {
        <div class="kiosk-grid">
          <!-- Left: Live Camera Feed -->
          <div class="kiosk-camera-card">
            <div class="card-top-bar">
              <div class="d-flex align-items-center gap-2">
                <span class="live-dot" [class.active]="isKioskRunning()"></span>
                <h3>Live 1-to-N Employee Face Scanner</h3>
              </div>

              <div class="kiosk-controls">
                <select class="punch-mode-select" [ngModel]="kioskPunchMode()" (ngModelChange)="setKioskPunchMode($event)">
                  <option value="AUTO">Smart Auto (In → Out)</option>
                  <option value="IN">Only Punch IN</option>
                  <option value="OUT">Only Punch OUT</option>
                </select>

                <button type="button" class="btn-cam-toggle" (click)="toggleKioskCameraFacing()" matTooltip="Switch between Front Selfie Camera and Back Rear Camera">
                  <mat-icon>flip_camera_ios</mat-icon>
                  {{ kioskFacingMode() === 'environment' ? 'Back Camera' : 'Front Camera' }}
                </button>
              </div>
            </div>

            <div class="kiosk-video-box">
              <video #kioskVideo autoplay playsinline muted class="video-el" [class.mirrored]="kioskFacingMode() === 'user'"></video>
              <canvas #kioskCanvas class="canvas-el" [class.mirrored]="kioskFacingMode() === 'user'"></canvas>

              @if (!isKioskRunning()) {
                <div class="camera-placeholder">
                  <mat-icon>videocam_off</mat-icon>
                  <h4>Live Face Kiosk is Paused</h4>
                  <p>Point your mobile rear camera or laptop webcam at employees to automatically recognize their face & mark attendance with GPS.</p>
                  <button type="button" class="btn-start-kiosk" (click)="startKioskScanner()">
                    <mat-icon>play_circle</mat-icon> Start Live Auto-Scan Camera
                  </button>
                </div>
              } @else {
                <div class="kiosk-hud-overlay">
                  <div class="scan-frame"></div>
                  <div class="hud-status-pill" [class.matching]="isMatchingFrame()">
                    <mat-icon>{{ isMatchingFrame() ? 'autorenew' : 'radar' }}</mat-icon>
                    <span>{{ kioskStatusMessage() }}</span>
                  </div>
                </div>
              }

              <!-- Instant Match Pop-up Banner -->
              @if (lastMatchedBanner()) {
                <div class="match-toast-banner" [class.out-banner]="lastMatchedBanner()!.action === 'OUT' || lastMatchedBanner()!.alreadyMarked">
                  <img [src]="lastMatchedBanner()!.photoDataUrl" alt="Snap" class="match-thumb" />
                  <div class="match-details">
                    <span class="match-tag">
                      @if (lastMatchedBanner()!.action === 'DONE') {
                        ⚠️ DAY COMPLETE (ALREADY IN & OUT TODAY)
                      } @else if (lastMatchedBanner()!.action === 'ALREADY_IN' || lastMatchedBanner()!.alreadyMarked) {
                        ⚠️ ALREADY PUNCHED IN TODAY
                      } @else {
                        ✅ PUNCHED {{ lastMatchedBanner()!.action }} AT {{ lastMatchedBanner()!.time }}
                      }
                    </span>
                    <h4>{{ lastMatchedBanner()!.employeeName }} ({{ lastMatchedBanner()!.employeeCode }})</h4>
                    <small>{{ lastMatchedBanner()!.message || (lastMatchedBanner()!.department + ' • Face ID: ' + (lastMatchedBanner()!.faceIdCode || ('FID-' + lastMatchedBanner()!.employeeCode))) }}</small>
                  </div>
                </div>
              }
            </div>

            <!-- Kiosk Bottom Action Bar -->
            <div class="kiosk-bottom-bar">
              <div class="gps-mini-status" [class.gps-ok]="!!geoCoords()">
                <mat-icon>{{ isRefreshingGps() ? 'sync' : (geoCoords() ? 'my_location' : 'location_searching') }}</mat-icon>
                @if (isRefreshingGps()) {
                  <span>Refreshing live GPS coordinates & address...</span>
                } @else if (geoCoords()) {
                  <div class="d-flex flex-column">
                    <strong>📍 {{ geoCoords()!.address || (geoCoords()!.latitude + ', ' + geoCoords()!.longitude) }}</strong>
                    <small>
                      Lat: {{ geoCoords()!.latitude }}, Lng: {{ geoCoords()!.longitude }} (±{{ geoCoords()!.accuracy }}m)
                      • <a [href]="'https://www.google.com/maps?q=' + geoCoords()!.latitude + ',' + geoCoords()!.longitude" target="_blank" style="color:#4f46e5;font-weight:600;">View Map ↗</a>
                    </small>
                  </div>
                } @else {
                  <span>{{ geoError() || 'Acquiring GPS location...' }}</span>
                }
                <button type="button" class="btn-mini-link" (click)="refreshGps(true)" [disabled]="isRefreshingGps()">
                  {{ isRefreshingGps() ? 'Updating...' : '🔄 Refresh GPS' }}
                </button>
              </div>

              <div class="d-flex gap-2">
                @if (isKioskRunning()) {
                  <button type="button" class="btn-manual-snap" (click)="scanSingleKioskFrameNow()" [disabled]="isMatchingFrame()">
                    <mat-icon>camera</mat-icon> Scan Now
                  </button>
                  <button type="button" class="btn-stop-kiosk" (click)="stopKioskScanner()">
                    <mat-icon>stop_circle</mat-icon> Stop Camera
                  </button>
                } @else {
                  <button type="button" class="btn-start-kiosk-sm" (click)="startKioskScanner()">
                    <mat-icon>play_arrow</mat-icon> Start Camera
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Right: Live Scan Feed Log -->
          <div class="kiosk-log-card">
            <div class="log-header">
              <h3>Recent Auto-Scanned Employees ({{ kioskLogs().length }})</h3>
              <span class="badge-branch">Strict Branch Filter Active</span>
            </div>

            <div class="log-list">
              @for (item of kioskLogs(); track item.id) {
                <div class="log-item">
                  <img [src]="item.photoDataUrl" class="log-avatar" alt="Face" />
                  <div class="log-info">
                    <strong>{{ item.employeeName }}</strong>
                    <span>{{ item.employeeCode }} • {{ item.faceIdCode || ('FID-' + item.employeeCode) }} • {{ item.department }}</span>
                  </div>
                  <div class="log-meta">
                    <span
                      class="action-chip"
                      [class.chip-in]="item.action === 'IN' && !item.alreadyMarked"
                      [class.chip-out]="item.action === 'OUT' || item.alreadyMarked">
                      @if (item.action === 'DONE') {
                        ALREADY IN & OUT
                      } @else if (item.action === 'ALREADY_IN' || item.alreadyMarked) {
                        ALREADY PUNCHED IN
                      } @else {
                        PUNCH {{ item.action }}
                      }
                    </span>
                    <small>{{ item.time }} ({{ item.confidence }}%)</small>
                  </div>
                </div>
              } @empty {
                <div class="empty-log">
                  <mat-icon>History</mat-icon>
                  <p>No employees scanned in this session yet.</p>
                  <small>Start the camera and ask employees to look at the camera one by one. Attendance will mark automatically every 2 seconds!</small>
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- ========================================================================= -->
      <!-- TAB 2: GROUP PHOTO MULTI-FACE SCAN ATTENDANCE                             -->
      <!-- ========================================================================= -->
      @if (activeTab() === 'group') {
        <div class="kiosk-grid">
          <!-- Left: Group Photo Camera / Photo Upload & Annotated Canvas -->
          <div class="kiosk-camera-card">
            <div class="card-top-bar">
              <div class="d-flex align-items-center gap-2">
                <span class="live-dot" [class.active]="isGroupCamRunning()"></span>
                <h3>Group Photo Multi-Face Scanner (1 Photo = Multiple Employees)</h3>
              </div>

              <div class="kiosk-controls">
                <select class="punch-mode-select" [ngModel]="groupPunchMode()" (ngModelChange)="groupPunchMode.set($event)">
                  <option value="AUTO">Smart Auto (In → Out)</option>
                  <option value="IN">Only Punch IN</option>
                  <option value="OUT">Only Punch OUT</option>
                </select>

                <button type="button" class="btn-cam-toggle" (click)="toggleGroupCameraFacing()">
                  <mat-icon>flip_camera_ios</mat-icon>
                  {{ groupFacingMode() === 'environment' ? 'Back Camera' : 'Front Camera' }}
                </button>
              </div>
            </div>

            <div class="kiosk-video-box">
              <video
                #groupVideo
                autoplay
                playsinline
                muted
                class="video-el"
                [style.display]="isGroupCamRunning() ? 'block' : 'none'"
                [class.mirrored]="groupFacingMode() === 'user'">
              </video>

              <canvas
                #groupResultCanvas
                class="canvas-el"
                [style.display]="!isGroupCamRunning() && hasGroupPhotoPreview() ? 'block' : 'none'"
                style="object-fit: contain; background: #0f172a;">
              </canvas>

              <input
                #groupFileInput
                type="file"
                accept="image/*"
                style="display: none;"
                (change)="onGroupPhotoFileSelected($event)" />

              @if (!isGroupCamRunning() && !hasGroupPhotoPreview()) {
                <div class="camera-placeholder">
                  <mat-icon>diversity_3</mat-icon>
                  <h4>Group Photo Multi-Face Attendance</h4>
                  <p>Take one group photo of multiple employees standing together or upload a group photo. AI will detect every face in the photo and mark each person's attendance automatically!</p>
                  <div class="d-flex gap-2 justify-content-center flex-wrap">
                    <button type="button" class="btn-start-kiosk" (click)="startGroupCamera()">
                      <mat-icon>photo_camera</mat-icon> Open Camera for Group Photo
                    </button>
                    <button type="button" class="btn-manual-snap" style="padding: 12px 20px; border-radius: 12px;" (click)="groupFileInput.click()">
                      <mat-icon>upload_file</mat-icon> Upload Group Photo
                    </button>
                  </div>
                </div>
              }

              @if (isProcessingGroupPhoto()) {
                <div class="kiosk-hud-overlay" style="background: rgba(15, 23, 42, 0.72);">
                  <div class="hud-status-pill matching">
                    <mat-icon>autorenew</mat-icon>
                    <span>{{ groupStatusMessage() }}</span>
                  </div>
                </div>
              } @else if (isGroupCamRunning()) {
                <div class="kiosk-hud-overlay">
                  <div class="hud-status-pill">
                    <mat-icon>groups</mat-icon>
                    <span>Fit all employees' faces clearly in frame & click "Capture & Scan Group Photo"</span>
                  </div>
                </div>
              }
            </div>

            <!-- Group Bottom Action Bar -->
            <div class="kiosk-bottom-bar">
              <div class="gps-mini-status" [class.gps-ok]="!!geoCoords()">
                <mat-icon>{{ isRefreshingGps() ? 'sync' : (geoCoords() ? 'my_location' : 'location_searching') }}</mat-icon>
                @if (geoCoords()) {
                  <div class="d-flex flex-column">
                    <strong>📍 {{ geoCoords()!.address || (geoCoords()!.latitude + ', ' + geoCoords()!.longitude) }}</strong>
                    <small>Lat: {{ geoCoords()!.latitude }}, Lng: {{ geoCoords()!.longitude }} (±{{ geoCoords()!.accuracy }}m)</small>
                  </div>
                } @else {
                  <span>{{ geoError() || 'Acquiring GPS location...' }}</span>
                }
                <button type="button" class="btn-mini-link" (click)="refreshGps(true)" [disabled]="isRefreshingGps()">
                  🔄 Refresh GPS
                </button>
              </div>

              <div class="d-flex gap-2 flex-wrap">
                @if (isGroupCamRunning()) {
                  <button
                    type="button"
                    class="btn-start-kiosk-sm"
                    style="padding: 10px 18px; font-size: 0.9rem;"
                    [disabled]="isProcessingGroupPhoto()"
                    (click)="captureAndScanGroupPhoto()">
                    <mat-icon>camera_alt</mat-icon> Capture & Scan All Faces
                  </button>
                  <button type="button" class="btn-stop-kiosk" (click)="stopGroupCamera()">
                    <mat-icon>stop_circle</mat-icon> Close Camera
                  </button>
                } @else {
                  <button type="button" class="btn-start-kiosk-sm" (click)="startGroupCamera()" [disabled]="isProcessingGroupPhoto()">
                    <mat-icon>photo_camera</mat-icon> {{ hasGroupPhotoPreview() ? 'Take Another Group Photo' : 'Start Camera' }}
                  </button>
                  <button type="button" class="btn-manual-snap" (click)="groupFileInput.click()" [disabled]="isProcessingGroupPhoto()">
                    <mat-icon>upload_file</mat-icon> Upload Photo
                  </button>
                }
              </div>
            </div>
          </div>

          <!-- Right: Group Scan Results Breakdown -->
          <div class="kiosk-log-card">
            <div class="log-header">
              <h3>Detected Faces in Group Photo ({{ groupScanResults().length }})</h3>
              @if (groupScanSummary()) {
                <span class="badge-branch">
                  {{ groupScanSummary()!.markedInCount }} IN • {{ groupScanSummary()!.markedOutCount }} OUT
                </span>
              }
            </div>

            @if (groupScanSummary()) {
              <div style="padding: 12px 16px; background: #f0fdf4; border-bottom: 1px solid #bbf7d0; font-size: 0.82rem; font-weight: 600; color: #166534;">
                {{ groupScanSummary()!.message }}
              </div>
            }

            <div class="log-list">
              @for (item of groupScanResults(); track item.faceIndex) {
                <div class="log-item">
                  @if (item.photoDataUrl) {
                    <img [src]="item.photoDataUrl" class="log-avatar" alt="Face" />
                  }
                  <div class="log-info">
                    @if (item.matched) {
                      <strong>{{ item.faceIndex + 1 }}. {{ item.employeeName }}</strong>
                      <span>{{ item.employeeCode }} • {{ item.faceIdCode }} • {{ item.department }}</span>
                      <small style="color: #0369a1; font-weight: 600;">{{ item.message }}</small>
                    } @else {
                      <strong style="color: #b45309;">{{ item.faceIndex + 1 }}. Unrecognized Face</strong>
                      <span>Face not enrolled in this branch yet (Enrol in Tab 4)</span>
                    }
                  </div>
                  <div class="log-meta">
                    <span
                      class="action-chip"
                      [class.chip-in]="item.action === 'IN'"
                      [class.chip-out]="item.action !== 'IN'">
                      @if (item.action === 'IN') {
                        PUNCHED IN
                      } @else if (item.action === 'OUT') {
                        PUNCHED OUT
                      } @else if (item.action === 'ALREADY_IN') {
                        ALREADY IN
                      } @else if (item.action === 'DONE') {
                        COMPLETED
                      } @else if (item.action === 'NOT_IN_YET') {
                        NOT IN YET
                      } @else {
                        UNKNOWN
                      }
                    </span>
                    @if (item.confidence) {
                      <small>{{ item.confidence }}% match</small>
                    }
                  </div>
                </div>
              } @empty {
                <div class="empty-log">
                  <mat-icon>groups</mat-icon>
                  <p>No group photo scanned yet.</p>
                  <small>Click "Open Camera for Group Photo" or "Upload Group Photo". All enrolled employees visible in the photo will have their attendance marked in a single shot!</small>
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- ========================================================================= -->
      <!-- TAB 3: ADMIN FACE SCAN + BULK EMPLOYEE SELECT ATTENDANCE                  -->
      <!-- ========================================================================= -->
      @if (activeTab() === 'bulk') {
        <div class="bulk-container">
          <!-- Step 1: Branch Admin Face + Geolocation Verification Banner -->
          <div class="admin-verify-card" [class.verified]="adminFaceVerified()">
            <div class="admin-verify-left">
              <div class="step-badge">{{ adminFaceVerified() ? '✓' : '1' }}</div>
              <div>
                <h3>Step 1: Branch Admin Face & GPS Authorization</h3>
                <p>
                  @if (adminFaceVerified()) {
                    Admin Face & GPS Location verified! You can now select employees below and mark bulk Punch In / Punch Out.
                  } @else {
                    Scan your own face and lock GPS coordinates to unlock Bulk Branch Attendance for employees under your branch.
                  }
                </p>
              </div>
            </div>

            <div class="admin-verify-right">
              @if (adminFaceVerified()) {
                <span class="verified-pill">
                  <mat-icon>verified</mat-icon> Admin Authorized • GPS Locked
                </span>
                <button type="button" class="btn-reverify" (click)="openAdminVerifyModal()">Re-Scan</button>
              } @else {
                <button type="button" class="btn-verify-admin" (click)="openAdminVerifyModal()">
                  <mat-icon>face</mat-icon> Scan Admin Face & GPS to Unlock
                </button>
              }
            </div>
          </div>

          <!-- Step 2: Filter & Bulk Select Branch Employees -->
          <div class="bulk-table-card" [class.locked-overlay]="!adminFaceVerified()">
            <div class="bulk-toolbar">
              <div class="search-box">
                <mat-icon>search</mat-icon>
                <input
                  type="text"
                  placeholder="Search by Employee Name, Code or Department..."
                  [ngModel]="searchQuery()"
                  (ngModelChange)="searchQuery.set($event)" />
              </div>

              <select class="dept-select" [ngModel]="selectedDepartment()" (ngModelChange)="selectedDepartment.set($event)">
                <option value="">All Departments ({{ employees().length }})</option>
                @for (dept of departments(); track dept) {
                  <option [value]="dept">{{ dept }}</option>
                }
              </select>

              <select class="dept-select" [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event)">
                <option value="ALL">All Status</option>
                <option value="NOT_PUNCHED">Not Punched In Yet</option>
                <option value="PUNCHED_IN">Currently Clocked In</option>
                <option value="COMPLETED">Completed Today</option>
              </select>

              <div class="bulk-action-btns">
                <span class="sel-count">{{ selectedEmployeeIds().size }} selected</span>
                <button
                  type="button"
                  class="btn-bulk-in"
                  [disabled]="!adminFaceVerified() || selectedEmployeeIds().size === 0 || isSubmittingBulk()"
                  (click)="executeAdminBulkPunch('IN')">
                  <mat-icon>login</mat-icon>
                  Bulk Punch IN ({{ selectedEmployeeIds().size }})
                </button>
                <button
                  type="button"
                  class="btn-bulk-out"
                  [disabled]="!adminFaceVerified() || selectedEmployeeIds().size === 0 || isSubmittingBulk()"
                  (click)="executeAdminBulkPunch('OUT')">
                  <mat-icon>logout</mat-icon>
                  Bulk Punch OUT ({{ selectedEmployeeIds().size }})
                </button>
              </div>
            </div>

            <div class="emp-table-wrap">
              <table class="emp-table">
                <thead>
                  <tr>
                    <th style="width: 44px;">
                      <input
                        type="checkbox"
                        class="custom-chk"
                        [checked]="isAllFilteredSelected()"
                        (change)="toggleSelectAllFiltered($event)" />
                    </th>
                    <th>Employee</th>
                    <th>Department / Role</th>
                    <th>Today's Status</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                  </tr>
                </thead>
                <tbody>
                  @for (emp of filteredEmployees(); track emp.id) {
                    <tr [class.row-selected]="selectedEmployeeIds().has(emp.id)" (click)="toggleEmployeeSelection(emp.id)">
                      <td (click)="$event.stopPropagation()">
                        <input
                          type="checkbox"
                          class="custom-chk"
                          [checked]="selectedEmployeeIds().has(emp.id)"
                          (change)="toggleEmployeeSelection(emp.id)" />
                      </td>
                      <td>
                        <div class="emp-cell">
                          <div class="emp-avatar">{{ emp.first_name.charAt(0) }}{{ emp.last_name.charAt(0) }}</div>
                          <div>
                            <strong>{{ emp.first_name }} {{ emp.last_name }}</strong>
                            <span>{{ emp.employee_code }}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div class="dept-cell">
                          <strong>{{ emp.department_name || 'General' }}</strong>
                          <span>{{ emp.designation_title || 'Staff' }}</span>
                        </div>
                      </td>
                      <td>
                        @if (emp.today_check_out) {
                          <span class="st-badge st-done">Completed</span>
                        } @else if (emp.today_check_in) {
                          <span class="st-badge st-in">Clocked In</span>
                        } @else {
                          <span class="st-badge st-idle">Not Punched</span>
                        }
                      </td>
                      <td class="mono-time">{{ emp.today_check_in || '--:--' }}</td>
                      <td class="mono-time">{{ emp.today_check_out || '--:--' }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="6" class="empty-row">No employees match your filter criteria.</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      }

      <!-- ========================================================================= -->
      <!-- TAB 3: ENROL / REGISTER EMPLOYEE FACES (200 EMPLOYEES)                    -->
      <!-- ========================================================================= -->
      @if (activeTab() === 'enrol') {
        <div class="enrol-card">
          <div class="bulk-toolbar">
            <div class="search-box">
              <mat-icon>search</mat-icon>
              <input
                type="text"
                placeholder="Search employee to register face..."
                [ngModel]="searchQuery()"
                (ngModelChange)="searchQuery.set($event)" />
            </div>

            <select class="dept-select" [ngModel]="enrolFilter()" (ngModelChange)="enrolFilter.set($event)">
              <option value="ALL">All Employees ({{ employees().length }})</option>
              <option value="ENROLLED">Face Enrolled ({{ enrolledCount() }})</option>
              <option value="NOT_ENROLLED">Not Enrolled ({{ employees().length - enrolledCount() }})</option>
            </select>
          </div>

          <div class="emp-table-wrap">
            <table class="emp-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Unique Face ID & Status</th>
                  <th>Registered Snapshot</th>
                  <th style="text-align: right;">Action</th>
                </tr>
              </thead>
              <tbody>
                @for (emp of filteredEnrolEmployees(); track emp.id) {
                  <tr>
                    <td>
                      <div class="emp-cell">
                        <div class="emp-avatar">{{ emp.first_name.charAt(0) }}{{ emp.last_name.charAt(0) }}</div>
                        <div>
                          <strong>{{ emp.first_name }} {{ emp.last_name }}</strong>
                          <span>{{ emp.employee_code }}</span>
                        </div>
                      </div>
                    </td>
                    <td>{{ emp.department_name || 'General' }}</td>
                    <td>
                      @if (emp.is_face_enrolled) {
                        <span class="st-badge st-done">
                          <mat-icon style="font-size:14px;width:14px;height:14px;">verified</mat-icon>
                          Enrolled • ID: {{ emp.face_id_code || ('FID-' + emp.employee_code) }}
                        </span>
                      } @else {
                        <span class="st-badge st-warn">Not Registered</span>
                      }
                    </td>
                    <td>
                      @if (emp.face_photo_url) {
                        <img [src]="emp.face_photo_url" class="enrol-thumb" alt="Face" />
                      } @else {
                        <span class="text-muted" style="font-size: 0.8rem;">No photo</span>
                      }
                    </td>
                    <td style="text-align: right;">
                      <button type="button" class="btn-enrol-emp" (click)="openEnrolEmployeeModal(emp)">
                        <mat-icon>photo_camera</mat-icon>
                        {{ emp.is_face_enrolled ? 'Re-Scan Face' : 'Scan & Enrol Face' }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- ========================================================================= -->
      <!-- TAB 4: BRANCH OFFICE GEOFENCE CONFIGURATION                               -->
      <!-- ========================================================================= -->
      @if (activeTab() === 'geofence') {
        <div class="geofence-grid">
          <div class="geofence-form-card">
            <h3>Configure Office Geofence Boundary</h3>
            <p class="text-muted">Employees punching in from outside this radius will be blocked or flagged.</p>

            <div class="form-group">
              <label>Office / Site Name</label>
              <input type="text" class="form-input" [(ngModel)]="geofenceForm.name" placeholder="e.g. Main Branch Head Office" />
            </div>

            <div class="form-row-2">
              <div class="form-group">
                <label>Latitude</label>
                <input type="number" step="0.0000001" class="form-input" [(ngModel)]="geofenceForm.latitude" placeholder="18.5204" />
              </div>
              <div class="form-group">
                <label>Longitude</label>
                <input type="number" step="0.0000001" class="form-input" [(ngModel)]="geofenceForm.longitude" placeholder="73.8567" />
              </div>
            </div>

            <div class="form-group">
              <label>Allowed Punch Radius (Meters)</label>
              <input type="number" class="form-input" [(ngModel)]="geofenceForm.radius_m" placeholder="200" />
              <small class="text-muted">Recommended: 150m to 500m to account for mobile GPS drift.</small>
            </div>

            <div class="d-flex gap-2 mt-3">
              <button type="button" class="btn-use-gps" (click)="fillGeofenceWithCurrentGps()">
                <mat-icon>my_location</mat-icon> Use My Current GPS Location
              </button>
              <button type="button" class="btn-save-geo" (click)="saveGeofenceConfig()">
                <mat-icon>save</mat-icon> Save Geofence
              </button>
            </div>
          </div>

          <div class="geofence-list-card">
            <h3>Active Branch Geofences ({{ geofences().length }})</h3>
            @for (gf of geofences(); track gf.id) {
              <div class="gf-item">
                <div class="gf-icon"><mat-icon>location_on</mat-icon></div>
                <div class="gf-info">
                  <strong>{{ gf.name }} {{ gf.branch_name ? '(' + gf.branch_name + ')' : '' }}</strong>
                  <span>Coordinates: {{ gf.latitude }}, {{ gf.longitude }} • Radius: <b>{{ gf.radius_m }}m</b></span>
                </div>
                <button type="button" class="btn-edit-gf" (click)="editGeofence(gf)">Edit</button>
              </div>
            } @empty {
              <div class="empty-log">
                <mat-icon>map</mat-icon>
                <p>No active geofences configured yet.</p>
                <small>Click "Use My Current GPS Location" and Save to lock attendance to your office premises.</small>
              </div>
            }
          </div>
        </div>
      }

      <!-- ========================================================================= -->
      <!-- MODAL FOR ADMIN FACE VERIFICATION OR EMPLOYEE FACE ENROLMENT              -->
      <!-- ========================================================================= -->
      @if (showSingleModal()) {
        <div class="modal-backdrop" (click)="closeSingleModal()">
          <div class="modal-box" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <div>
                <h3>
                  @if (singleModalMode() === 'ADMIN_VERIFY') {
                    Branch Admin Face & GPS Verification
                  } @else {
                    Enrol Face ID: {{ targetEnrolEmployee()?.first_name }} {{ targetEnrolEmployee()?.last_name }} ({{ targetEnrolEmployee()?.employee_code }})
                  }
                </h3>
                <small class="text-muted">Use Front or Back camera to capture a clear frontal face</small>
              </div>
              <button type="button" class="close-x" (click)="closeSingleModal()"><mat-icon>close</mat-icon></button>
            </div>

            <div class="modal-cam-box">
              <video #modalVideo autoplay playsinline muted class="video-el" [class.mirrored]="modalFacingMode() === 'user'"></video>
              <canvas #modalCanvas class="canvas-el" [class.mirrored]="modalFacingMode() === 'user'"></canvas>

              <button type="button" class="cam-flip-btn" (click)="toggleModalCameraFacing()">
                <mat-icon>flip_camera_ios</mat-icon>
                {{ modalFacingMode() === 'user' ? 'Front Cam' : 'Back Cam' }}
              </button>

              <div class="modal-status-pill">{{ modalStatusText() }}</div>
            </div>

            <div class="modal-foot">
              <button type="button" class="btn-cancel" (click)="closeSingleModal()">Cancel</button>
              <button type="button" class="btn-capture-confirm" (click)="confirmSingleModalCapture()" [disabled]="isProcessingModal()">
                <mat-icon>camera_enhance</mat-icon>
                {{ isProcessingModal() ? 'Processing Face (128D)...' : (singleModalMode() === 'ADMIN_VERIFY' ? 'Verify Admin Face & Unlock' : 'Save Employee Face ID') }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .kiosk-page { padding: 24px 32px; background: #f8fafc; min-height: 100vh; font-family: 'Inter', sans-serif; }
    .kiosk-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; background: #fff; padding: 20px 26px; border-radius: 18px; box-shadow: 0 4px 20px rgba(0,0,0,0.03); border: 1px solid #e2e8f0; margin-bottom: 20px; }
    .header-left { display: flex; align-items: center; gap: 16px; }
    .header-icon-box { width: 52px; height: 52px; border-radius: 14px; background: linear-gradient(135deg, #4f46e5, #7c3aed); color: #fff; display: flex; align-items: center; justify-content: center; }
    .header-icon-box mat-icon { font-size: 28px; width: 28px; height: 28px; }
    .kiosk-header h1 { margin: 0; font-size: 1.35rem; font-weight: 700; color: #0f172a; }
    .subtitle { margin: 4px 0 0; font-size: 0.84rem; color: #64748b; }
    .header-right { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .stat-pill { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 20px; font-size: 0.82rem; font-weight: 600; }
    .stat-pill mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .enrolled-pill { background: #ede9fe; color: #5b21b6; }
    .present-pill { background: #dcfce7; color: #166534; }
    .btn-back-att { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 10px; background: #f1f5f9; color: #334155; text-decoration: none; font-weight: 600; font-size: 0.85rem; }

    /* Mode Tabs */
    .mode-tabs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin-bottom: 22px; }
    .mode-tab { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; display: flex; align-items: center; gap: 12px; cursor: pointer; text-align: left; transition: all 0.2s; }
    .mode-tab mat-icon { font-size: 26px; width: 26px; height: 26px; color: #64748b; flex-shrink: 0; }
    .mode-tab .tab-txt { display: flex; flex-direction: column; gap: 2px; }
    .mode-tab strong { font-size: 0.88rem; color: #1e293b; }
    .mode-tab span { font-size: 0.75rem; color: #64748b; }
    .mode-tab.active { border-color: #4f46e5; background: #eef2ff; box-shadow: 0 4px 14px rgba(79,70,229,0.12); }
    .mode-tab.active mat-icon { color: #4f46e5; }
    .mode-tab.active strong { color: #312e81; }

    /* Tab 1: Kiosk Grid */
    .kiosk-grid { display: grid; grid-template-columns: 1.35fr 1fr; gap: 22px; }
    .kiosk-camera-card, .kiosk-log-card { background: #fff; border-radius: 18px; border: 1px solid #e2e8f0; overflow: hidden; display: flex; flex-direction: column; }
    .card-top-bar { padding: 16px 20px; border-bottom: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
    .card-top-bar h3 { margin: 0; font-size: 1rem; font-weight: 700; color: #0f172a; }
    .live-dot { width: 10px; height: 10px; border-radius: 50%; background: #94a3b8; display: inline-block; }
    .live-dot.active { background: #10b981; box-shadow: 0 0 0 4px rgba(16,185,129,0.2); }
    .kiosk-controls { display: flex; align-items: center; gap: 10px; }
    .punch-mode-select { padding: 6px 12px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 0.82rem; font-weight: 600; color: #1e293b; }
    .btn-cam-toggle { border: 1px solid #cbd5e1; background: #f8fafc; padding: 6px 12px; border-radius: 8px; font-size: 0.82rem; font-weight: 600; display: flex; align-items: center; gap: 5px; cursor: pointer; }

    .kiosk-video-box { position: relative; height: 420px; background: #0f172a; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .video-el, .canvas-el { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .mirrored { transform: scaleX(-1); }
    .camera-placeholder { position: relative; z-index: 3; color: #fff; text-align: center; max-width: 400px; padding: 24px; }
    .camera-placeholder mat-icon { font-size: 54px; width: 54px; height: 54px; color: #94a3b8; margin-bottom: 10px; }
    .camera-placeholder h4 { margin: 0 0 8px; font-size: 1.15rem; }
    .camera-placeholder p { font-size: 0.85rem; color: #cbd5e1; margin-bottom: 18px; }
    .btn-start-kiosk { border: none; background: #10b981; color: #fff; padding: 12px 24px; border-radius: 12px; font-weight: 700; display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-size: 0.95rem; }

    .kiosk-hud-overlay { position: absolute; inset: 0; z-index: 3; pointer-events: none; display: flex; align-items: center; justify-content: center; }
    .scan-frame { width: 230px; height: 270px; border: 2px dashed rgba(16, 185, 129, 0.85); border-radius: 24px; box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.25); }
    .hud-status-pill { position: absolute; top: 14px; left: 50%; transform: translateX(-50%); background: rgba(15, 23, 42, 0.82); color: #fff; padding: 7px 16px; border-radius: 20px; font-size: 0.82rem; font-weight: 600; display: flex; align-items: center; gap: 6px; }
    .hud-status-pill.matching { background: rgba(79, 70, 229, 0.9); }

    .match-toast-banner { position: absolute; bottom: 16px; left: 16px; right: 16px; z-index: 5; background: rgba(6, 95, 70, 0.96); color: #fff; padding: 14px 18px; border-radius: 16px; display: flex; align-items: center; gap: 14px; box-shadow: 0 10px 25px rgba(0,0,0,0.4); border: 2px solid #34d399; }
    .match-toast-banner.out-banner { background: rgba(153, 27, 27, 0.96); border-color: #f87171; }
    .match-thumb { width: 58px; height: 58px; border-radius: 12px; object-fit: cover; border: 2px solid #fff; }
    .match-details h4 { margin: 2px 0; font-size: 1.05rem; font-weight: 700; }
    .match-tag { font-size: 0.72rem; font-weight: 800; letter-spacing: 0.5px; background: rgba(255,255,255,0.2); padding: 2px 8px; border-radius: 6px; }

    .kiosk-bottom-bar { padding: 14px 20px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
    .gps-mini-status { display: flex; align-items: center; gap: 6px; font-size: 0.8rem; color: #64748b; }
    .gps-mini-status.gps-ok { color: #15803d; font-weight: 600; }
    .btn-mini-link { border: none; background: transparent; color: #4f46e5; font-weight: 600; cursor: pointer; text-decoration: underline; font-size: 0.78rem; }
    .btn-manual-snap { border: none; background: #4f46e5; color: #fff; padding: 8px 16px; border-radius: 8px; font-weight: 600; display: flex; align-items: center; gap: 5px; cursor: pointer; }
    .btn-stop-kiosk { border: 1px solid #ef4444; background: #fef2f2; color: #dc2626; padding: 8px 14px; border-radius: 8px; font-weight: 600; display: flex; align-items: center; gap: 5px; cursor: pointer; }
    .btn-start-kiosk-sm { border: none; background: #10b981; color: #fff; padding: 8px 16px; border-radius: 8px; font-weight: 600; display: flex; align-items: center; gap: 5px; cursor: pointer; }

    /* Right Log */
    .log-header { padding: 16px 20px; border-bottom: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: center; }
    .log-header h3 { margin: 0; font-size: 0.98rem; font-weight: 700; }
    .badge-branch { background: #e0f2fe; color: #0369a1; font-size: 0.72rem; font-weight: 700; padding: 4px 10px; border-radius: 12px; }
    .log-list { padding: 14px; overflow-y: auto; max-height: 440px; display: flex; flex-direction: column; gap: 10px; }
    .log-item { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0; }
    .log-avatar { width: 44px; height: 44px; border-radius: 10px; object-fit: cover; }
    .log-info { flex: 1; display: flex; flex-direction: column; }
    .log-info strong { font-size: 0.88rem; color: #0f172a; }
    .log-info span { font-size: 0.76rem; color: #64748b; }
    .log-meta { text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
    .action-chip { font-size: 0.7rem; font-weight: 700; padding: 2px 8px; border-radius: 10px; }
    .chip-in { background: #dcfce7; color: #15803d; }
    .chip-out { background: #fee2e2; color: #b91c1c; }
    .empty-log { text-align: center; padding: 48px 20px; color: #64748b; }
    .empty-log mat-icon { font-size: 42px; width: 42px; height: 42px; color: #cbd5e1; margin-bottom: 8px; }

    /* Tab 2: Admin Face + Bulk */
    .admin-verify-card { background: #fffbeb; border: 1px solid #fde68a; border-radius: 16px; padding: 18px 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; margin-bottom: 18px; }
    .admin-verify-card.verified { background: #f0fdf4; border-color: #bbf7d0; }
    .admin-verify-left { display: flex; align-items: center; gap: 14px; }
    .step-badge { width: 36px; height: 36px; border-radius: 50%; background: #f59e0b; color: #fff; font-weight: 700; display: flex; align-items: center; justify-content: center; }
    .admin-verify-card.verified .step-badge { background: #10b981; }
    .admin-verify-left h3 { margin: 0; font-size: 1rem; font-weight: 700; color: #0f172a; }
    .admin-verify-left p { margin: 3px 0 0; font-size: 0.83rem; color: #475569; }
    .btn-verify-admin { border: none; background: #4f46e5; color: #fff; padding: 10px 20px; border-radius: 10px; font-weight: 600; display: flex; align-items: center; gap: 8px; cursor: pointer; }
    .verified-pill { display: inline-flex; align-items: center; gap: 6px; color: #15803d; font-weight: 700; font-size: 0.88rem; margin-right: 10px; }
    .btn-reverify { border: 1px solid #cbd5e1; background: #fff; padding: 6px 12px; border-radius: 8px; font-size: 0.78rem; cursor: pointer; }

    .bulk-table-card, .enrol-card { background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; }
    .locked-overlay { opacity: 0.65; }
    .bulk-toolbar { padding: 16px 20px; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .search-box { flex: 1; min-width: 240px; display: flex; align-items: center; gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 8px 12px; }
    .search-box input { border: none; background: transparent; outline: none; width: 100%; font-size: 0.88rem; }
    .dept-select { padding: 9px 12px; border-radius: 10px; border: 1px solid #cbd5e1; font-size: 0.85rem; background: #fff; }
    .bulk-action-btns { display: flex; align-items: center; gap: 10px; margin-left: auto; }
    .sel-count { font-size: 0.84rem; font-weight: 600; color: #4f46e5; }
    .btn-bulk-in { border: none; background: #10b981; color: #fff; padding: 9px 16px; border-radius: 10px; font-weight: 600; display: flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-bulk-out { border: none; background: #ef4444; color: #fff; padding: 9px 16px; border-radius: 10px; font-weight: 600; display: flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-bulk-in:disabled, .btn-bulk-out:disabled { background: #cbd5e1; cursor: not-allowed; }

    .emp-table-wrap { overflow-x: auto; max-height: 520px; }
    .emp-table { width: 100%; border-collapse: collapse; }
    .emp-table th { background: #f8fafc; padding: 12px 16px; text-align: left; font-size: 0.78rem; text-transform: uppercase; color: #64748b; border-bottom: 1px solid #e2e8f0; position: sticky; top: 0; z-index: 2; }
    .emp-table td { padding: 12px 16px; border-bottom: 1px solid #f1f5f9; font-size: 0.88rem; }
    .emp-table tr:hover { background: #f8fafc; cursor: pointer; }
    .emp-table tr.row-selected { background: #eef2ff; }
    .emp-cell { display: flex; align-items: center; gap: 10px; }
    .emp-avatar { width: 36px; height: 36px; border-radius: 50%; background: #e0e7ff; color: #4338ca; font-weight: 700; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; }
    .emp-cell strong, .dept-cell strong { display: block; color: #0f172a; }
    .emp-cell span, .dept-cell span { font-size: 0.76rem; color: #64748b; }
    .st-badge { display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 12px; font-size: 0.75rem; font-weight: 600; }
    .st-done { background: #dcfce7; color: #15803d; }
    .st-in { background: #dbeafe; color: #1d4ed8; }
    .st-idle { background: #f1f5f9; color: #64748b; }
    .st-warn { background: #fef3c7; color: #b45309; }
    .enrol-thumb { width: 42px; height: 42px; border-radius: 8px; object-fit: cover; border: 1px solid #cbd5e1; }
    .btn-enrol-emp { border: 1px solid #c7d2fe; background: #eef2ff; color: #4338ca; padding: 7px 14px; border-radius: 8px; font-weight: 600; font-size: 0.8rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

    /* Tab 4: Geofence */
    .geofence-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; }
    .geofence-form-card, .geofence-list-card { background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 22px; }
    .form-group { margin-bottom: 14px; display: flex; flex-direction: column; gap: 6px; }
    .form-group label { font-size: 0.84rem; font-weight: 600; color: #334155; }
    .form-input { padding: 10px 12px; border-radius: 10px; border: 1px solid #cbd5e1; font-size: 0.9rem; }
    .form-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .btn-use-gps { border: 1px solid #4f46e5; background: #eef2ff; color: #4f46e5; padding: 10px 16px; border-radius: 10px; font-weight: 600; display: flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-save-geo { border: none; background: #4f46e5; color: #fff; padding: 10px 20px; border-radius: 10px; font-weight: 600; display: flex; align-items: center; gap: 6px; cursor: pointer; }
    .gf-item { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 12px; background: #f8fafc; border: 1px solid #e2e8f0; margin-top: 10px; }
    .gf-icon { width: 40px; height: 40px; border-radius: 10px; background: #dbeafe; color: #1d4ed8; display: flex; align-items: center; justify-content: center; }
    .gf-info { flex: 1; display: flex; flex-direction: column; font-size: 0.82rem; }
    .btn-edit-gf { border: 1px solid #cbd5e1; background: #fff; padding: 5px 12px; border-radius: 8px; cursor: pointer; font-weight: 600; }

    /* Modal */
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.72); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-box { background: #fff; width: 100%; max-width: 500px; border-radius: 20px; overflow: hidden; box-shadow: 0 25px 50px rgba(0,0,0,0.35); }
    .modal-head { padding: 16px 20px; border-bottom: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: center; }
    .modal-head h3 { margin: 0; font-size: 1rem; font-weight: 700; }
    .close-x { border: none; background: #f1f5f9; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .modal-cam-box { position: relative; height: 320px; background: #0f172a; }
    .cam-flip-btn { position: absolute; top: 12px; right: 12px; z-index: 4; background: rgba(15,23,42,0.75); color: #fff; border: 1px solid rgba(255,255,255,0.2); padding: 6px 12px; border-radius: 20px; font-size: 0.78rem; display: flex; align-items: center; gap: 4px; cursor: pointer; }
    .modal-status-pill { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); z-index: 4; background: rgba(16,185,129,0.9); color: #fff; padding: 5px 14px; border-radius: 20px; font-size: 0.78rem; font-weight: 600; white-space: nowrap; }
    .modal-foot { padding: 14px 20px; display: flex; justify-content: flex-end; gap: 10px; }
    .btn-cancel { border: 1px solid #cbd5e1; background: #fff; padding: 9px 16px; border-radius: 10px; font-weight: 600; cursor: pointer; }
    .btn-capture-confirm { border: none; background: #4f46e5; color: #fff; padding: 9px 18px; border-radius: 10px; font-weight: 600; display: flex; align-items: center; gap: 6px; cursor: pointer; }

    @media (max-width: 1024px) {
      .kiosk-page { padding: 18px 20px; }
      .mode-tabs { grid-template-columns: repeat(2, 1fr); gap: 10px; }
      .kiosk-grid, .geofence-grid { grid-template-columns: 1fr; }
      .kiosk-video-box { height: 360px; }
      .bulk-action-btns { width: 100%; justify-content: space-between; margin-left: 0; margin-top: 6px; }
    }
    @media (max-width: 768px) {
      .kiosk-page { padding: 12px; }
      .kiosk-header { padding: 16px; flex-direction: column; align-items: flex-start; }
      .header-left { align-items: flex-start; }
      .header-icon-box { width: 42px; height: 42px; flex-shrink: 0; }
      .kiosk-header h1 { font-size: 1.12rem; }
      .header-right { width: 100%; justify-content: flex-start; gap: 8px; }
      .mode-tabs { grid-template-columns: 1fr; gap: 8px; }
      .mode-tab { padding: 12px 14px; }
      .card-top-bar { padding: 12px 14px; flex-direction: column; align-items: flex-start; }
      .kiosk-controls { width: 100%; justify-content: space-between; }
      .punch-mode-select, .btn-cam-toggle { flex: 1; justify-content: center; }
      .kiosk-video-box { height: 310px; }
      .scan-frame { width: 185px; height: 225px; }
      .hud-status-pill, .modal-status-pill { max-width: 92%; white-space: normal; text-align: center; font-size: 0.74rem; padding: 5px 12px; }
      .kiosk-bottom-bar { padding: 12px 14px; flex-direction: column; align-items: stretch; gap: 12px; }
      .gps-mini-status { flex-wrap: wrap; }
      .admin-verify-card { padding: 14px 16px; flex-direction: column; align-items: stretch; }
      .btn-verify-admin { width: 100%; justify-content: center; }
      .bulk-toolbar { padding: 12px 14px; flex-direction: column; align-items: stretch; }
      .search-box { min-width: 100%; width: 100%; }
      .dept-select { width: 100%; }
      .bulk-action-btns { flex-wrap: wrap; gap: 8px; }
      .btn-bulk-in, .btn-bulk-out { flex: 1; justify-content: center; font-size: 0.82rem; padding: 10px 12px; }
      .form-row-2 { grid-template-columns: 1fr; }
      .modal-backdrop { padding: 8px; }
      .modal-box { max-height: 94vh; display: flex; flex-direction: column; }
      .modal-cam-box { height: 260px; }
      .modal-foot { flex-direction: column-reverse; gap: 8px; }
      .btn-cancel, .btn-capture-confirm { width: 100%; justify-content: center; padding: 11px 16px; }
    }
  `]
})
export class FaceAttendanceKioskComponent implements OnInit, OnDestroy {
  private faceService = inject(FaceRecognitionService);
  private snackBar = inject(MatSnackBar);

  @ViewChild('kioskVideo') kioskVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('kioskCanvas') kioskCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('groupVideo') groupVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('groupResultCanvas') groupResultCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('modalVideo') modalVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('modalCanvas') modalCanvasRef?: ElementRef<HTMLCanvasElement>;

  activeTab = signal<'kiosk' | 'group' | 'bulk' | 'enrol' | 'geofence'>('kiosk');

  // Group Photo Multi-Face Scan State
  isGroupCamRunning = signal<boolean>(false);
  isProcessingGroupPhoto = signal<boolean>(false);
  hasGroupPhotoPreview = signal<boolean>(false);
  groupFacingMode = signal<'user' | 'environment'>('environment');
  groupPunchMode = signal<'AUTO' | 'IN' | 'OUT'>('AUTO');
  groupStatusMessage = signal<string>('Detecting faces in group photo...');
  groupScanResults = signal<any[]>([]);
  groupScanSummary = signal<any | null>(null);
  private groupStream: MediaStream | null = null;

  employees = signal<BranchEmployeeFaceItem[]>([]);
  geofences = signal<any[]>([]);
  geoCoords = signal<GeoCoordinates | null>(null);
  geoError = signal<string | null>(null);
  isRefreshingGps = signal<boolean>(false);

  // Kiosk Tab State
  isKioskRunning = signal<boolean>(false);
  isMatchingFrame = signal<boolean>(false);
  kioskFacingMode = signal<'user' | 'environment'>('environment'); // Default rear camera for mobile scanning!
  kioskPunchMode = signal<'AUTO' | 'IN' | 'OUT'>(
    (localStorage.getItem('kiosk_punch_mode') as 'AUTO' | 'IN' | 'OUT') || 'AUTO'
  );
  kioskStatusMessage = signal<string>('Ready to scan employees...');

  setKioskPunchMode(mode: 'AUTO' | 'IN' | 'OUT') {
    this.kioskPunchMode.set(mode);
    localStorage.setItem('kiosk_punch_mode', mode);
    const label = mode === 'IN' ? 'Only Punch IN' : mode === 'OUT' ? 'Only Punch OUT' : 'Smart Auto (In → Out)';
    this.snackBar.open(`Scanner Mode saved: ${label} ✅`, 'Close', { duration: 2500 });
  }
  lastMatchedBanner = signal<KioskScanLog | null>(null);
  kioskLogs = signal<KioskScanLog[]>([]);
  private kioskStream: MediaStream | null = null;
  private kioskInterval: any = null;
  private recentEmployeeCooldown = new Map<number, number>();

  // Bulk Tab State
  adminFaceVerified = signal<boolean>(false);
  adminFaceDescriptor = signal<number[]>([]);
  adminPhotoDataUrl = signal<string>('');
  searchQuery = signal<string>('');
  selectedDepartment = signal<string>('');
  statusFilter = signal<'ALL' | 'NOT_PUNCHED' | 'PUNCHED_IN' | 'COMPLETED'>('ALL');
  selectedEmployeeIds = signal<Set<number>>(new Set());
  isSubmittingBulk = signal<boolean>(false);

  // Enrol Tab State
  enrolFilter = signal<'ALL' | 'ENROLLED' | 'NOT_ENROLLED'>('ALL');

  // Single Modal State (Admin Verify or Employee Enrol)
  showSingleModal = signal<boolean>(false);
  singleModalMode = signal<'ADMIN_VERIFY' | 'EMP_ENROL'>('ADMIN_VERIFY');
  targetEnrolEmployee = signal<BranchEmployeeFaceItem | null>(null);
  modalFacingMode = signal<'user' | 'environment'>('user');
  modalStatusText = signal<string>('Camera Ready');
  isProcessingModal = signal<boolean>(false);
  private modalStream: MediaStream | null = null;

  // Geofence Form
  geofenceForm = {
    id: undefined as number | undefined,
    name: 'Main Branch Office',
    latitude: 18.5204,
    longitude: 73.8567,
    radius_m: 250
  };

  // Computed properties
  enrolledCount = computed(() => this.employees().filter((e) => e.is_face_enrolled).length);
  presentTodayCount = computed(() => this.employees().filter((e) => !!e.today_check_in).length);

  departments = computed(() => {
    const set = new Set<string>();
    this.employees().forEach((e) => {
      if (e.department_name) set.add(e.department_name);
    });
    return Array.from(set).sort();
  });

  filteredEmployees = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const dept = this.selectedDepartment();
    const st = this.statusFilter();

    return this.employees().filter((e) => {
      const fullName = `${e.first_name} ${e.last_name} ${e.employee_code}`.toLowerCase();
      if (q && !fullName.includes(q) && !(e.department_name || '').toLowerCase().includes(q)) {
        return false;
      }
      if (dept && e.department_name !== dept) return false;
      if (st === 'NOT_PUNCHED' && e.today_check_in) return false;
      if (st === 'PUNCHED_IN' && (!e.today_check_in || e.today_check_out)) return false;
      if (st === 'COMPLETED' && !e.today_check_out) return false;
      return true;
    });
  });

  filteredEnrolEmployees = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const ef = this.enrolFilter();
    return this.employees().filter((e) => {
      const fullName = `${e.first_name} ${e.last_name} ${e.employee_code}`.toLowerCase();
      if (q && !fullName.includes(q)) return false;
      if (ef === 'ENROLLED' && !e.is_face_enrolled) return false;
      if (ef === 'NOT_ENROLLED' && e.is_face_enrolled) return false;
      return true;
    });
  });

  ngOnInit() {
    this.loadBranchEmployees();
    this.loadGeofences();
    this.refreshGps();
  }

  ngOnDestroy() {
    this.stopKioskScanner();
    this.stopGroupCamera();
    this.closeSingleModal();
  }

  private getLocalDateTimePayload() {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return { date, time };
  }

  switchTab(tab: 'kiosk' | 'group' | 'bulk' | 'enrol' | 'geofence') {
    if (tab !== 'kiosk') {
      this.stopKioskScanner();
    }
    if (tab !== 'group') {
      this.stopGroupCamera();
    }
    this.activeTab.set(tab);
  }

  loadBranchEmployees() {
    const { date } = this.getLocalDateTimePayload();
    this.faceService.getBranchEmployeesForFaceAttendance(date).subscribe({
      next: (res) => {
        if (res?.success && res.data?.employees) {
          this.employees.set(res.data.employees);
        }
      },
      error: () => {}
    });
  }

  loadGeofences() {
    this.faceService.getGeofences().subscribe({
      next: (res) => {
        if (res?.success && res.data?.geofences) {
          this.geofences.set(res.data.geofences);
        }
      },
      error: () => {}
    });
  }

  async refreshGps(force = false) {
    this.geoError.set(null);
    this.isRefreshingGps.set(true);
    try {
      const pos = await this.faceService.getCurrentPosition(force);
      this.geoCoords.set(pos);
      this.isRefreshingGps.set(false);
      if (force) {
        this.snackBar.open(`GPS Refreshed: ${pos.address || (pos.latitude + ', ' + pos.longitude)} 📍`, 'Close', { duration: 3000 });
      }
    } catch (err: any) {
      this.isRefreshingGps.set(false);
      this.geoError.set(err.message || 'GPS unavailable');
    }
  }

  // ─── TAB 1: LIVE 1-TO-N KIOSK SCANNER ──────────────────────────────────────

  async startKioskScanner() {
    this.stopKioskScanner();
    this.isKioskRunning.set(true);
    this.kioskStatusMessage.set('Starting camera & AI face detector...');

    setTimeout(async () => {
      const videoEl = this.kioskVideoRef?.nativeElement;
      if (!videoEl) return;

      try {
        await this.faceService.ensureModelsLoaded();
        this.kioskStream = await this.faceService.startCamera(videoEl, this.kioskFacingMode());
        this.kioskStatusMessage.set('Scanning for employee faces... Point camera at employee');

        this.kioskInterval = setInterval(() => {
          this.scanSingleKioskFrameNow(false);
        }, 1800);
      } catch (err) {
        // Fallback to 'user' camera if 'environment' fails on laptop
        if (this.kioskFacingMode() === 'environment') {
          this.kioskFacingMode.set('user');
          await this.startKioskScanner();
          return;
        }
        this.isKioskRunning.set(false);
        this.snackBar.open('Camera access denied or unavailable.', 'Close', { duration: 4000 });
      }
    }, 100);
  }

  stopKioskScanner() {
    if (this.kioskInterval) {
      clearInterval(this.kioskInterval);
      this.kioskInterval = null;
    }
    this.faceService.stopCamera(this.kioskStream, this.kioskVideoRef?.nativeElement);
    const canvasEl = this.kioskCanvasRef?.nativeElement;
    if (canvasEl) {
      const ctx = canvasEl.getContext('2d');
      ctx?.clearRect(0, 0, canvasEl.width, canvasEl.height);
    }
    this.kioskStream = null;
    this.isKioskRunning.set(false);
  }

  async toggleKioskCameraFacing() {
    this.kioskFacingMode.set(this.kioskFacingMode() === 'user' ? 'environment' : 'user');
    if (this.isKioskRunning()) {
      await this.startKioskScanner();
    }
  }

  async scanSingleKioskFrameNow(isManualClick = true) {
    if (this.isMatchingFrame() || !this.isKioskRunning()) return;
    const videoEl = this.kioskVideoRef?.nativeElement;
    const canvasEl = this.kioskCanvasRef?.nativeElement;
    if (!videoEl) return;

    this.isMatchingFrame.set(true);
    try {
      const extraction = await this.faceService.extractFaceDescriptor(videoEl, canvasEl);
      if (!extraction) {
        this.kioskStatusMessage.set('Looking for face in frame...');
        this.isMatchingFrame.set(false);
        return;
      }

      this.kioskStatusMessage.set('Face detected! Matching against branch employees...');
      const { date, time } = this.getLocalDateTimePayload();
      const coords = this.geoCoords();

      this.faceService.kioskAutoScanPunch({
        descriptor: extraction.descriptor,
        action: this.kioskPunchMode(),
        latitude: coords?.latitude,
        longitude: coords?.longitude,
        accuracy: coords?.accuracy,
        address: coords?.address,
        photoDataUrl: extraction.photoDataUrl,
        date,
        time
      }).subscribe({
        next: (res) => {
          this.isMatchingFrame.set(false);
          if (res?.success && res.data?.employee) {
            const emp = res.data.employee;
            const nowMs = Date.now();
            const cooldownKey = `${emp.id}-${this.kioskPunchMode()}`;
            const lastMs = this.recentEmployeeCooldown.get(emp.id) || 0;

            // Show immediately if manual click or if > 5 seconds since last scan of same employee
            if (isManualClick || nowMs - lastMs > 5500) {
              this.recentEmployeeCooldown.set(emp.id, nowMs);
              this.faceService.playSuccessBeep();

              const logEntry: KioskScanLog = {
                id: `${emp.id}-${nowMs}`,
                employeeName: `${emp.first_name} ${emp.last_name}`,
                employeeCode: emp.employee_code,
                faceIdCode: emp.face_id_code || `FID-${emp.employee_code}`,
                department: emp.department_name || 'Branch Staff',
                action: res.data.action,
                alreadyMarked: !!res.data.alreadyMarked,
                message: res.message,
                time,
                confidence: res.data.confidence || 96,
                photoDataUrl: extraction.photoDataUrl
              };

              this.lastMatchedBanner.set(logEntry);
              this.kioskLogs.update((prev) => [logEntry, ...prev.slice(0, 49)]);
              const statusMsg = res.message || `✅ Matched: ${logEntry.employeeName} (${logEntry.employeeCode}) — Punched ${logEntry.action}`;
              this.kioskStatusMessage.set(statusMsg);
              this.snackBar.open(statusMsg, 'Close', { duration: 4500 });
              this.loadBranchEmployees();

              // Immediately stop the camera after 1 face scan is completed so it returns to the Paused Kiosk screen!
              this.stopKioskScanner();
              setTimeout(() => {
                if (this.lastMatchedBanner()?.id === logEntry.id) {
                  this.lastMatchedBanner.set(null);
                }
              }, 4500);
            }
          }
        },
        error: (err) => {
          this.isMatchingFrame.set(false);
          this.kioskStatusMessage.set(err.error?.message || 'Face not enrolled yet — Register in Tab 3');
        }
      });
    } catch {
      this.isMatchingFrame.set(false);
    }
  }

  // ─── TAB 2: GROUP PHOTO MULTI-FACE SCANNER ─────────────────────────────────

  async startGroupCamera() {
    this.stopGroupCamera();
    this.hasGroupPhotoPreview.set(false);
    this.isGroupCamRunning.set(true);

    setTimeout(async () => {
      const videoEl = this.groupVideoRef?.nativeElement;
      if (!videoEl) return;
      try {
        await this.faceService.ensureModelsLoaded();
        this.groupStream = await this.faceService.startCamera(videoEl, this.groupFacingMode());
      } catch {
        if (this.groupFacingMode() === 'environment') {
          this.groupFacingMode.set('user');
          await this.startGroupCamera();
          return;
        }
        this.isGroupCamRunning.set(false);
        this.snackBar.open('Camera access denied or unavailable.', 'Close', { duration: 4000 });
      }
    }, 100);
  }

  stopGroupCamera() {
    this.faceService.stopCamera(this.groupStream, this.groupVideoRef?.nativeElement);
    this.groupStream = null;
    this.isGroupCamRunning.set(false);
  }

  async toggleGroupCameraFacing() {
    this.groupFacingMode.set(this.groupFacingMode() === 'user' ? 'environment' : 'user');
    if (this.isGroupCamRunning()) {
      await this.startGroupCamera();
    }
  }

  async captureAndScanGroupPhoto() {
    const videoEl = this.groupVideoRef?.nativeElement;
    if (!videoEl || this.isProcessingGroupPhoto()) return;
    await this.processGroupSourceElement(videoEl);
  }

  async onGroupPhotoFileSelected(event: any) {
    const file: File | undefined = event?.target?.files?.[0];
    if (!file) return;
    event.target.value = '';

    this.stopGroupCamera();
    this.isProcessingGroupPhoto.set(true);
    this.groupStatusMessage.set('Loading uploaded group photo & detecting faces...');

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        await this.processGroupSourceElement(img);
      };
      img.onerror = () => {
        this.isProcessingGroupPhoto.set(false);
        this.snackBar.open('Failed to read image file.', 'Close', { duration: 3500 });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  private async processGroupSourceElement(source: HTMLVideoElement | HTMLImageElement) {
    this.isProcessingGroupPhoto.set(true);
    this.groupStatusMessage.set('AI scanning all faces in the group photo...');

    try {
      const resultCanvas = this.groupResultCanvasRef?.nativeElement;
      const { faces, fullPhotoDataUrl } = await this.faceService.extractMultipleFaceDescriptors(source, resultCanvas);

      // Stop live camera so the captured & annotated group photo stays visible on screen
      this.stopGroupCamera();
      this.hasGroupPhotoPreview.set(true);

      if (!faces || faces.length === 0) {
        this.isProcessingGroupPhoto.set(false);
        this.snackBar.open('No faces detected in the photo! Please ensure employees look clearly at the camera with good lighting.', 'Close', { duration: 4500 });
        return;
      }

      this.groupStatusMessage.set(`Detected ${faces.length} face(s)! Matching against branch employees...`);
      const { date, time } = this.getLocalDateTimePayload();
      const coords = this.geoCoords();

      this.faceService.groupPhotoScanPunch({
        faces: faces.map((f) => ({
          descriptor: f.descriptor,
          photoDataUrl: f.photoDataUrl,
          confidence: f.confidence,
          box: f.box
        })),
        action: this.groupPunchMode(),
        latitude: coords?.latitude,
        longitude: coords?.longitude,
        accuracy: coords?.accuracy,
        address: coords?.address,
        groupPhotoDataUrl: fullPhotoDataUrl,
        date,
        time
      }).subscribe({
        next: (res) => {
          this.isProcessingGroupPhoto.set(false);
          if (res?.success && res.data) {
            this.faceService.playSuccessBeep();
            this.groupScanResults.set(res.data.results || []);
            this.groupScanSummary.set(res.data);

            if (resultCanvas) {
              this.faceService.drawGroupPhotoResultsOverlay(
                resultCanvas,
                fullPhotoDataUrl,
                res.data.results || []
              );
            }

            this.snackBar.open(res.message || 'Group photo attendance processed!', 'Close', { duration: 5000 });
            this.loadBranchEmployees();
          }
        },
        error: (err) => {
          this.isProcessingGroupPhoto.set(false);
          this.snackBar.open(err.error?.message || 'Failed to process group photo attendance', 'Close', { duration: 4500 });
        }
      });
    } catch {
      this.isProcessingGroupPhoto.set(false);
      this.snackBar.open('Error scanning faces in group photo.', 'Close', { duration: 4000 });
    }
  }

  // ─── TAB 3: ADMIN FACE SCAN + BULK EMPLOYEE SELECT ─────────────────────────

  openAdminVerifyModal() {
    this.singleModalMode.set('ADMIN_VERIFY');
    this.modalFacingMode.set('user');
    this.showSingleModal.set(true);
    this.modalStatusText.set('Look at the camera to verify Admin Identity');
    this.refreshGps();
    setTimeout(() => this.startModalCamera(), 120);
  }

  openEnrolEmployeeModal(emp: BranchEmployeeFaceItem) {
    this.singleModalMode.set('EMP_ENROL');
    this.targetEnrolEmployee.set(emp);
    this.modalFacingMode.set('environment'); // Default rear camera on mobile when scanning employees
    this.showSingleModal.set(true);
    this.modalStatusText.set(`Position ${emp.first_name}'s face in the frame`);
    setTimeout(() => this.startModalCamera(), 120);
  }

  async startModalCamera() {
    this.faceService.stopCamera(this.modalStream, this.modalVideoRef?.nativeElement);
    const videoEl = this.modalVideoRef?.nativeElement;
    if (!videoEl) return;

    try {
      await this.faceService.ensureModelsLoaded();
      this.modalStream = await this.faceService.startCamera(videoEl, this.modalFacingMode());
    } catch {
      if (this.modalFacingMode() === 'environment') {
        this.modalFacingMode.set('user');
        await this.startModalCamera();
      }
    }
  }

  async toggleModalCameraFacing() {
    this.modalFacingMode.set(this.modalFacingMode() === 'user' ? 'environment' : 'user');
    await this.startModalCamera();
  }

  closeSingleModal() {
    this.faceService.stopCamera(this.modalStream, this.modalVideoRef?.nativeElement);
    this.modalStream = null;
    this.showSingleModal.set(false);
  }

  async confirmSingleModalCapture() {
    const videoEl = this.modalVideoRef?.nativeElement;
    const canvasEl = this.modalCanvasRef?.nativeElement;
    if (!videoEl) return;

    this.isProcessingModal.set(true);
    const extraction = await this.faceService.extractFaceDescriptor(videoEl, canvasEl);
    if (!extraction) {
      this.modalStatusText.set('No face detected! Please look clearly at the camera.');
      this.isProcessingModal.set(false);
      return;
    }

    if (this.singleModalMode() === 'ADMIN_VERIFY') {
      this.adminFaceDescriptor.set(extraction.descriptor);
      this.adminPhotoDataUrl.set(extraction.photoDataUrl);
      this.adminFaceVerified.set(true);
      this.isProcessingModal.set(false);
      this.faceService.playSuccessBeep();
      this.snackBar.open('Admin Face & GPS Verified! Bulk Attendance Unlocked ✅', 'Close', { duration: 3500 });
      this.closeSingleModal();
    } else {
      const emp = this.targetEnrolEmployee();
      if (!emp) return;
      this.faceService.enrolEmployeeFace(emp.id, extraction.descriptor, extraction.photoDataUrl).subscribe({
        next: (res) => {
          this.isProcessingModal.set(false);
          this.faceService.playSuccessBeep();
          this.snackBar.open(res.message || `Enrolled face for ${emp.first_name}! ✅`, 'Close', { duration: 4000 });
          this.closeSingleModal();
          this.loadBranchEmployees();
          // Switch to Tab 1 (Live 1-to-N Kiosk) with camera OFF (paused screen), ready for Admin to click Start Camera
          this.stopKioskScanner();
          this.activeTab.set('kiosk');
        },
        error: (err) => {
          this.isProcessingModal.set(false);
          this.snackBar.open(err.error?.message || 'Enrolment failed', 'Close', { duration: 4000 });
        }
      });
    }
  }

  toggleEmployeeSelection(empId: number) {
    if (!this.adminFaceVerified()) {
      this.snackBar.open('Please complete Step 1 (Scan Admin Face) first!', 'Close', { duration: 3000 });
      return;
    }
    const next = new Set(this.selectedEmployeeIds());
    if (next.has(empId)) next.delete(empId);
    else next.add(empId);
    this.selectedEmployeeIds.set(next);
  }

  isAllFilteredSelected(): boolean {
    const list = this.filteredEmployees();
    if (list.length === 0) return false;
    return list.every((e) => this.selectedEmployeeIds().has(e.id));
  }

  toggleSelectAllFiltered(event: any) {
    if (!this.adminFaceVerified()) {
      event.target.checked = false;
      this.snackBar.open('Please complete Step 1 (Scan Admin Face) first!', 'Close', { duration: 3000 });
      return;
    }
    const checked = event.target.checked;
    const next = new Set(this.selectedEmployeeIds());
    this.filteredEmployees().forEach((e) => {
      if (checked) next.add(e.id);
      else next.delete(e.id);
    });
    this.selectedEmployeeIds.set(next);
  }

  async executeAdminBulkPunch(action: 'IN' | 'OUT') {
    const ids = Array.from(this.selectedEmployeeIds());
    if (ids.length === 0) return;

    let coords = this.geoCoords();
    if (!coords) {
      try {
        coords = await this.faceService.getCurrentPosition();
        this.geoCoords.set(coords);
      } catch {
        this.snackBar.open('GPS Location is required for Bulk Attendance! Please allow location access.', 'Close', { duration: 4000 });
        return;
      }
    }

    this.isSubmittingBulk.set(true);
    const { date, time } = this.getLocalDateTimePayload();

    this.faceService.adminBulkPunchWithFace({
      adminDescriptor: this.adminFaceDescriptor(),
      employeeIds: ids,
      action,
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: coords.accuracy,
      address: coords.address,
      photoDataUrl: this.adminPhotoDataUrl(),
      date,
      time
    }).subscribe({
      next: (res) => {
        this.isSubmittingBulk.set(false);
        this.faceService.playSuccessBeep();
        this.snackBar.open(res.message || `Bulk Punch ${action} marked for ${ids.length} employees! ✅`, 'Close', { duration: 4500 });
        this.selectedEmployeeIds.set(new Set());
        this.loadBranchEmployees();
      },
      error: (err) => {
        this.isSubmittingBulk.set(false);
        this.snackBar.open(err.error?.message || 'Bulk attendance failed', 'Close', { duration: 4500 });
      }
    });
  }

  // ─── TAB 4: GEOFENCE SETUP ─────────────────────────────────────────────────

  async fillGeofenceWithCurrentGps() {
    try {
      const pos = await this.faceService.getCurrentPosition();
      this.geoCoords.set(pos);
      this.geofenceForm.latitude = pos.latitude;
      this.geofenceForm.longitude = pos.longitude;
      this.snackBar.open(`Captured current GPS: ${pos.latitude}, ${pos.longitude} 📍`, 'Close', { duration: 3000 });
    } catch (err: any) {
      this.snackBar.open(err.message || 'Could not get GPS coordinates', 'Close', { duration: 3500 });
    }
  }

  editGeofence(gf: any) {
    this.geofenceForm = {
      id: gf.id,
      name: gf.name,
      latitude: Number(gf.latitude),
      longitude: Number(gf.longitude),
      radius_m: Number(gf.radius_m || 200)
    };
  }

  saveGeofenceConfig() {
    this.faceService.saveGeofence(this.geofenceForm).subscribe({
      next: (res) => {
        this.snackBar.open(res.message || 'Office Geofence saved successfully! ✅', 'Close', { duration: 3500 });
        this.geofenceForm.id = undefined;
        this.loadGeofences();
      },
      error: (err) => {
        this.snackBar.open(err.error?.message || 'Failed to save geofence', 'Close', { duration: 3500 });
      }
    });
  }
}
