import { Component, OnInit, OnDestroy, inject, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { AuthService } from '../../../../core/services/auth.service';
import { LeaveService } from '../../../../features/leave/services/leave.service';
import { FaceRecognitionService, GeoCoordinates } from '../../../../core/services/face-recognition.service';

@Component({
  selector: 'app-ess-dashboard',
  standalone: true,
  imports: [
    CommonModule, MatCardModule, MatButtonModule, MatIconModule,
    DatePipe, MatProgressSpinnerModule, MatTooltipModule, MatChipsModule, RouterModule
  ],
  template: `
    <div class="ess-wrap">

      <!-- Header -->
      <div class="ess-header">
        <div>
          <h1 class="ess-title">Good {{ greetingTime() }}, {{ userName() }}! <span class="wave">👋</span></h1>
          <p class="ess-subtitle">{{ currentTime() | date:'EEEE, d MMMM y' }}</p>
        </div>
        <div class="live-clock">
          <mat-icon class="clock-icon">schedule</mat-icon>
          {{ currentTime() | date:'HH:mm:ss a' }}
        </div>
      </div>

      <!-- Top Stats Row -->
      <div class="stats-row">
        <div class="stat-card stat-present">
          <div class="stat-top">
            <div class="icon-circle"><mat-icon>event_available</mat-icon></div>
            <div class="stat-text">
              <span class="stat-value">{{ stats().present }}</span>
              <span class="stat-label">Days Present</span>
            </div>
          </div>
          <div class="stat-bottom">
            <span class="stat-desc">This Month</span>
            <svg class="sparkline" viewBox="0 0 100 20"><path d="M0,15 L20,15 L35,10 L50,15 L70,5 L85,10 L100,10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </div>
        <div class="stat-card stat-absent">
          <div class="stat-top">
            <div class="icon-circle"><mat-icon>cancel</mat-icon></div>
            <div class="stat-text">
              <span class="stat-value">{{ stats().absent }}</span>
              <span class="stat-label">Days Absent</span>
            </div>
          </div>
          <div class="stat-bottom">
            <span class="stat-desc">This Month</span>
            <svg class="sparkline" viewBox="0 0 100 20"><path d="M0,15 L20,10 L40,15 L60,10 L80,15 L100,5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </div>
        <div class="stat-card stat-leave">
          <div class="stat-top">
            <div class="icon-circle"><mat-icon>work_off</mat-icon></div>
            <div class="stat-text">
              <span class="stat-value">{{ stats().leaves }}</span>
              <span class="stat-label">Leaves Taken</span>
            </div>
          </div>
          <div class="stat-bottom">
            <span class="stat-desc">This Month</span>
            <svg class="sparkline" viewBox="0 0 100 20"><path d="M0,15 L100,15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </div>
        <div class="stat-card stat-ot">
          <div class="stat-top">
            <div class="icon-circle"><mat-icon>schedule</mat-icon></div>
            <div class="stat-text">
              <span class="stat-value">{{ stats().overtime }}h</span>
              <span class="stat-label">Overtime (Month)</span>
            </div>
          </div>
          <div class="stat-bottom">
            <span class="stat-desc">This Month</span>
            <svg class="sparkline" viewBox="0 0 100 20"><path d="M0,15 L20,10 L40,15 L60,10 L80,5 L100,10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </div>
      </div>

      <!-- Main Grid -->
      <div class="main-grid">

        <!-- Punch Card -->
        <mat-card class="punch-card premium-card">
          <div class="punch-header">
            <div class="d-flex align-items-center justify-content-between">
              <div class="d-flex align-items-center gap-3">
                <div class="icon-box-small primary-bg"><mat-icon>face_retouching_natural</mat-icon></div>
                <div>
                  <h2 class="punch-title m-0">Smart Face & GPS Punch</h2>
                  <small class="text-muted" style="font-size: 0.76rem;">Compulsory Face Scan + Live Geolocation</small>
                </div>
              </div>
              <span class="face-badge" [class.enrolled]="isFaceEnrolled()" [class.not-enrolled]="!isFaceEnrolled()">
                <mat-icon>{{ isFaceEnrolled() ? 'verified_user' : 'face' }}</mat-icon>
                {{ isFaceEnrolled() ? 'Face Registered' : 'First-Time Setup' }}
              </span>
            </div>
          </div>

          @if (isLoadingStatus()) {
            <div class="punch-loading">
              <mat-spinner diameter="36"></mat-spinner>
              <span>Checking status...</span>
            </div>
          } @else {
            <div class="punch-status-wrapper">
              <!-- Status Banner -->
              @if (todayStatus().hasPunchedIn) {
                <div
                  class="status-banner"
                  [class.status-active]="!todayStatus().hasPunchedOut"
                  [class.status-done]="todayStatus().hasPunchedOut && todayStatus().status === 'present'"
                  [class.status-absent]="todayStatus().hasPunchedOut && todayStatus().status === 'absent'"
                  [class.status-half]="todayStatus().hasPunchedOut && todayStatus().status === 'half_day'">
                  <mat-icon class="status-icon">
                    {{
                      !todayStatus().hasPunchedOut
                        ? 'radio_button_checked'
                        : todayStatus().status === 'absent'
                          ? 'cancel'
                          : todayStatus().status === 'half_day'
                            ? 'timelapse'
                            : 'check_circle'
                    }}
                  </mat-icon>
                  <div class="status-info">
                    <strong>
                      {{
                        !todayStatus().hasPunchedOut
                          ? 'Currently Clocked In'
                          : todayStatus().status === 'absent'
                            ? 'Checked Out • Marked Absent (< 4 hrs)'
                            : todayStatus().status === 'half_day'
                              ? 'Checked Out • Half Day (< 7.5 hrs)'
                              : 'Day Complete • Present'
                      }}
                    </strong>
                    <span>
                      @if (!todayStatus().hasPunchedOut) {
                        Since {{ todayStatus().checkIn }}
                      } @else {
                        {{ todayStatus().checkIn }} - {{ todayStatus().checkOut }} • {{ todayStatus().workHours }}h worked
                      }
                    </span>
                  </div>
                </div>
              } @else {
                <div class="status-banner status-idle">
                  <mat-icon class="status-icon">access_time</mat-icon>
                  <div class="status-info">
                    <strong>Not Clocked In</strong>
                    <span>Face Scan & GPS required to Punch In</span>
                  </div>
                </div>
              }

              <div class="clock-illustration">
                <mat-icon>location_on</mat-icon>
              </div>
            </div>

            <!-- Punch Buttons (Opens Compulsory Face + Geo Scanner Modal) -->
            <div class="punch-btns">
              <button
                mat-flat-button
                class="btn-punch-in"
                (click)="openFaceGeoModal('IN')"
                [disabled]="todayStatus().hasPunchedIn || isPunching()"
                [matTooltip]="todayStatus().hasPunchedIn ? 'Already punched in today' : 'Scan Face & GPS to Clock In'">
                @if (isPunching() && !todayStatus().hasPunchedIn) {
                  <mat-spinner diameter="18" color="accent"></mat-spinner>
                } @else {
                  <mat-icon>face</mat-icon>
                }
                FACE & GPS PUNCH IN
              </button>

              <button
                mat-stroked-button
                class="btn-punch-out"
                (click)="openFaceGeoModal('OUT')"
                [disabled]="!todayStatus().hasPunchedIn || todayStatus().hasPunchedOut || isPunching()"
                [matTooltip]="!todayStatus().hasPunchedIn ? 'Must punch in first' : todayStatus().hasPunchedOut ? 'Already punched out today' : 'Scan Face & GPS to Clock Out'">
                @if (isPunching() && todayStatus().hasPunchedIn) {
                  <mat-spinner diameter="18" color="warn"></mat-spinner>
                } @else {
                  <mat-icon>logout</mat-icon>
                }
                FACE & GPS PUNCH OUT
              </button>

              <button
                type="button"
                class="btn-enrol-self"
                (click)="openFaceGeoModal('ENROL')">
                <mat-icon>photo_camera_front</mat-icon>
                {{ isFaceEnrolled() ? 'Update My Registered Face' : 'Register My Face ID Now' }}
              </button>

              <a
                routerLink="/work-location"
                class="btn-enrol-self"
                style="text-decoration: none; background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; font-weight: 700;">
                <mat-icon>add_a_photo</mat-icon>
                Work Location (Before & After Photo + GPS)
              </a>

              <a
                routerLink="/my-work-area"
                class="btn-enrol-self"
                style="text-decoration: none; background: #f0fdf4; border-color: #86efac; color: #15803d; font-weight: 700;">
                <mat-icon>my_location</mat-icon>
                My Work Area Tracking (Start / Stop &amp; Reasons)
              </a>
            </div>
          }
        </mat-card>

        <!-- Recent Attendance -->
        <mat-card class="history-card premium-card">
          <div class="card-header-row">
            <div class="d-flex align-items-center gap-3">
              <mat-icon class="header-icon text-primary">calendar_month</mat-icon>
              <h2 class="m-0">Recent Attendance</h2>
            </div>
            <div class="header-actions">
              <a routerLink="/attendance" class="view-all-link">View All <mat-icon>arrow_forward</mat-icon></a>
            </div>
          </div>

          <div class="table-wrap mt-3">
            <table class="att-table">
              <tbody>
                @for (r of recentRecords(); track r.id) {
                  <tr class="att-row">
                    <td class="att-date-col fw-medium text-dark">{{ r.date | date:'EEE, dd MMM' }}</td>
                    <td class="att-status-col">
                      <div class="d-flex flex-column gap-1">
                        <div class="d-flex align-items-center gap-2 flex-wrap">
                          <mat-icon class="status-tiny-icon" [ngClass]="r.status === 'present' ? 'text-success' : 'text-danger'">
                            {{ r.status === 'present' ? 'check_circle' : 'cancel' }}
                          </mat-icon>
                          <span class="text-dark fw-medium">{{ r.status | titlecase }}</span>
                          @if (r.face_verified || r.check_in_face_score || r.punch_method?.includes('face')) {
                            <span class="tiny-pill face-pill" matTooltip="Face Verified ({{ r.face_confidence || 96 }}%)">
                              <mat-icon>face</mat-icon> Face
                            </span>
                          }
                          @if (r.check_in_lat) {
                            <a
                              class="tiny-pill geo-pill"
                              [href]="'https://www.google.com/maps?q=' + r.check_in_lat + ',' + r.check_in_lng"
                              target="_blank"
                              style="text-decoration: none;"
                              matTooltip="Open GPS Location on Google Maps">
                              <mat-icon>my_location</mat-icon>
                              <span class="geo-pill-text">{{ r.remarks ? r.remarks.replace('📍 ', '') : (r.check_in_lat + ', ' + r.check_in_lng) }}</span> ↗
                            </a>
                          } @else if (r.remarks && r.remarks.includes('📍')) {
                            <span class="tiny-pill geo-pill">
                              <mat-icon>place</mat-icon>
                              <span class="geo-pill-text">{{ r.remarks.replace('📍 ', '') }}</span>
                            </span>
                          }
                        </div>
                      </div>
                    </td>
                    <td class="att-time-col text-muted">{{ r.check_in || '--:--' }} - {{ r.check_out || '--:--' }}</td>
                    <td class="att-hrs-col">
                      <span class="hours-badge" [ngClass]="r.status === 'present' ? 'badge-success' : 'badge-danger'">
                        {{ r.work_hours ? r.work_hours + 'h' : '-' }}
                      </span>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="no-data">No recent records found</td></tr>
                }
              </tbody>
            </table>
          </div>
        </mat-card>

      </div>

      <!-- Quick Links -->
      <div class="quick-links mt-4">
        <div class="d-flex align-items-center gap-2 mb-3">
          <div class="title-bar"></div>
          <h2 class="section-title m-0">Quick Access</h2>
        </div>
        <div class="links-grid">
          <a class="ql-card ql-leave" routerLink="/leave">
            <div class="ql-icon-box text-success"><mat-icon>event_available</mat-icon></div>
            <div class="ql-text">
              <strong>Apply Leave</strong>
              <span>Request new leave</span>
            </div>
            <mat-icon class="ql-arrow">arrow_forward</mat-icon>
          </a>
          <a class="ql-card ql-attendance" routerLink="/attendance">
            <div class="ql-icon-box text-primary"><mat-icon>schedule</mat-icon></div>
            <div class="ql-text">
              <strong>My Attendance</strong>
              <span>View attendance records</span>
            </div>
            <mat-icon class="ql-arrow">arrow_forward</mat-icon>
          </a>
          <a class="ql-card ql-payslip" routerLink="/my-payslips">
            <div class="ql-icon-box text-warning"><mat-icon>receipt_long</mat-icon></div>
            <div class="ql-text">
              <strong>Payslip</strong>
              <span>View salary slips</span>
            </div>
            <mat-icon class="ql-arrow">arrow_forward</mat-icon>
          </a>
          <a class="ql-card ql-profile" routerLink="/profile">
            <div class="ql-icon-box text-purple"><mat-icon>manage_accounts</mat-icon></div>
            <div class="ql-text">
              <strong>My Profile</strong>
              <span>View & update profile</span>
            </div>
            <mat-icon class="ql-arrow">arrow_forward</mat-icon>
          </a>
        </div>
      </div>

      <!-- ========================================================================= -->
      <!-- COMPULSORY FACE + GEOLOCATION SCANNER MODAL                               -->
      <!-- ========================================================================= -->
      @if (showScannerModal()) {
        <div class="face-modal-backdrop" (click)="closeFaceGeoModal()">
          <div class="face-modal-card" (click)="$event.stopPropagation()">
            <div class="face-modal-header">
              <div class="d-flex align-items-center gap-2">
                <mat-icon class="text-primary">face_retouching_natural</mat-icon>
                <div>
                  <h3 class="m-0">
                    @if (modalAction() === 'ENROL') {
                      Register Your Face ID
                    } @else if (modalAction() === 'IN') {
                      Face & GPS Verification — Punch In
                    } @else {
                      Face & GPS Verification — Punch Out
                    }
                  </h3>
                  <small class="text-muted">Look directly into the camera and ensure GPS is active</small>
                </div>
              </div>
              <button class="close-btn" (click)="closeFaceGeoModal()"><mat-icon>close</mat-icon></button>
            </div>

            <!-- Live Camera Viewport -->
            <div class="camera-viewport">
              <video #scannerVideo autoplay playsinline muted class="camera-video" [class.mirrored]="cameraFacingMode() === 'user'"></video>
              <canvas #scannerCanvas class="camera-canvas" [class.mirrored]="cameraFacingMode() === 'user'"></canvas>

              <div class="face-guide-oval"></div>

              <button type="button" class="camera-switch-btn" (click)="toggleCameraFacingMode()" matTooltip="Switch Front / Back Camera">
                <mat-icon>flip_camera_ios</mat-icon>
                {{ cameraFacingMode() === 'user' ? 'Front Cam' : 'Back Cam' }}
              </button>

              @if (scannerStatusText()) {
                <div class="scanner-status-pill" [class.status-err]="scannerError()">
                  {{ scannerStatusText() }}
                </div>
              }
            </div>

            <!-- Geolocation Status Bar -->
            @if (modalAction() !== 'ENROL') {
              <div class="geo-status-bar" [class.geo-ok]="!!geoCoords()" [class.geo-err]="!!geoError()">
                <mat-icon>{{ geoCoords() ? 'my_location' : (geoError() ? 'location_disabled' : 'location_searching') }}</mat-icon>
                <div class="geo-text">
                  @if (geoCoords()) {
                    <strong>📍 {{ geoCoords()!.address || (geoCoords()!.latitude + ', ' + geoCoords()!.longitude) }}</strong>
                    <span>
                      Lat: {{ geoCoords()!.latitude }}, Lng: {{ geoCoords()!.longitude }} (±{{ geoCoords()!.accuracy }}m)
                      {{ geofenceInfo() ? '• ' + geofenceInfo() : '' }}
                    </span>
                  } @else if (geoError()) {
                    <strong>{{ geoError() }}</strong>
                    <span>Click Retry GPS to allow browser location access</span>
                  } @else {
                    <strong>Acquiring Live GPS Coordinates & Address...</strong>
                    <span>Please allow browser location permission</span>
                  }
                </div>
                <button type="button" class="btn-retry-gps" (click)="fetchLiveGps(true)">
                  <mat-icon>refresh</mat-icon> Refresh GPS
                </button>
              </div>
            }

            <!-- Modal Footer Buttons -->
            <div class="face-modal-footer">
              <button type="button" class="btn-cancel" (click)="closeFaceGeoModal()" [disabled]="isPunching()">Cancel</button>

              @if (modalAction() === 'ENROL') {
                <button type="button" class="btn-verify-submit" (click)="captureAndEnrolFace()" [disabled]="isPunching()">
                  @if (isPunching()) {
                    <mat-spinner diameter="18" color="accent"></mat-spinner>
                    <span>Saving Face ID...</span>
                  } @else {
                    <mat-icon>verified_user</mat-icon>
                    <span>Capture & Register My Face</span>
                  }
                </button>
              } @else {
                <button
                  type="button"
                  class="btn-verify-submit"
                  [class.btn-out-mode]="modalAction() === 'OUT'"
                  (click)="captureAndExecutePunch()"
                  [disabled]="isPunching() || !geoCoords()">
                  @if (isPunching()) {
                    <mat-spinner diameter="18" color="accent"></mat-spinner>
                    <span>Verifying Face & GPS...</span>
                  } @else {
                    <mat-icon>fact_check</mat-icon>
                    <span>
                      {{ !isFaceEnrolled() ? 'Register Face & ' : 'Verify Face & ' }}
                      {{ modalAction() === 'IN' ? 'Punch In Now' : 'Punch Out Now' }}
                    </span>
                  }
                </button>
              }
            </div>
          </div>
        </div>
      }

    </div>
  `,
  styles: [`
    .ess-wrap, .ess-wrap * { box-sizing: border-box; }
    .ess-wrap { padding: 32px; max-width: 1200px; margin: 0 auto; display: flex; flex-direction: column; gap: 32px; background: #fafbfc; min-height: 100vh; font-family: 'Inter', sans-serif; }

    /* Header */
    .ess-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; }
    .ess-title { font-size: 1.8rem; font-weight: 700; color: #1e293b; margin: 0; display: flex; align-items: center; gap: 8px;}
    .wave { display: inline-block; animation: wave 2.5s infinite; transform-origin: 70% 70%; }
    @keyframes wave { 0% { transform: rotate( 0.0deg) } 10% { transform: rotate(14.0deg) } 20% { transform: rotate(-8.0deg) } 30% { transform: rotate(14.0deg) } 40% { transform: rotate(-4.0deg) } 50% { transform: rotate(10.0deg) } 60% { transform: rotate( 0.0deg) } 100% { transform: rotate( 0.0deg) } }
    .ess-subtitle { color: #64748b; margin: 6px 0 0; font-size: 0.95rem; }
    .live-clock { display: flex; align-items: center; gap: 8px; font-size: 1.3rem; font-weight: 700; color: #5a67d8; background: #f0f4ff; padding: 12px 24px; border-radius: 50px; }
    .clock-icon { font-size: 22px; width: 22px; height: 22px; }

    /* Stats */
    .stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px; }
    .stat-card { background: #fff; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.03); padding: 24px; display: flex; flex-direction: column; gap: 20px; position: relative; overflow: hidden; border: 1px solid #f1f5f9; }
    .stat-card::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; border-radius: 4px 0 0 4px; }
    .stat-top { display: flex; align-items: center; gap: 16px; }
    .icon-circle { width: 48px; height: 48px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
    .icon-circle mat-icon { font-size: 24px; width: 24px; height: 24px; }
    .stat-text { display: flex; flex-direction: column; gap: 4px; }
    .stat-value { font-size: 1.6rem; font-weight: 700; color: #1e293b; line-height: 1; }
    .stat-label { font-size: 0.85rem; color: #64748b; font-weight: 500; }
    .stat-bottom { display: flex; align-items: flex-end; justify-content: space-between; }
    .stat-desc { font-size: 0.75rem; color: #94a3b8; font-weight: 500; }
    .sparkline { width: 80px; height: 24px; overflow: visible; }
    
    .stat-present::before { background: #10b981; } .stat-present .icon-circle { background: #d1fae5; color: #059669; } .stat-present .sparkline { color: #10b981; }
    .stat-absent::before { background: #ef4444; } .stat-absent .icon-circle { background: #fee2e2; color: #dc2626; } .stat-absent .sparkline { color: #ef4444; }
    .stat-leave::before { background: #f59e0b; } .stat-leave .icon-circle { background: #fef3c7; color: #d97706; } .stat-leave .sparkline { color: #f59e0b; }
    .stat-ot::before { background: #6366f1; } .stat-ot .icon-circle { background: #e0e7ff; color: #4f46e5; } .stat-ot .sparkline { color: #6366f1; }

    /* Main grid */
    .main-grid { display: grid; grid-template-columns: minmax(0, 440px) minmax(0, 1fr); gap: 24px; width: 100%; min-width: 0; }
    .premium-card { background: #fff; border-radius: 20px; box-shadow: 0 4px 24px rgba(0,0,0,0.04); padding: 28px; border: 1px solid #f1f5f9; width: 100%; max-width: 100%; min-width: 0; overflow: hidden; }

    /* Punch card */
    .icon-box-small { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; }
    .icon-box-small mat-icon { font-size: 20px; width: 20px; height: 20px; }
    .primary-bg { background: #eef2ff; color: #4f46e5; }
    .punch-header { margin-bottom: 20px; }
    .punch-title { font-size: 1.05rem; font-weight: 700; color: #1e293b; }

    .face-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 0.73rem; font-weight: 600; padding: 4px 10px; border-radius: 20px; }
    .face-badge mat-icon { font-size: 14px; width: 14px; height: 14px; }
    .face-badge.enrolled { background: #dcfce7; color: #15803d; }
    .face-badge.not-enrolled { background: #fef3c7; color: #b45309; }
    
    .punch-status-wrapper { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; position: relative; }
    .status-banner { display: flex; align-items: center; gap: 12px; padding: 16px 20px; border-radius: 16px; flex: 1; margin-right: 20px; position: relative; z-index: 2;}
    .status-icon { font-size: 20px; width: 20px; height: 20px; flex-shrink: 0; }
    .status-info { display: flex; flex-direction: column; gap: 4px; }
    .status-info strong { font-size: 0.95rem; font-weight: 600; }
    .status-info span { font-size: 0.8rem; color: #64748b; }
    
    .status-done { background: #f0fdf4; color: #16a34a; border: 1px solid #dcfce7; }
    .status-absent { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
    .status-half { background: #fffbeb; color: #d97706; border: 1px solid #fde68a; }
    .status-active { background: #eff6ff; color: #2563eb; border: 1px solid #dbeafe; }
    .status-idle { background: #f8fafc; color: #64748b; border: 1px dashed #cbd5e1; }

    .clock-illustration { width: 80px; height: 80px; background: #f8fafc; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #cbd5e1; position: absolute; right: 0; top: 50%; transform: translateY(-50%); z-index: 1; border: 4px solid #fff; box-shadow: 0 0 0 1px #f1f5f9; }
    .clock-illustration mat-icon { font-size: 40px; width: 40px; height: 40px; }

    .punch-btns { display: flex; flex-direction: column; gap: 12px; }
    .btn-punch-in { background: #6366f1 !important; color: #fff !important; height: 50px; border-radius: 12px !important; font-size: 0.95rem; font-weight: 600; display: flex; justify-content: center; align-items: center; gap: 8px; transition: all 0.2s; box-shadow: 0 4px 12px rgba(99,102,241,0.2) !important;}
    .btn-punch-in:hover:not(:disabled) { background: #4f46e5 !important; transform: translateY(-1px); box-shadow: 0 6px 16px rgba(99,102,241,0.3) !important;}
    .btn-punch-in:disabled { background: #cbd5e1 !important; box-shadow: none !important; }
    
    .btn-punch-out { border: 2px solid #fca5a5 !important; color: #ef4444 !important; background: transparent; height: 50px; border-radius: 12px !important; font-size: 0.95rem; font-weight: 600; display: flex; justify-content: center; align-items: center; gap: 8px; transition: all 0.2s; }
    .btn-punch-out:hover:not(:disabled) { background: #fef2f2 !important; border-color: #ef4444 !important; transform: translateY(-1px); }
    .btn-punch-out:disabled { border-color: #e2e8f0 !important; color: #94a3b8 !important; }

    .btn-enrol-self { border: 1px dashed #cbd5e1; background: #f8fafc; color: #475569; height: 40px; border-radius: 10px; font-size: 0.83rem; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; transition: all 0.2s; }
    .btn-enrol-self:hover { background: #eef2ff; color: #4f46e5; border-color: #a5b4fc; }
    .btn-enrol-self mat-icon { font-size: 18px; width: 18px; height: 18px; }

    /* Tiny pills in history table */
    .tiny-pill { display: inline-flex; align-items: center; gap: 3px; font-size: 0.68rem; font-weight: 600; padding: 2px 7px; border-radius: 12px; max-width: 100%; }
    .tiny-pill mat-icon { font-size: 12px; width: 12px; height: 12px; flex-shrink: 0; }
    .face-pill { background: #ede9fe; color: #6d28d9; }
    .geo-pill { background: #e0f2fe; color: #0369a1; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .geo-pill-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 185px; display: inline-block; vertical-align: bottom; }

    /* Recent Attendance */
    .card-header-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; flex-wrap: wrap; gap: 8px; }
    .header-icon { font-size: 22px; width: 22px; height: 22px; }
    .view-all-link { color: #6366f1; text-decoration: none; font-size: 0.9rem; font-weight: 600; display: flex; align-items: center; gap: 4px; transition: color 0.2s; }
    .view-all-link:hover { color: #4f46e5; }
    .view-all-link mat-icon { font-size: 18px; width: 18px; height: 18px; }
    
    .table-wrap { width: 100%; max-width: 100%; overflow-x: hidden; }
    .att-table { width: 100%; border-collapse: collapse; table-layout: auto; }
    .att-table td { padding: 12px 6px; border: none; font-size: 0.88rem; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .status-tiny-icon { font-size: 18px; width: 18px; height: 18px; margin-top: -2px;}
    .text-success { color: #10b981 !important; }
    .text-danger { color: #ef4444 !important; }
    .text-primary { color: #6366f1 !important; }
    .text-warning { color: #f59e0b !important; }
    .text-purple { color: #a855f7 !important; }
    .hours-badge { padding: 4px 12px; border-radius: 20px; font-size: 0.8rem; font-weight: 600; display: inline-block; }
    .badge-success { background: #dcfce7; color: #059669; }
    .badge-danger { background: #fee2e2; color: #dc2626; }
    .chevron-icon { font-size: 20px; width: 20px; height: 20px; color: #cbd5e1; }
    .custom-table tr:hover .chevron-icon { color: #94a3b8; transform: translateX(2px); transition: 0.2s; }

    /* Quick Links */
    .title-bar { width: 4px; height: 16px; background: #6366f1; border-radius: 2px; }
    .links-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; }
    .ql-card { background: #fff; padding: 20px; border-radius: 16px; text-decoration: none; display: flex; align-items: center; gap: 16px; transition: transform 0.2s, box-shadow 0.2s; position: relative; overflow: hidden; border: 1px solid transparent; }
    .ql-card:hover { transform: translateY(-3px); box-shadow: 0 8px 24px rgba(0,0,0,0.05); }
    .ql-icon-box { flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
    .ql-icon-box mat-icon { font-size: 32px; width: 32px; height: 32px; }
    .ql-text { display: flex; flex-direction: column; gap: 4px; z-index: 1; }
    .ql-text strong { color: #1e293b; font-size: 1rem; font-weight: 600; }
    .ql-text span { color: #64748b; font-size: 0.8rem; }
    .ql-arrow { margin-left: auto; color: #94a3b8; transition: transform 0.2s; z-index: 1;}
    .ql-card:hover .ql-arrow { transform: translateX(3px); color: #1e293b; }
    
    .ql-leave { background: linear-gradient(to right, #f0fdf4, #fff); border-color: #dcfce7; }
    .ql-attendance { background: linear-gradient(to right, #eef2ff, #fff); border-color: #e0e7ff; }
    .ql-payslip { background: linear-gradient(to right, #fffbeb, #fff); border-color: #fef3c7; }
    .ql-profile { background: linear-gradient(to right, #faf5ff, #fff); border-color: #f3e8ff; }

    /* Scanner Modal */
    .face-modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72); backdrop-filter: blur(4px); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .face-modal-card { background: #fff; width: 100%; max-width: 520px; border-radius: 20px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.35); overflow: hidden; display: flex; flex-direction: column; }
    .face-modal-header { padding: 18px 22px; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; justify-content: space-between; }
    .face-modal-header h3 { font-size: 1.05rem; font-weight: 700; color: #0f172a; }
    .close-btn { border: none; background: #f1f5f9; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; color: #475569; }
    .close-btn:hover { background: #e2e8f0; color: #0f172a; }

    .camera-viewport { position: relative; width: 100%; height: 320px; background: #0f172a; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .camera-video, .camera-canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .mirrored { transform: scaleX(-1); }
    .face-guide-oval { width: 190px; height: 240px; border: 2px dashed rgba(52, 211, 153, 0.75); border-radius: 50%; position: relative; z-index: 2; pointer-events: none; box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.35); }
    .camera-switch-btn { position: absolute; top: 12px; right: 12px; z-index: 4; background: rgba(15,23,42,0.75); color: #fff; border: 1px solid rgba(255,255,255,0.2); border-radius: 20px; padding: 6px 12px; font-size: 0.78rem; font-weight: 600; display: flex; align-items: center; gap: 5px; cursor: pointer; }
    .camera-switch-btn mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .scanner-status-pill { position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); z-index: 4; background: rgba(16, 185, 129, 0.92); color: #fff; padding: 6px 16px; border-radius: 20px; font-size: 0.8rem; font-weight: 600; white-space: nowrap; }
    .scanner-status-pill.status-err { background: rgba(239, 68, 68, 0.92); }

    .geo-status-bar { padding: 12px 20px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; align-items: center; gap: 12px; }
    .geo-status-bar.geo-ok { background: #f0fdf4; color: #166534; }
    .geo-status-bar.geo-err { background: #fef2f2; color: #991b1b; }
    .geo-text { display: flex; flex-direction: column; flex: 1; font-size: 0.8rem; }
    .geo-text strong { font-size: 0.84rem; }
    .btn-retry-gps { border: 1px solid #cbd5e1; background: #fff; border-radius: 8px; padding: 5px 10px; font-size: 0.75rem; font-weight: 600; display: flex; align-items: center; gap: 4px; cursor: pointer; }
    .btn-retry-gps mat-icon { font-size: 14px; width: 14px; height: 14px; }

    .face-modal-footer { padding: 16px 22px; border-top: 1px solid #f1f5f9; display: flex; justify-content: flex-end; gap: 12px; background: #fff; }
    .btn-cancel { border: 1px solid #cbd5e1; background: #fff; color: #475569; padding: 10px 18px; border-radius: 10px; font-weight: 600; cursor: pointer; }
    .btn-verify-submit { border: none; background: #4f46e5; color: #fff; padding: 10px 22px; border-radius: 10px; font-weight: 600; display: flex; align-items: center; gap: 8px; cursor: pointer; box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25); }
    .btn-verify-submit.btn-out-mode { background: #ef4444; box-shadow: 0 4px 12px rgba(239, 68, 68, 0.25); }
    .btn-verify-submit:disabled { background: #cbd5e1; box-shadow: none; cursor: not-allowed; }

    @media (max-width: 1024px) {
      .stats-row { grid-template-columns: repeat(2, 1fr); }
      .main-grid { grid-template-columns: minmax(0, 1fr); }
      .links-grid { grid-template-columns: repeat(2, 1fr); }
    }
    @media (max-width: 600px) {
      .ess-wrap { padding: 10px 8px 24px; gap: 16px; width: 100%; max-width: 100%; overflow-x: hidden; }
      .ess-header { flex-direction: column; align-items: flex-start; gap: 10px; }
      .ess-title { font-size: 1.35rem; }
      .live-clock { width: 100%; justify-content: center; font-size: 1.05rem; padding: 10px 16px; }
      .stats-row { grid-template-columns: repeat(2, 1fr); gap: 10px; }
      .stat-card { padding: 12px; gap: 12px; }
      .stat-top { flex-direction: column; align-items: flex-start; gap: 8px; }
      .stat-value { font-size: 1.35rem; }
      .sparkline { width: 45px; }
      .premium-card { padding: 14px 12px; border-radius: 16px; width: 100%; max-width: 100%; }
      .punch-header > div { flex-wrap: wrap; gap: 8px; }
      .clock-illustration { display: none; }
      .status-banner { margin-right: 0; padding: 12px 14px; width: 100%; }
      .btn-punch-in, .btn-punch-out { width: 100%; font-size: 0.88rem; height: 46px; padding: 0 12px; white-space: normal; text-align: center; }
      .btn-enrol-self { width: 100%; height: auto; min-height: 42px; padding: 8px 10px; font-size: 0.8rem; white-space: normal; text-align: center; line-height: 1.3; }
      .att-table, .att-table tbody { display: block; width: 100%; }
      .att-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 10px; padding: 10px 4px; border-bottom: 1px solid #f1f5f9; width: 100%; }
      .att-table td { border-bottom: none; padding: 2px 0; }
      .att-date-col { font-size: 0.84rem; font-weight: 700; color: #0f172a; }
      .att-time-col { font-size: 0.78rem; margin-left: auto; }
      .att-status-col { width: 100%; order: 3; }
      .att-hrs-col { order: 2; }
      .links-grid { grid-template-columns: 1fr; gap: 12px; }
      .face-modal-backdrop { padding: 8px; }
      .face-modal-card { max-height: 95vh; overflow-y: auto; border-radius: 16px; }
      .face-modal-header { padding: 14px 16px; }
      .camera-viewport { height: 260px; }
      .face-guide-oval { width: 155px; height: 200px; }
      .scanner-status-pill { max-width: 92%; white-space: normal; text-align: center; font-size: 0.74rem; padding: 5px 12px; }
      .geo-status-bar { padding: 10px 14px; flex-wrap: wrap; gap: 8px; }
      .btn-retry-gps { width: 100%; justify-content: center; padding: 7px 10px; }
      .face-modal-footer { padding: 12px 16px; flex-direction: column-reverse; gap: 8px; }
      .btn-cancel, .btn-verify-submit { width: 100%; justify-content: center; padding: 12px 16px; }
    }
  `]
})
export class EssDashboardComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private snackBar = inject(MatSnackBar);
  private authService = inject(AuthService);
  private leaveService = inject(LeaveService);
  private faceService = inject(FaceRecognitionService);

  @ViewChild('scannerVideo') scannerVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('scannerCanvas') scannerCanvasRef?: ElementRef<HTMLCanvasElement>;

  currentTime = signal<Date>(new Date());
  today = signal<Date>(new Date());
  isPunching = signal<boolean>(false);
  isLoadingStatus = signal<boolean>(false);
  recentRecords = signal<any[]>([]);

  // Face & Geolocation signals
  isFaceEnrolled = signal<boolean>(false);
  showScannerModal = signal<boolean>(false);
  modalAction = signal<'IN' | 'OUT' | 'ENROL'>('IN');
  cameraFacingMode = signal<'user' | 'environment'>('user');
  scannerStatusText = signal<string>('Initializing Camera...');
  scannerError = signal<boolean>(false);
  geoCoords = signal<GeoCoordinates | null>(null);
  geoError = signal<string | null>(null);
  geofenceInfo = signal<string>('');

  private activeStream: MediaStream | null = null;

  todayStatus = signal<{
    hasPunchedIn: boolean;
    hasPunchedOut: boolean;
    checkIn: string | null;
    checkOut: string | null;
    status: string | null;
    workHours: string | null;
  }>({ hasPunchedIn: false, hasPunchedOut: false, checkIn: null, checkOut: null, status: null, workHours: null });

  stats = signal<{ present: number; absent: number; leaves: number; overtime: number }>({
    present: 0, absent: 0, leaves: 0, overtime: 0
  });

  userName = computed(() => {
    const user = this.authService.getCurrentUser()();
    if (!user) return 'User';
    return user.firstName || user.lastName || 'User';
  });

  greetingTime = computed(() => {
    const hour = this.currentTime().getHours();
    if (hour < 12) return 'Morning';
    if (hour < 17) return 'Afternoon';
    return 'Evening';
  });

  private timerRef: any;

  ngOnInit() {
    this.timerRef = setInterval(() => this.currentTime.set(new Date()), 1000);
    this.loadTodayStatus();
    this.loadFaceAndGeoStatus();
    this.loadHistory();
  }

  ngOnDestroy() {
    if (this.timerRef) clearInterval(this.timerRef);
    this.stopScannerCamera();
  }

  private getLocalDateTimePayload() {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return { date, time };
  }

  loadTodayStatus() {
    this.isLoadingStatus.set(true);
    const { date } = this.getLocalDateTimePayload();
    this.http.get<any>(`${environment.apiBaseUrl}/ess/attendance/today-status?date=${date}`).subscribe({
      next: (res) => {
        if (res.success) this.todayStatus.set(res.data);
        this.isLoadingStatus.set(false);
      },
      error: () => this.isLoadingStatus.set(false)
    });
  }

  loadFaceAndGeoStatus() {
    const { date } = this.getLocalDateTimePayload();
    this.faceService.getMyFaceStatus(date).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.isFaceEnrolled.set(!!res.data.isFaceEnrolled);
          if (res.data.geofences?.length) {
            const gf = res.data.geofences[0];
            this.geofenceInfo.set(`Office Geofence: ${gf.name} (${gf.radius_m}m)`);
          }
        }
      },
      error: () => {}
    });
  }

  loadHistory() {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    this.http.get<any>(`${environment.apiBaseUrl}/ess/attendance?limit=100&month=${month}&year=${year}`).subscribe({
      next: (res) => {
        if (res.success) {
          const records = res.data?.attendance || res.data?.records || [];
          this.recentRecords.set(records.slice(0, 5));

          const present = records.filter((r: any) => r.status === 'present').length;
          const absent = records.filter((r: any) => r.status === 'absent').length;
          const overtime = records.reduce((sum: number, r: any) => sum + (parseFloat(r.overtime_hours) || 0), 0);
          this.stats.update(s => ({ ...s, present, absent, overtime: Math.round(overtime * 10) / 10 }));
        }
      },
      error: (err) => console.error('Failed to load history', err)
    });

    this.leaveService.getMonthlyBalances(year).subscribe({
      next: (res) => {
        if (res.success && res.data && res.data.monthly) {
          const currentMonthData = res.data.monthly.find((m: any) => m.monthNumber === month);
          if (currentMonthData) {
            this.stats.update(s => ({ ...s, leaves: currentMonthData.taken }));
          }
        }
      },
      error: (err) => console.error('Failed to load leave balances', err)
    });
  }

  async openFaceGeoModal(action: 'IN' | 'OUT' | 'ENROL') {
    this.modalAction.set(action);
    this.showScannerModal.set(true);
    this.scannerError.set(false);
    this.scannerStatusText.set('Starting Camera & Loading AI Face Model...');

    if (action !== 'ENROL') {
      this.fetchLiveGps();
    }

    setTimeout(async () => {
      await this.startScannerCamera();
    }, 150);
  }

  closeFaceGeoModal() {
    this.stopScannerCamera();
    this.showScannerModal.set(false);
  }

  async startScannerCamera() {
    this.stopScannerCamera();
    const videoEl = this.scannerVideoRef?.nativeElement;
    if (!videoEl) return;

    try {
      await this.faceService.ensureModelsLoaded();
      this.activeStream = await this.faceService.startCamera(videoEl, this.cameraFacingMode());
      this.scannerError.set(false);
      this.scannerStatusText.set('Camera Ready — Position your face inside the oval');
    } catch (err: any) {
      this.scannerError.set(true);
      this.scannerStatusText.set('Camera access denied or unavailable. Please allow camera permission.');
    }
  }

  stopScannerCamera() {
    this.faceService.stopCamera(this.activeStream, this.scannerVideoRef?.nativeElement);
    this.activeStream = null;
  }

  async toggleCameraFacingMode() {
    this.cameraFacingMode.set(this.cameraFacingMode() === 'user' ? 'environment' : 'user');
    await this.startScannerCamera();
  }

  async fetchLiveGps(force = false) {
    this.geoError.set(null);
    this.geoCoords.set(null);
    try {
      const coords = await this.faceService.getCurrentPosition(force);
      this.geoCoords.set(coords);
    } catch (err: any) {
      this.geoError.set(err.message || 'Location permission required');
    }
  }

  async captureAndEnrolFace() {
    const videoEl = this.scannerVideoRef?.nativeElement;
    const canvasEl = this.scannerCanvasRef?.nativeElement;
    if (!videoEl) return;

    this.isPunching.set(true);
    this.scannerStatusText.set('Scanning facial landmarks (128D)...');

    try {
      const extraction = await this.faceService.extractFaceDescriptor(videoEl, canvasEl);
      if (!extraction) {
        this.scannerError.set(true);
        this.scannerStatusText.set('No clear face detected! Please look directly at the camera.');
        this.isPunching.set(false);
        return;
      }

      this.faceService.enrolMyFace(extraction.descriptor, extraction.photoDataUrl).subscribe({
        next: (res) => {
          this.faceService.playSuccessBeep();
          this.isFaceEnrolled.set(true);
          this.isPunching.set(false);
          this.snackBar.open(res.message || 'Face ID registered successfully! ✅', 'Close', { duration: 4000 });
          this.closeFaceGeoModal();
        },
        error: (err) => {
          this.scannerError.set(true);
          this.scannerStatusText.set(err.error?.message || 'Face registration failed');
          this.isPunching.set(false);
        }
      });
    } catch (err: any) {
      this.scannerError.set(true);
      this.scannerStatusText.set(err.message || 'Failed to process face');
      this.isPunching.set(false);
    }
  }

  async captureAndExecutePunch() {
    const videoEl = this.scannerVideoRef?.nativeElement;
    const canvasEl = this.scannerCanvasRef?.nativeElement;
    const coords = this.geoCoords();

    if (!coords) {
      this.snackBar.open('GPS Location is compulsory! Please allow location access.', 'Close', { duration: 3500 });
      return;
    }
    if (!videoEl) return;

    this.isPunching.set(true);
    this.scannerError.set(false);
    this.scannerStatusText.set('Detecting & matching 128D facial signature...');

    try {
      const extraction = await this.faceService.extractFaceDescriptor(videoEl, canvasEl);
      if (!extraction) {
        this.scannerError.set(true);
        this.scannerStatusText.set('No face detected! Position your face clearly in the frame.');
        this.isPunching.set(false);
        return;
      }

      const { date, time } = this.getLocalDateTimePayload();
      const action = this.modalAction() === 'OUT' ? 'OUT' : 'IN';

      this.faceService.essFaceGeoPunch({
        action,
        descriptor: extraction.descriptor,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        address: coords.address,
        photoDataUrl: extraction.photoDataUrl,
        date,
        time,
        autoEnrolFirstTime: !this.isFaceEnrolled()
      }).subscribe({
        next: (res) => {
          this.faceService.playSuccessBeep();
          this.isFaceEnrolled.set(true);
          this.isPunching.set(false);
          this.snackBar.open(res.message || `Punched ${action} with Face & GPS! ✅`, 'Close', { duration: 4500 });
          this.closeFaceGeoModal();
          this.loadTodayStatus();
          this.loadHistory();
        },
        error: (err) => {
          this.scannerError.set(true);
          const msg = err.error?.message || `Face/GPS Punch ${action} failed`;
          this.scannerStatusText.set(msg);
          this.snackBar.open(msg, 'Close', { duration: 5000 });
          this.isPunching.set(false);
        }
      });
    } catch (err: any) {
      this.scannerError.set(true);
      this.scannerStatusText.set(err.message || 'Face verification error');
      this.isPunching.set(false);
    }
  }
}
