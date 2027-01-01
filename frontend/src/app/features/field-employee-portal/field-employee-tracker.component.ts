import { addRouteTiles, drawRoute, routeColor } from '../attendance/pages/work-area-tracking/route-map';
import { prepareWorkPhoto } from './work-photo';
import { LiveCamera } from '../../core/services/live-camera.component';
import { firstValueFrom } from 'rxjs';
import {
  Component,
  OnInit,
  OnDestroy,
  ViewChild,
  ElementRef,
  inject,
  signal,
  computed
} from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { environment } from '../../../environments/environment';
import * as L from 'leaflet';
import { ShiftReminders } from './shift-reminders.service';
import { AuthService } from '../../core/services/auth.service';
import { FaceRecognitionService } from '../../core/services/face-recognition.service';
import {
  WorkAreaTrackingService,
  AssignedWorkAreaRoute,
  RoutePathPoint,
  REASON_CATEGORIES,
  SHORTCUT_REASONS,
  DeviceIdentity
} from '../attendance/services/work-area-tracking.service';
import {
  RouteMapPickerModalComponent,
  MapPickedLocation
} from '../attendance/pages/work-area-tracking/route-map-picker-modal.component';
import { FieldWorkflowPanelComponent } from './field-workflow-panel.component';
import { OfflineGpsQueueService } from '../../core/services/offline-gps-queue.service';

@Component({
  selector: 'app-field-employee-tracker',
  standalone: true,
  providers: [ShiftReminders],
  imports: [
    CommonModule,
    FormsModule,
    DatePipe,
    MatIconModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    RouteMapPickerModalComponent,
    FieldWorkflowPanelComponent
  ],
  template: `
    <div class="ft-shell">
      <!-- Dedicated Lightweight Mobile-First Header -->
      <header class="ft-topbar">
        <div class="ft-brand">
          <div class="ft-logo"><mat-icon>my_location</mat-icon></div>
          <div>
            <strong>{{ empProfile()?.fullName || currentUserName() }}</strong>
            <small>
              {{ empProfile()?.employeeCode || '' }}
              @if (empProfile()?.companyName) { • {{ empProfile()?.companyName }} }
              @if (empProfile()?.branchName) { ({{ empProfile()?.branchName }}) }
            </small>
          </div>
        </div>
        <div class="ft-top-actions">
          <span class="dev-chip" [class.dev-warn]="activeSession()?.device_changed">
            <mat-icon>{{ activeSession()?.device_changed ? 'warning' : 'smartphone' }}</mat-icon>
            <span class="hide-xs">{{ currentDevice.deviceName }}</span>
          </span>
          <button type="button" class="btn-top" (click)="loadStatus()" title="Refresh" aria-label="Refresh status">
            <mat-icon>refresh</mat-icon>
          </button>
          <button type="button" class="btn-top btn-logout" aria-label="Sign out" (click)="logout()">
            <mat-icon>logout</mat-icon>
            <span class="hide-xs">Logout</span>
          </button>
        </div>
      </header>

      <main class="ft-main">

        @if (offlineQueue.storageError()) {
          <section class="offline-alert" role="alert">GPS storage full. Reconnect and notify your supervisor.</section>
        }
        @if (attendance()?.integrityState === 'tracking_pending') {
          <section class="offline-alert" role="alert">GPS सुरू करा • Tracking pending. Turn on GPS.
            <button (click)="loadStatus()">Retry</button></section>
        } @else if (['pending_review','incomplete','escalated'].includes(attendance()?.integrityState)) {
          <section class="offline-alert">हजेरी तपासणी सुरू आहे • Supervisor review pending</section>
        }
        @if (reasonDue() && isTrackingActive()) {
          <section class="offline-alert" role="alert">मार्गाबाहेर जाण्याचे कारण द्या • Please submit your reason below.</section>
        }
        @if (reminders.offline()) {
          <section class="offline-alert" role="alert">
            <mat-icon>location_off</mat-icon>
            <div><strong>लोकेशन बंद • Tracking offline</strong>
              <span>GPS आणि इंटरनेट सुरू करा</span>
              <span>Turn on GPS and internet</span>
            </div>
            <button type="button" (click)="sendLivePing(true)" [disabled]="isPinging()">
              {{ isPinging() ? '…' : 'पुन्हा प्रयत्न • Retry' }}
            </button>
          </section>
        }
        @if (reminders.muted()) {
          <button type="button" class="reminder-settings" (click)="reminders.native?.openReminderSettings()">
            <mat-icon>notifications_off</mat-icon> सूचना सुरू करा • Allow sound and vibration
          </button>
        } @else if (reminders.timingRestricted()) {
          <button type="button" class="reminder-settings" (click)="reminders.native?.openReminderTimingSettings?.()">
            <mat-icon>alarm</mat-icon> वेळेवर सूचना • Allow tracking reminders
          </button>
        }
        @if (isLoading()) {
          <div class="ft-loading">
            <mat-spinner diameter="36"></mat-spinner>
            <span>Loading your routes, attendance &amp; live tracking...</span>
          </div>
        } @else if (!empProfile()) {
          <section class="ft-card load-error" role="alert">
            <mat-icon>cloud_off</mat-icon>
            <strong>इंटरनेट तपासा • Check your connection</strong>
            <button type="button" class="btn-ping" (click)="loadStatus()">पुन्हा प्रयत्न • Retry</button>
          </section>
        } @else {
          <!-- 1. ONE-TAP PUNCH IN + AUTO-START LIVE TRACKING HERO CARD -->
          <section class="ft-card hero-card"
            [class.hero-inside]="!reminders.offline() && !isOnBreak() && isTrackingActive() && activeSession()?.current_zone_status !== 'outside'"
            [class.hero-outside]="isTrackingActive() && activeSession()?.current_zone_status === 'outside'">
            @if (securityWarning(); as secMsg) {
              <div role="alert" style="margin-bottom:14px;padding:16px;border-radius:16px;background:#fef2f2;border:2px solid #dc2626;text-align:center;">
                <div style="font-size:2rem;line-height:1;">🔒</div>
                <strong style="display:block;color:#991b1b;font-size:1.05rem;margin:6px 0 4px;">Security Alert — Developer Options चालू आहेत</strong>
                <div style="font-size:0.9rem;color:#7f1d1d;line-height:1.45;margin-bottom:12px;">{{ secMsg }}</div>
                <button type="button" (click)="openPhoneSecuritySettings()" style="border:none;background:#dc2626;color:#fff;padding:12px 22px;border-radius:12px;font-weight:800;font-size:0.95rem;cursor:pointer;width:100%;max-width:300px;">
                  ⚙️ Settings उघडा (Turn OFF)
                </button>
              </div>
            }
            @if (empProfile()?.hasRegisteredFace === false) {
              <button type="button" (click)="openFaceRegistrationRequest()"
                style="width:100%;min-height:60px;margin-bottom:16px;background:#fff1ce;color:#774108;border:0;border-radius:16px;font-weight:800">
                {{ empProfile()?.faceRequestStatus === 'pending' ? '⏳ मंजुरी बाकी • Waiting for approval' : '🙂 चेहरा नोंदवा • Register face' }}
              </button>
            }
            @if (locationWarning(); as warn) {
              <div role="alert" style="margin-bottom:12px;padding:12px 14px;border-radius:12px;background:#fffbeb;border:1.5px solid #f59e0b;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
                <div style="display:flex;align-items:flex-start;gap:9px;">
                  <span style="font-size:1.15rem;line-height:1.2;">⚠️</span>
                  <div style="font-size:0.84rem;color:#92400e;line-height:1.45;">
                    <strong style="display:block;color:#78350f;margin-bottom:2px;">{{ warn.title }}</strong>
                    <span>{{ warn.message }}</span>
                  </div>
                </div>
                <button type="button" (click)="locationWarning.set(null)" aria-label="Dismiss warning" style="border:none;background:transparent;color:#92400e;font-size:1.1rem;font-weight:800;cursor:pointer;line-height:1;padding:2px 4px;">×</button>
              </div>
            }
            <div class="hero-top">
              <div>
                <span class="eyebrow">माझे आजचे काम • TODAY'S DUTY</span>
                <h1 style="font-size:1.38rem;margin:4px 0 0;">
                  @if (isOnBreak()) {
                    ☕ विश्रांती • On break
                  } @else if (reminders.offline()) {
                    लोकेशन बंद • Offline
                  } @else if (isTrackingActive() && !assignedRoutes().length) {
                    मार्गाची प्रतीक्षा • Waiting for route
                  } @else if (isTrackingActive() && (activeSession()?.current_zone_status === 'outside' || activeSession()?.gps_state === 'outside')) {
                    🚨 एरियाच्या बाहेर (Outside Area)
                  } @else if (isTrackingActive() && (activeSession()?.current_zone_status === 'checking' || activeSession()?.gps_state === 'checking_location')) {
                    ⚠️ लोकेशन तपासत आहे...
                  } @else if (isTrackingActive()) {
                    🟢 काम सुरू आहे (Working Live)
                  } @else if (attendance()?.hasPunchedOut) {
                    ✅ आजचे काम पूर्ण (Done Today)
                  } @else if (attendance()?.hasPunchedIn) {
                    🟡 हजेरी लागली आहे (Paused)
                  } @else {
                    👋 काम सुरू करा (Start Duty)
                  }
                </h1>
              </div>

              <div class="punch-times-pill">
                <div>
                  <small>सुरू (IN)</small>
                  <strong>{{ attendance()?.checkIn || '--:--' }}</strong>
                </div>
                <div class="divider"></div>
                <div>
                  <small>बंद (OUT)</small>
                  <strong>{{ attendance()?.checkOut || '--:--' }}</strong>
                </div>
              </div>
            </div>

            <!-- Route selector before starting -->
            @if (!isTrackingActive() && assignedRoutes().length > 1) {
              <div class="route-pick-row">
                <label>मार्ग / Route निवडा:</label>
                <select class="ft-select" [ngModel]="selectedRouteId()" (ngModelChange)="selectedRouteId.set($event)">
                  <option value="ALL">All Assigned Routes ({{ assignedRoutes().length }})</option>
                  @for (rt of assignedRoutes(); track rt.id) {
                    <option [value]="rt.id">{{ rt.route_name }} ({{ rt.route_type === 'path' ? 'Drawn Path' : rt.radius_m + 'm' }})</option>
                  }
                </select>
              </div>
            }

            <!-- Big Easy One-Tap Action Buttons (Simple Marathi + English) -->
            <div class="hero-actions" style="display:flex;flex-direction:column;gap:12px;">
              @if (!attendance()?.hasPunchedIn && empProfile()?.hasRegisteredFace !== false) {
                <button type="button" class="btn-punch-in" style="width:100%;justify-content:center;min-height:60px;font-size:1.1rem;border-radius:16px;" [disabled]="isSubmitting()" (click)="punchInAndTrack()">
                  <mat-icon style="font-size:28px;width:28px;height:28px;">face</mat-icon>
                  <span>{{ isSubmitting() ? 'चेहरा स्कॅन होत आहे...' : 'काम सुरू करा • Start' }}</span>
                </button>
              } @else if (attendance()?.hasPunchedIn && !isTrackingActive() && !attendance()?.hasPunchedOut) {
                <button type="button" class="btn-punch-in" style="width:100%;justify-content:center;min-height:58px;font-size:1.05rem;border-radius:16px;" [disabled]="isSubmitting()" (click)="punchInAndTrack()">
                  <mat-icon style="font-size:26px;width:26px;height:26px;">play_arrow</mat-icon>
                  <span>{{ isSubmitting() ? 'सुरू होत आहे...' : '▶ काम पुन्हा सुरू करा (Resume)' }}</span>
                </button>
                <button type="button" class="btn-punch-out" style="width:100%;justify-content:center;min-height:54px;font-size:1rem;border-radius:14px;" [disabled]="isSubmitting()" (click)="stopAndPunchOut()">
                  <mat-icon>logout</mat-icon>
                  <span>काम संपवा • Finish</span>
                </button>
              } @else if (isTrackingActive()) {
                <div class="shift-actions">
                  <button type="button" class="btn-ping" style="justify-content:center;min-height:52px;border-radius:14px;font-size:0.9rem;flex-direction:column;gap:2px;padding:10px 8px;" [disabled]="isPinging() || isOnBreak()" (click)="sendLivePing(true)">
                    <mat-icon>my_location</mat-icon>
                    <span>{{ isPinging() ? 'अपडेट...' : 'लोकेशन • GPS' }}</span>
                  </button>
                  <button type="button" class="btn-shortcut-quick" style="justify-content:center;min-height:52px;border-radius:14px;font-size:0.9rem;flex-direction:column;gap:2px;padding:10px 8px;" (click)="openShortcutModal()">
                    <mat-icon>alt_route</mat-icon>
                    <span>🛣️ शॉर्टकट सांगा</span>
                  </button>
                  <label style="cursor:pointer;background:#eff6ff;color:#1d4ed8;border:2px solid #93c5fd;padding:12px 8px;border-radius:14px;font-size:0.88rem;font-weight:800;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;min-height:58px;">
                    <span style="font-size:1.3rem;">📸</span>
                    <span>आधीचा फोटो (Before)</span>
                    <input type="file" accept="image/*" capture="environment" [disabled]="photoBusy()" style="display:none;" (change)="onWorkPhotoSelected($event, 'before_work')" />
                  </label>
                  <label style="cursor:pointer;background:#f0fdf4;color:#15803d;border:2px solid #86efac;padding:12px 8px;border-radius:14px;font-size:0.88rem;font-weight:800;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;min-height:58px;">
                    <span style="font-size:1.3rem;">📸</span>
                    <span>नंतरचा फोटो (After)</span>
                    <input type="file" accept="image/*" capture="environment" [disabled]="photoBusy()" style="display:none;" (change)="onWorkPhotoSelected($event, 'after_work')" />
                  </label>
                </div>
                @if (photoBusy()) { <div role="status">फोटो पाठवत आहे • Uploading photo…</div> }
                <button type="button" class="btn-punch-out" style="width:100%;justify-content:center;min-height:58px;font-size:1.05rem;border-radius:16px;" [disabled]="isSubmitting()" (click)="stopAndPunchOut()">
                  <mat-icon style="font-size:26px;width:26px;height:26px;">stop_circle</mat-icon>
                  <span>{{ isSubmitting() ? 'चेहरा स्कॅन होत आहे...' : 'काम संपवा • Finish' }}</span>
                </button>
              } @else if (attendance()?.hasPunchedOut) {
                <div class="done-shift-msg">
                  <mat-icon>verified</mat-icon>
                  <span>You have completed today's shift ({{ attendance()?.workHours || '0' }} hrs).</span>
                </div>
              }
            </div>

            @if (isTrackingActive() && !isOnBreak() && !reminders.offline()) {
              <div class="tele-strip">
                <div class="tele-box">
                  <small>STATUS</small>
                  <strong [class.txt-red]="activeSession()?.current_zone_status === 'outside' || activeSession()?.gps_state === 'outside'"
                          [class.txt-amber]="activeSession()?.current_zone_status !== 'outside' && activeSession()?.gps_state !== 'outside' && (activeSession()?.current_zone_status === 'checking' || activeSession()?.gps_state === 'checking_location')"
                          [class.txt-green]="activeSession()?.current_zone_status !== 'outside' && activeSession()?.gps_state !== 'outside' && activeSession()?.current_zone_status !== 'checking' && activeSession()?.gps_state !== 'checking_location'">
                    {{ !assignedRoutes().length ? 'WAITING FOR ROUTE' : (activeSession()?.current_zone_status === 'outside' || activeSession()?.gps_state === 'outside') ? 'OUTSIDE ROUTE' : ((activeSession()?.current_zone_status === 'checking' || activeSession()?.gps_state === 'checking_location') ? 'CHECKING LOCATION' : 'INSIDE ROUTE') }}
                  </strong>
                </div>
                <div class="tele-box">
                  <small>AUTO GPS</small>
                  <strong>{{ isPinging() ? 'Sending...' : 'Automatic' }}</strong>
                </div>
                <div class="tele-box">
                  <small>DISTANCE</small>
                  <strong>{{ activeSession()?.last_distance_m ?? 0 }} m</strong>
                </div>
                <div class="tele-box">
                  <small>LAST PING</small>
                  <strong>{{ activeSession()?.last_ping_at ? (activeSession()?.last_ping_at | date:'hh:mm:ss a') : 'Just now' }}</strong>
                </div>
                <div class="tele-box tele-wide">
                  <small>CURRENT LOCATION</small>
                  <strong>{{ activeSession()?.last_address || 'GPS Locked' }}</strong>
                </div>
              </div>
            }
          </section>

          <app-field-workflow-panel #workflowPanel (breakChanged)="onBreakChanged($event)"
            (trackingStarted)="loadStatus()"></app-field-workflow-panel>
          <!-- 2. OUTSIDE-ROUTE REASON ALERT (SHOWN PROMINENTLY WHEN OUTSIDE OR PRE-DECLARING) -->
          @if (isTrackingActive() && assignedRoutes().length) {
            <section class="ft-card reason-card" [class.reason-urgent]="activeSession()?.current_zone_status === 'outside'">
              <div class="card-head">
                <div>
                  <span class="eyebrow">DEVIATION / OUTSIDE-ROUTE REASON</span>
                  <h3>
                    @if (activeSession()?.current_zone_status === 'outside') {
                      🚨 Submit Reason for Leaving Route
                    } @else {
                      📝 Pre-Declare Reason (Going Outside / Shortcut / Break)
                    }
                  </h3>
                </div>
                @if (openExit()?.reason_category) {
                  <span class="submitted-pill">✅ Sent: {{ openExit().reason_category }}</span>
                }
              </div>

              <div class="reason-form-grid">
                <select class="ft-select" [(ngModel)]="reasonCategory">
                  @for (cat of reasonCategories; track cat) {
                    <option [value]="cat">{{ cat }}</option>
                  }
                </select>
                <input
                  type="text"
                  class="ft-input"
                  [(ngModel)]="reasonRemarks"
                  placeholder="Write details (e.g. took bypass shortcut, traffic jam, client stop)..." />
                <button type="button" class="btn-send-reason" [disabled]="isSavingReason()" (click)="submitOutsideReason()">
                  <mat-icon>send</mat-icon>
                  {{ isSavingReason() ? 'Sending...' : 'Submit Reason' }}
                </button>
              </div>
            </section>
          }

          <!-- 3. TWO-COLUMN BODY: ASSIGNED ROUTES MAP + RIDES & SHORTCUTS -->
          <div class="ft-grid">
            <!-- Left Column: Live Map & Assigned Routes -->
            <section class="ft-card map-card">
              <div class="card-head">
                <div>
                  <span class="eyebrow">MY ASSIGNED ROUTES ({{ assignedRoutes().length }})</span>
                  <h3>Live Route Map</h3>
                </div>
                <button type="button" class="btn-mini" (click)="renderEmpMap(true)">
                  <mat-icon>center_focus_strong</mat-icon> Fit Map
                </button>
              </div>

              <div #empMapContainer class="emp-map-box"></div>

              @if (assignedRoutes().length === 0) {
                <div class="empty-note">
                  @if (isTrackingActive()) {
                    GPS सुरू ठेवा • Keep GPS on. Your shift is still open. Contact your supervisor for a route.
                  } @else {
                    No route assigned yet. Contact your supervisor.
                  }
                </div>
              } @else {
                <div class="route-chips">
                  @for (rt of assignedRoutes(); track rt.id) {
                    <span class="rt-chip">
                      <span style="width:12px;height:12px;border:1px solid #0003;border-radius:50%" [style.background]="routeColor(rt.route_name, rt.route_color)"></span>{{ rt.route_name }}
                      <small>({{ rt.route_type === 'path' ? '±' + rt.radius_m + 'm corridor' : rt.radius_m + 'm' }})</small>
                    </span>
                  }
                </div>
              }
            </section>

            <!-- Right Column: Route Shortcuts -->
            <div class="ft-col-stack">
              <!-- Mention Route Shortcuts Card -->
              <section class="ft-card shortcut-card">
                <div class="card-head">
                  <div>
                    <span class="eyebrow">ROUTE SHORTCUTS / ALTERNATE PATHS</span>
                    <h3>Mention Route Shortcut</h3>
                  </div>
                  <button type="button" class="btn-add-sc" (click)="openShortcutModal()">
                    <mat-icon>add_road</mat-icon> + Mention Shortcut
                  </button>
                </div>

                @if (myShortcuts().length === 0) {
                  <div class="empty-note">
                    If any route has a faster shortcut or alternate gali/bypass, tap <b>"+ Mention Shortcut"</b> to inform your Tracker Admin!
                  </div>
                } @else {
                  <div class="sc-list">
                    @for (sc of myShortcuts(); track sc.id) {
                      <div class="sc-item">
                        <div class="sc-top">
                          <div>
                            <strong>🛣️ {{ sc.shortcut_title }}</strong>
                            <small class="d-block">
                              Route: <b>{{ sc.route_name }}</b> • {{ sc.shortcut_reason }}
                              @if (sc.estimated_time_saved_min > 0) { • Saves ~{{ sc.estimated_time_saved_min }}m }
                            </small>
                          </div>
                          <span class="sc-status"
                            [class.st-app]="sc.admin_status === 'approved'"
                            [class.st-rej]="sc.admin_status === 'rejected'">
                            {{ sc.admin_status | uppercase }}
                          </span>
                        </div>
                        @if (sc.description) {
                          <p class="sc-desc">{{ sc.description }}</p>
                        }
                        @if (sc.admin_remarks) {
                          <small class="sc-adm-rem">Admin: {{ sc.admin_remarks }}</small>
                        }
                      </div>
                    }
                  </div>
                }
              </section>
            </div>
          </div>
        }
      </main>

      <!-- Mention Route Shortcut Modal -->
      @if (showShortcutModal()) {
        <div class="modal-bg" (click)="showShortcutModal.set(false)">
          <div class="modal-box" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <h3><mat-icon>add_road</mat-icon> Mention Route Shortcut</h3>
              <button type="button" class="close-x" (click)="showShortcutModal.set(false)"><mat-icon>close</mat-icon></button>
            </div>

            <div class="modal-body">
              <div class="fg">
                <label>For Which Assigned Route?</label>
                <select class="ft-select" [(ngModel)]="scForm.workAreaId">
                  <option value="">-- General / Current Route --</option>
                  @for (rt of assignedRoutes(); track rt.id) {
                    <option [value]="rt.id">{{ rt.route_name }}</option>
                  }
                </select>
              </div>

              <div class="fg">
                <label>Shortcut Name / Landmark *</label>
                <input type="text" class="ft-input" [(ngModel)]="scForm.shortcutTitle" placeholder="e.g. Katraj Bypass Lane / Market Shortcut" />
              </div>

              <div class="fg-2">
                <div class="fg">
                  <label>Reason *</label>
                  <select class="ft-select" [(ngModel)]="scForm.shortcutReason">
                    @for (sr of shortcutReasons; track sr) {
                      <option [value]="sr">{{ sr }}</option>
                    }
                  </select>
                </div>
                <div class="fg">
                  <label>Approx. Time Saved (mins)</label>
                  <input type="number" min="0" max="180" class="ft-input" [(ngModel)]="scForm.estimatedTimeSavedMin" placeholder="10" />
                </div>
              </div>

              <div class="fg">
                <label>Description / Details</label>
                <textarea rows="2" class="ft-input" [(ngModel)]="scForm.description" placeholder="Explain the shortcut path or why you took it..."></textarea>
              </div>

              <div class="sc-map-row">
                <button type="button" class="btn-draw-sc" (click)="openShortcutMapDrawer()">
                  <mat-icon>gesture</mat-icon>
                  {{ scForm.shortcutPath.length >= 2 ? ('✍️ Shortcut Drawn (' + scForm.shortcutPath.length + ' pts)') : '✍️ Draw Shortcut on Map (Optional)' }}
                </button>
              </div>
            </div>

            <div class="modal-foot">
              <button type="button" class="btn-cancel" (click)="showShortcutModal.set(false)">Cancel</button>
              <button type="button" class="btn-save-sc" [disabled]="isSavingShortcut()" (click)="submitShortcut()">
                <mat-icon>send</mat-icon>
                {{ isSavingShortcut() ? 'Submitting...' : 'Send Shortcut to Admin' }}
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Optional Finger-Draw Shortcut Map Modal -->
      @if (showShortcutMapPicker()) {
        <app-route-map-picker-modal
          title="Draw Your Route Shortcut with Finger"
          [initialLat]="lastGpsLat()"
          [initialLng]="lastGpsLng()"
          [initialRadius]="100"
          [initialRouteType]="'path'"
          [initialPathPoints]="scForm.shortcutPath"
          [existingRoutes]="assignedRoutes()"
          (picked)="onShortcutPathPicked($event)"
          (close)="showShortcutMapPicker.set(false)">
        </app-route-map-picker-modal>
      }
    </div>
  `,
  styles: [`
    .ft-shell { min-height: 100vh; background: #f1f5f9; font-family: 'Inter', sans-serif; color: #0f172a; }
    .ft-topbar {
      background: #0f172a; color: #fff; padding: 12px 18px; position: sticky; top: 0; z-index: 300;
      display: flex; justify-content: space-between; align-items: center; gap: 10px;
      box-shadow: 0 4px 16px rgba(15,23,42,0.2);
    }
    .ft-brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .ft-logo {
      width: 40px; height: 40px; border-radius: 11px; flex-shrink: 0;
      background: linear-gradient(135deg, #2563eb, #0ea5e9); display: flex; align-items: center; justify-content: center;
    }
    .ft-brand strong { display: block; font-size: 0.96rem; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ft-brand small { display: block; font-size: 0.72rem; color: #94a3b8; }
    .ft-top-actions { display: flex; align-items: center; gap: 8px; }
    .dev-chip {
      display: inline-flex; align-items: center; gap: 5px; background: rgba(255,255,255,0.1);
      padding: 5px 10px; border-radius: 20px; font-size: 0.72rem; color: #cbd5e1;
    }
    .dev-chip.dev-warn { background: #b45309; color: #fff; }
    .dev-chip mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .btn-top {
      border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08); color: #fff;
      padding: 6px 10px; border-radius: 9px; display: inline-flex; align-items: center; gap: 5px;
      cursor: pointer; font-size: 0.78rem; font-weight: 600;
    }
    .btn-top mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .btn-logout { background: rgba(239,68,68,0.2); border-color: rgba(248,113,113,0.4); color: #fecaca; }

    .ft-main { max-width: 1180px; margin: 0 auto; padding: 16px; display: flex; flex-direction: column; gap: 16px; }
    .ft-loading { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 60px 20px; color: #64748b; }

    .ft-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 18px; box-shadow: 0 2px 10px rgba(15,23,42,0.04); }
    .eyebrow { font-size: 0.68rem; font-weight: 800; letter-spacing: 0.06em; color: #64748b; display: block; }
    .card-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
    .card-head h3 { margin: 2px 0 0; font-size: 1rem; font-weight: 800; }

    .hero-card { border-width: 2px; border-color: #cbd5e1; }
    .hero-card.hero-inside { border-color: #22c55e; background: linear-gradient(180deg, #f0fdf4 0%, #ffffff 42%); }
    .hero-card.hero-outside { border-color: #ef4444; background: linear-gradient(180deg, #fef2f2 0%, #ffffff 42%); }
    .hero-top { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }
    .hero-top h1 { margin: 4px 0 0; font-size: 1.32rem; font-weight: 800; }
    .punch-times-pill {
      display: flex; align-items: center; gap: 14px; background: #fff; border: 1px solid #e2e8f0;
      padding: 8px 14px; border-radius: 12px;
    }
    .punch-times-pill small { display: block; font-size: 0.65rem; font-weight: 800; color: #64748b; }
    .punch-times-pill strong { font-size: 0.92rem; font-weight: 800; color: #0f172a; }
    .punch-times-pill .divider { width: 1px; height: 26px; background: #e2e8f0; }

    .route-pick-row { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap; }
    .route-pick-row label { font-size: 0.8rem; font-weight: 700; color: #334155; }

    .hero-actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .btn-punch-in {
      border: none; background: linear-gradient(135deg, #16a34a, #059669); color: #fff;
      padding: 13px 22px; border-radius: 13px; font-weight: 800; font-size: 0.95rem;
      display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
      box-shadow: 0 8px 22px rgba(22,163,74,0.3);
    }
    .btn-punch-out {
      border: none; background: #dc2626; color: #fff; padding: 12px 18px; border-radius: 12px;
      font-weight: 700; font-size: 0.88rem; display: inline-flex; align-items: center; gap: 7px; cursor: pointer;
    }
    .btn-ping {
      border: 1px solid #2563eb; background: #eff6ff; color: #1d4ed8; padding: 11px 16px; border-radius: 12px;
      font-weight: 700; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
    }
    .btn-shortcut-quick {
      border: 1px solid #d97706; background: #fffbeb; color: #b45309; padding: 11px 16px; border-radius: 12px;
      font-weight: 700; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
    }
    .done-shift-msg { display: flex; align-items: center; gap: 8px; color: #047857; font-weight: 700; font-size: 0.9rem; }

    .tele-strip {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px;
      margin-top: 14px; padding-top: 14px; border-top: 1px solid #e2e8f0;
    }
    .tele-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 11px; padding: 9px 11px; }
    .tele-box.tele-wide { grid-column: span 2; }
    .tele-box small { display: block; font-size: 0.65rem; font-weight: 800; color: #64748b; }
    .tele-box strong { font-size: 0.84rem; font-weight: 700; }
    .txt-green { color: #15803d; }
    .txt-amber { color: #b45309; }
    .txt-red { color: #dc2626; }

    .reason-card.reason-urgent { border: 2px solid #f87171; background: #fff5f5; }
    .reason-form-grid { display: grid; grid-template-columns: 220px 1fr auto; gap: 10px; }
    .ft-select, .ft-input {
      width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1;
      border-radius: 10px; font-size: 0.84rem; background: #fff; outline: none;
    }
    .btn-send-reason {
      border: none; background: #4f46e5; color: #fff; padding: 10px 16px; border-radius: 10px;
      font-weight: 700; font-size: 0.84rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; white-space: nowrap;
    }
    .submitted-pill { background: #dcfce7; color: #166534; padding: 4px 10px; border-radius: 20px; font-size: 0.74rem; font-weight: 700; }

    .ft-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 16px; align-items: start; }
    .ft-col-stack { display: flex; flex-direction: column; gap: 16px; }
    .emp-map-box { width: 100%; height: 340px; border-radius: 13px; border: 1px solid #cbd5e1; overflow: hidden; }
    .btn-mini {
      border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; padding: 5px 10px; border-radius: 8px;
      font-size: 0.76rem; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; cursor: pointer;
    }
    .btn-mini mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .route-chips { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 10px; }
    .rt-chip { background: #f1f5f9; border: 1px solid #e2e8f0; padding: 4px 10px; border-radius: 20px; font-size: 0.76rem; font-weight: 700; }
    .rt-chip small { color: #64748b; font-weight: 500; }
    .empty-note { background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 11px; padding: 14px; font-size: 0.82rem; color: #64748b; text-align: center; }

    .ride-list, .sc-list { display: flex; flex-direction: column; gap: 10px; }
    .ride-item { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; background: #f8fafc; }
    .ride-item.ride-done { border-color: #86efac; background: #f0fdf4; }
    .ride-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .ride-top small { color: #64748b; font-size: 0.75rem; }
    .prog-chip { background: #eef2ff; color: #3730a3; padding: 3px 9px; border-radius: 20px; font-size: 0.74rem; font-weight: 800; }
    .prog-bar { height: 7px; background: #e2e8f0; border-radius: 10px; overflow: hidden; margin: 8px 0; }
    .prog-fill { height: 100%; background: linear-gradient(90deg, #10b981, #2563eb); }
    .btn-ride-start { border: none; background: #2563eb; color: #fff; padding: 7px 13px; border-radius: 9px; font-size: 0.8rem; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .btn-ride-done { border: none; background: #16a34a; color: #fff; padding: 7px 13px; border-radius: 9px; font-size: 0.8rem; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .all-done-txt { color: #15803d; font-size: 0.8rem; font-weight: 700; }

    .btn-add-sc {
      border: none; background: #d97706; color: #fff; padding: 7px 12px; border-radius: 9px;
      font-size: 0.78rem; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
    }
    .btn-add-sc mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .sc-item { border: 1px solid #e2e8f0; border-radius: 12px; padding: 11px 12px; background: #fffbeb; }
    .sc-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .sc-top small { color: #64748b; font-size: 0.75rem; }
    .sc-status { background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 20px; font-size: 0.68rem; font-weight: 800; }
    .sc-status.st-app { background: #dcfce7; color: #166534; }
    .sc-status.st-rej { background: #fee2e2; color: #b91c1c; }
    .sc-desc { margin: 5px 0 0; font-size: 0.8rem; color: #334155; }
    .sc-adm-rem { display: block; margin-top: 4px; color: #4338ca; font-weight: 600; font-size: 0.74rem; }

    .modal-bg { position: fixed; inset: 0; background: rgba(15,23,42,0.7); z-index: 9000; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .modal-box { background: #fff; width: 100%; max-width: 520px; border-radius: 18px; overflow: hidden; box-shadow: 0 24px 60px rgba(15,23,42,0.35); }
    .modal-head { padding: 14px 18px; background: #fffbeb; border-bottom: 1px solid #fde68a; display: flex; justify-content: space-between; align-items: center; }
    .modal-head h3 { margin: 0; font-size: 1rem; font-weight: 800; display: flex; align-items: center; gap: 7px; color: #92400e; }
    .close-x { border: none; background: #fef3c7; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .modal-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; }
    .fg { display: flex; flex-direction: column; gap: 5px; }
    .fg label { font-size: 0.78rem; font-weight: 700; color: #334155; }
    .fg-2 { display: grid; grid-template-columns: 1fr 140px; gap: 10px; }
    .btn-draw-sc {
      width: 100%; border: 1.5px dashed #059669; background: #ecfdf5; color: #047857; padding: 10px 12px;
      border-radius: 10px; font-weight: 700; font-size: 0.82rem; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;
    }
    .modal-foot { padding: 12px 18px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; justify-content: flex-end; gap: 8px; }
    .btn-cancel { border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 9px 14px; border-radius: 10px; font-weight: 600; cursor: pointer; }
    .btn-save-sc { border: none; background: #d97706; color: #fff; padding: 9px 16px; border-radius: 10px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }

    .ft-shell { min-height: 100dvh; overflow-wrap: anywhere; }
    .ft-brand > div, .ft-card, .ft-col-stack, .ft-grid > *, .ft-main > *, .ft-select,
    .ft-input, .hero-actions > *, .shift-actions > *, .tele-box { min-width: 0; }
    .ft-brand small { text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
    .ft-top-actions, mat-icon { flex-shrink: 0; }
    .btn-top, .btn-mini, .btn-send-reason, .ft-select, .ft-input, .modal-foot button { min-height: 46px; }
    .btn-top { min-width: 46px; justify-content: center; }
    .btn-top mat-icon { font-size: 22px; width: 22px; height: 22px; }
    .shift-actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
    .hero-actions { flex-wrap: nowrap; }
    .btn-punch-in { background:#047857; box-shadow:none; }
    .btn-punch-out { background:#be3030; }
    button:disabled { opacity:.65; }
    .load-error { display:grid; gap:14px; justify-items:center; text-align:center; }
    .offline-alert,.reminder-settings { display:flex; gap:10px; align-items:center; flex-wrap:wrap;
      background:#fff2e0; border:1px solid #d97706; border-radius:14px; color:#78350f; padding:12px; text-align:left; }
    .offline-alert div { flex:1 1 180px; }
    .offline-alert span { display:block; font-size:.9rem; }
    .offline-alert button { min-height:48px; background:#873c08; color:white; padding:8px 16px; border:none; border-radius:12px; font-weight:700; }
    .reminder-settings { font-weight:700; cursor:pointer; }
    .modal-box { max-height:100%; overflow:auto; overscroll-behavior:contain; }
    .modal-bg { padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom)); }
    .modal-foot { flex-wrap:wrap; }
    .close-x { flex:none; width:44px; height:44px; }
    .btn-send-reason { white-space:normal; justify-content:center; }
    @media (max-width: 600px) {
      .ft-topbar { padding:8px 10px; gap:6px; }
      .ft-top-actions { gap:6px; }
      .dev-chip:not(.dev-warn) { display:none; }
      .ft-main { padding:10px; gap:12px; }
      .ft-card { padding:13px; border-radius:15px; }
      .hero-top { gap:9px; }
      .hero-top h1 { font-size:1.2rem !important; line-height:1.4; }
      .punch-times-pill { width:100%; justify-content:space-around; gap:8px; padding:7px; text-align:center; }
      .punch-times-pill small, .tele-box small { font-size:.74rem; }
      .tele-strip { grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }
      .tele-box { padding:8px; }
      .tele-strip .tele-box.tele-wide { grid-column:1/-1; }
      .emp-map-box { height:clamp(220px,44vh,330px); }
      .modal-body,.modal-foot,.modal-head { padding:12px; }
      .offline-alert button { width:100%; }
    }
    @media (max-width:360px) { .ft-logo {display:none} .ft-card {padding:10px} }
    @media (max-height:460px) { .ft-topbar {position:static} }
    @media (max-width: 900px) {
      .ft-grid { grid-template-columns: 1fr; }
      .reason-form-grid { grid-template-columns: 1fr; }
      .tele-box.tele-wide { grid-column: span 1; }
      .fg-2 { grid-template-columns: 1fr; }
      .hide-xs { display: none; }
    }
  `]
})
export class FieldEmployeeTrackerComponent implements OnInit, OnDestroy {
  @ViewChild('empMapContainer') empMapContainer?: ElementRef<HTMLDivElement>;

  private authService = inject(AuthService);
  private trackingService = inject(WorkAreaTrackingService);
  private cameraDialog = inject(LiveCamera);
  private faceService = inject(FaceRecognitionService);
  private snackBar = inject(MatSnackBar);
  private router = inject(Router);

  readonly currentDevice: DeviceIdentity = this.trackingService.getDeviceIdentity();
  readonly reasonCategories = REASON_CATEGORIES;
  readonly shortcutReasons = SHORTCUT_REASONS;

  isLoading = signal(true);
  isSubmitting = signal(false);
  isPinging = signal(false);
  isSavingReason = signal(false);
  isSavingShortcut = signal(false);
  rideBusyId = signal<string | null>(null);

  empProfile = signal<any>(null);
  attendance = signal<any>(null);
  private intervalMs = 25000;
  reasonDue = signal(false);
  readonly routeColor = routeColor;
  assignedRoutes = signal<AssignedWorkAreaRoute[]>([]);
  private displayedRevision = 0;
  activeSession = signal<any>(null);
  openExit = signal<any>(null);
  todayRideSchedules = signal<any[]>([]);
  myShortcuts = signal<any[]>([]);

  selectedRouteId = signal<string>('ALL');
  reasonCategory = REASON_CATEGORIES[0];
  reasonRemarks = '';

  showShortcutModal = signal(false);
  showShortcutMapPicker = signal(false);
  scForm = {
    workAreaId: '',
    shortcutTitle: '',
    shortcutReason: SHORTCUT_REASONS[0],
    description: '',
    estimatedTimeSavedMin: 10,
    shortcutPath: [] as RoutePathPoint[]
  };

  lastGpsLat = signal<number | null>(null);
  lastGpsLng = signal<number | null>(null);
  readonly reminders = inject(ShiftReminders);
  Number = Number;

  isTrackingActive = computed(() => Boolean(this.activeSession() && this.activeSession().status === 'active'));
  currentUserName = computed(() => {
    const u = this.authService.getCurrentUser()();
    return u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() : 'Field Employee';
  });

  private empMap: L.Map | null = null;
  private empLayerGroup: L.LayerGroup | null = null;
  private pingTimer?: number;
  private pingStartedAt = 0;

  private wakeLock: any = null;
  isOnBreak = signal(false);

  private syncNativeLocationService(active: boolean, resumed = false): void {
    try {
      const bridge = (window as any)?.AndroidLocationTracker;
      if (!bridge) return;
      if (active) {
        const token = this.authService.getToken() || '';
        if (!token) return;
        const session = this.activeSession();
        if (this.reminders.native && session?.id) {
          this.reminders.native.startShift(token, environment.apiBaseUrl, this.currentDevice.deviceId,
            this.currentDevice.deviceName || 'Android Mobile', String(session.id),
            resumed ? Date.now() : Date.parse(session.last_ping_at || session.started_at) || Date.now());
          return;
        }
        bridge.startTracking(
          token,
          environment.apiBaseUrl,
          this.currentDevice?.deviceId || '',
          this.currentDevice?.deviceName || 'Android Mobile'
        );
      } else {
        bridge.stopTracking();
      }
    } catch {}
  }

  private autoResuming = false;
  private async tryAutoResumeTracking(): Promise<void> {
    if (this.autoResuming || this.isTrackingActive() || this.isOnBreak()) return;
    if (!this.attendance()?.hasPunchedIn || this.attendance()?.hasPunchedOut) return;
    if ((this.assignedRoutes() || []).length === 0) return;

    this.autoResuming = true;
    try {
      const coords = await this.getGpsWithFallback(false);
      if (this.isOnBreak() || this.isTrackingActive() || this.attendance()?.hasPunchedOut) {
        this.autoResuming = false;
        return;
      }
      this.trackingService.startTracking({
        workAreaId: this.selectedRouteId() || 'ALL',
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        address: coords.address,
        deviceId: this.currentDevice.deviceId,
        deviceName: this.currentDevice.deviceName,
        devicePlatform: this.currentDevice.devicePlatform,
        userAgent: this.currentDevice.userAgent
      }).subscribe({
        next: (r) => {
          this.autoResuming = false;
          if (r?.success && r.data?.session && !this.isOnBreak()) {
            this.activeSession.set(r.data.session);
            if (this.attendance()?.integrityState==='tracking_pending') this.attendance.update(a=>({...a,integrityState:'active'}));
            this.startPingLoop();
            this.syncNativeLocationService(true);
            this.renderEmpMap(false);
          }
        },
        error: () => { this.autoResuming = false; }
      });
    } catch {
      this.autoResuming = false;
    }
  }

  onBreakChanged(onBreak: boolean): void {
    if (this.isOnBreak() === onBreak) return;
    this.isOnBreak.set(Boolean(onBreak));
    if (onBreak) {
      this.stopPingLoop();
      this.syncNativeLocationService(false);
    } else if (this.isTrackingActive()) {
      // Break time is not an outage. Give GPS a fresh five-minute window.
      this.startPingLoop(true);
      this.syncNativeLocationService(true, true);
      this.sendLivePing(false);
    } else if (this.attendance()?.hasPunchedIn && !this.attendance()?.hasPunchedOut) {
      this.tryAutoResumeTracking();
    }
  }

  private onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      this.checkDeviceSecurity();
      if (this.isTrackingActive() && !this.isOnBreak()) {
        this.reminders.check();
        this.startPingLoop();
        this.syncNativeLocationService(true);
        this.sendLivePing(false);
      } else if (this.attendance()?.hasPunchedIn && !this.attendance()?.hasPunchedOut) {
        this.loadStatus();
      }
    }
  };

  ngOnInit(): void {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.checkDeviceSecurity();
    window.addEventListener('online', this.onReconnect);

    this.loadStatus();
  }

  private onReconnect = () => {
    if (this.isTrackingActive() && !this.isOnBreak()) void this.sendLivePing(false);
    else if (!this.empProfile()) this.loadStatus();
  };

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('online', this.onReconnect);
    this.mapObserver?.disconnect();
    this.stopPingLoop();
    if (this.empMap) {
      this.empMap.remove();
      this.empMap = null;
    }
  }

  loadStatus(): void {
    if (!this.empProfile()) this.isLoading.set(true);
    this.trackingService.getMyStatus().subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res?.success && res.data) {
          const policy = res.data.integrityPolicy;
          if (policy) {
            this.intervalMs = policy.pingSeconds*1000;
            this.reminders.configure(policy);
          }
          this.empProfile.set(res.data.employee || null);
          this.reasonDue.set(!!res.data.openExit && !res.data.openExit.reason_category &&
            Date.now()-Date.parse(res.data.openExit.exit_time)>=(policy?.reason || 15)*60000);
          this.flushOfflinePings();
          this.attendance.set(res.data.attendance || null);
          const routes = res.data.assignedRoutes || [];
          const revision = Number(res.data.activeSession?.route_revision || 0);
          if (this.activeSession()?.id && this.activeSession().id === res.data.activeSession?.id && revision !== this.displayedRevision) {
            const codes = routes.map((r: AssignedWorkAreaRoute) => r.route_name).join(', ');
            this.snackBar.open(codes ? 'मार्ग बदलला • Routes updated: ' + codes : 'मार्गाची प्रतीक्षा • Waiting for route', 'OK', {duration:6500});
            navigator.vibrate?.(150);
          }
          this.displayedRevision = revision;
          this.assignedRoutes.set(routes);
          if (routes.length === 1) {
            this.selectedRouteId.set(routes[0].id);
          } else {
            this.selectedRouteId.set('ALL');
          }
          this.activeSession.set(res.data.activeSession || null);
          this.isOnBreak.set(res.data.activeSession?.gps_state === 'authorized_break');
          this.openExit.set(res.data.openExit || null);
          this.todayRideSchedules.set(res.data.todayRideSchedules || []);
          this.myShortcuts.set(res.data.myShortcuts || []);

          if (!res.data.activeSession) {
            this.lastGpsLat.set(null);
            this.lastGpsLng.set(null);
          }
          if (res.data.activeSession?.last_lat && res.data.activeSession?.last_lng) {
            this.lastGpsLat.set(Number(res.data.activeSession.last_lat));
            this.lastGpsLng.set(Number(res.data.activeSession.last_lng));
          }

          if (this.isTrackingActive() && !this.isOnBreak()) {
            this.startPingLoop();
            this.syncNativeLocationService(true);
          } else if (this.attendance()?.hasPunchedIn && !this.attendance()?.hasPunchedOut && !this.isOnBreak()) {
            // Never force employee to tap "Resume" manually — auto-resume tracking!
            this.tryAutoResumeTracking();
          } else {
            this.stopPingLoop();
            this.syncNativeLocationService(false);
          }

          setTimeout(() => {
            this.initEmpMapIfReady();
            this.renderEmpMap(true);
          }, 120);
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        this.snackBar.open(err?.error?.message || 'Unable to load field tracker status.', 'OK', { duration: 3500 });
      }
    });
  }

  @ViewChild('workflowPanel') workflowPanelRef?: FieldWorkflowPanelComponent;

  locationWarning = signal<{ title: string; message: string; distanceM?: number; allowedRadiusM?: number } | null>(null);
  securityWarning = signal<string | null>(null);

  checkDeviceSecurity(): boolean {
    try {
      const bridge = (window as any)?.AndroidLocationTracker;
      if (!bridge || typeof bridge.getSecurityStatus !== 'function') {
        this.securityWarning.set(null);
        return true;
      }
      const raw = bridge.getSecurityStatus();
      const s = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (s?.devOptionsEnabled || s?.usbDebuggingEnabled || s?.debuggerAttached) {
        const msg = 'कृपया फोनमधील "Developer Options" आणि "USB Debugging" बंद करा, मगच हजेरी व ट्रॅकिंग सुरू होईल. (Please turn OFF Developer Options in phone Settings to continue.)';
        this.securityWarning.set(msg);
        return false;
      }
      if (s?.isRooted) {
        this.securityWarning.set('Rooted device detected! For security reasons, attendance cannot be marked on this phone.');
        return false;
      }
      this.securityWarning.set(null);
      return true;
    } catch {
      return true;
    }
  }

  openPhoneSecuritySettings(): void {
    try {
      const bridge = (window as any)?.AndroidLocationTracker;
      bridge?.openDeveloperSettings?.();
    } catch {}
  }
  openFaceRegistrationRequest(): void {
    this.workflowPanelRef?.openEnrollModal();
  }

  async punchInAndTrack(): Promise<void> {
    this.locationWarning.set(null);
    if (!this.checkDeviceSecurity()) {
      this.snackBar.open('Please turn OFF Developer Options in Settings first.', 'Settings', { duration: 6000 })
        .onAction().subscribe(() => this.openPhoneSecuritySettings());
      return;
    }
    // Immediately warn if employee's face is NOT registered yet — do NOT waste time asking to blink!
    if (this.empProfile()?.hasRegisteredFace === false) {
      const pending = this.empProfile()?.faceRequestStatus === 'pending';
      this.snackBar.open(
        pending
          ? 'Your face registration is pending Admin approval. Please wait or ask Admin to approve.'
          : 'तुमचा चेहरा अजून Register केलेला नाही! कृपया Request Face Registration करा किंवा Admin/Supervisor ला सांगा.',
        'Register',
        { duration: 6000 }
      ).onAction().subscribe(() => this.openFaceRegistrationRequest());
      return;
    }

    await this.scanShift('in');
  }

  async stopAndPunchOut(): Promise<void> {
    await this.scanShift('out');
  }

  private async scanShift(purpose: 'in' | 'out') {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    const gps = () => this.faceService.getCurrentPosition(true, false).catch(() => null);
    let position = gps();
    try {
      const saved = await this.cameraDialog.open({
        purpose, language: localStorage.getItem('scan-language') ? undefined : this.workflowPanelRef?.lang(),
        submit: async ({ proof, photoDataUrl }) => {
          const coords = await position;
          if (!coords) {
            position = gps();
            throw new Error('Please turn on GPS.');
          }
          const payload = { ...this.currentDevice, ...coords, proof, facePhoto: photoDataUrl };
          if (purpose === 'in') {
            const res = await firstValueFrom(this.trackingService.punchInAndStartTracking({
              ...payload, ...coords, workAreaId: this.selectedRouteId() || 'ALL'
            }));
            if (res?.success !== true || res.blocked) {
              position = gps();
              throw new Error(res?.message || 'Go to your work location.');
            }
          } else {
            await this.offlineQueue.flush();
            const res = await firstValueFrom(this.trackingService.stopTrackingAndPunchOut(payload)).catch(error => {
              position = gps();
              throw error;
            });
            if (!res?.data?.justPunchedOut) throw new Error('Check your attendance.');
            this.stopPingLoop();
            this.syncNativeLocationService(false);
          }
        }
      });
      if (saved) {
        this.faceService.playSuccessBeep();
        navigator.vibrate?.(100);
        this.snackBar.open(purpose === 'in' ? '✓ हजेरी नोंदवली • Check-in recorded' : '✓ काम संपले • Checked out', 'OK', { duration: 4500 });
        this.loadStatus();
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private async acquireWakeLock(): Promise<void> {
    try {
      if ('wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await (navigator as any).wakeLock.request('screen');
        this.wakeLock?.addEventListener?.('release', () => {
          this.wakeLock = null;
        });
      }
    } catch {
      // WakeLock optional (unsupported or battery saver)
    }
  }

  private releaseWakeLock(): void {
    try {
      this.wakeLock?.release?.();
    } catch {
      // ignore
    }
    this.wakeLock = null;
  }

  private startPingLoop(resumed = false): void {
    const session = this.activeSession();
    if (!session || this.isOnBreak()) return;
    this.reminders.start(String(session.id), resumed ? new Date().toISOString() : session.last_ping_at || session.started_at);
    if (!this.reminders.native) void this.acquireWakeLock();
    if (this.pingTimer) return;
    if (!resumed && Date.now() - (Date.parse(session.last_ping_at) || 0) > this.intervalMs) void this.sendLivePing();
    // One GPS request per tick. Android takes over when the screen sleeps.
    this.pingTimer = window.setInterval(() => {
      if (document.hidden && this.reminders.native) return;
      void this.sendLivePing();
    }, this.intervalMs);
  }

  private stopPingLoop(): void {
    this.reminders.stop();
    window.clearInterval(this.pingTimer);
    this.pingTimer = undefined;
    this.pingStartedAt = 0;
    this.isPinging.set(false);
    this.releaseWakeLock();
  }

  private getGpsWithFallback(forceRefresh: boolean): Promise<{ latitude: number; longitude: number; accuracy: number; address?: string }> {
    return this.faceService.getCurrentPosition(forceRefresh, false).catch(() => {
      return new Promise((resolve, reject) => {
        if (!('geolocation' in navigator)) {
          reject(new Error('Geolocation unavailable'));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (!Number.isFinite(pos.coords.accuracy) || pos.coords.accuracy < 0) {
              reject(new Error('Wait for a valid GPS accuracy reading.'));
              return;
            }
            resolve({
              latitude: Number(pos.coords.latitude.toFixed(6)),
              longitude: Number(pos.coords.longitude.toFixed(6)),
              accuracy: Math.ceil(pos.coords.accuracy)
            });
          },
          (err) => reject(err),
          { enableHighAccuracy: true, timeout: 8000, maximumAge: forceRefresh ? 0 : 5000 }
        );
      });
    });
  }

  async sendLivePing(manual = false): Promise<void> {
    const sessionId = this.activeSession()?.id;
    if (!sessionId || !this.isTrackingActive() || this.isOnBreak()) return;
    if (this.isPinging() && Date.now() - this.pingStartedAt < 30000) return;
    const started = this.pingStartedAt = Date.now();
    const current = () => this.pingStartedAt === started && this.activeSession()?.id === sessionId && !this.isOnBreak();
    this.isPinging.set(true);
    try {
      const pos = await this.getGpsWithFallback(true);
      if (!current()) return;
      const ping = { ...pos, sessionId, recordedAt:new Date().toISOString(), deviceId: this.currentDevice.deviceId, deviceName: this.currentDevice.deviceName };
      const res = await firstValueFrom(this.trackingService.recordPing(ping)).catch(err => {
        if (current() && (!err.status || err.status>=500 || err.status===429)) this.queueOfflinePing(ping);
        throw err;
      });
      if (!current()) return;
      if (res?.data?.stopped || res?.data?.trackingActive === false) {
        this.stopPingLoop();
        this.syncNativeLocationService(false);
        this.activeSession.set(null);
        this.loadStatus();
        return;
      }
      if (res?.success && res.data?.trackingActive && res.data.session?.id === sessionId) {
        if (Number(res.data.session.route_revision || 0) !== this.displayedRevision || res.data.routesChanged) {
          // Refresh geometry only after a change. Keep the old revision until the fetch succeeds.
          this.loadStatus();
          if (res.data.routesChanged) return;
        }
        this.reminders.confirmed(String(sessionId));
        this.lastGpsLat.set(pos.latitude);
        this.lastGpsLng.set(pos.longitude);
        this.activeSession.set(res.data.session);
        this.reasonDue.set(!!res.data.promptReason);
        if (res.data.openExit !== undefined) this.openExit.set(res.data.openExit);
        this.flushOfflinePings();
        this.renderEmpMap(false);
        if (manual) this.snackBar.open('Live GPS updated!', 'OK', { duration: 2000 });
      }
    } catch {
      if (manual && current()) this.snackBar.open('Turn on GPS and internet and try again.', 'OK', { duration: 3500 });
    } finally {
      if (this.pingStartedAt === started) this.isPinging.set(false);
    }
  }

  readonly offlineQueue = inject(OfflineGpsQueueService);

  private queueOfflinePing(ping: any): void {
    this.offlineQueue.enqueue(ping);
  }

  private flushOfflinePings(): void {
    this.offlineQueue.flush();
  }

  submitOutsideReason(): void {
    this.isSavingReason.set(true);
    this.trackingService
      .submitReason({
        exitId: this.openExit()?.id,
        reasonCategory: this.reasonCategory,
        reasonRemarks: this.reasonRemarks.trim()
      })
      .subscribe({
        next: (res) => {
          this.isSavingReason.set(false);
          this.reasonRemarks = '';
          this.snackBar.open(res?.message || 'Reason submitted to Tracker Admin!', 'OK', { duration: 3000 });
          this.loadStatus();
        },
        error: (err) => {
          this.isSavingReason.set(false);
          this.snackBar.open(err?.error?.message || 'Failed to submit reason.', 'OK', { duration: 3500 });
        }
      });
  }

  async startRide(sc: any): Promise<void> {
    this.rideBusyId.set(sc.id);
    let coords: any = {};
    try {
      const pos = await this.faceService.getCurrentPosition(false);
      coords = { latitude: pos.latitude, longitude: pos.longitude, address: pos.address };
    } catch { /* optional */ }

    this.trackingService.startRide({ scheduleId: sc.id, ...coords }).subscribe({
      next: (res) => {
        this.rideBusyId.set(null);
        this.snackBar.open(res?.message || 'Ride started!', 'OK', { duration: 2500 });
        this.loadStatus();
      },
      error: (err) => {
        this.rideBusyId.set(null);
        this.snackBar.open(err?.error?.message || 'Could not start ride.', 'OK', { duration: 3000 });
      }
    });
  }

  async completeRide(sc: any): Promise<void> {
    this.rideBusyId.set(sc.id);
    let coords: any = {};
    try {
      const pos = await this.faceService.getCurrentPosition(false);
      coords = { latitude: pos.latitude, longitude: pos.longitude, address: pos.address };
    } catch { /* optional */ }

    this.trackingService.completeRide({ scheduleId: sc.id, rideLogId: sc.active_ride?.id, ...coords }).subscribe({
      next: (res) => {
        this.rideBusyId.set(null);
        this.snackBar.open(res?.message || 'Ride completed!', 'OK', { duration: 2500 });
        this.loadStatus();
      },
      error: (err) => {
        this.rideBusyId.set(null);
        this.snackBar.open(err?.error?.message || 'Could not complete ride.', 'OK', { duration: 3000 });
      }
    });
  }

  openShortcutModal(): void {
    this.scForm = {
      workAreaId: this.assignedRoutes()[0]?.id || '',
      shortcutTitle: '',
      shortcutReason: SHORTCUT_REASONS[0],
      description: '',
      estimatedTimeSavedMin: 10,
      shortcutPath: []
    };
    this.showShortcutModal.set(true);
  }

  openShortcutMapDrawer(): void {
    this.showShortcutMapPicker.set(true);
  }

  onShortcutPathPicked(loc: MapPickedLocation): void {
    this.scForm.shortcutPath = loc.pathPoints || [];
    if (!this.scForm.shortcutTitle && loc.suggestedName) {
      this.scForm.shortcutTitle = `${loc.suggestedName} Shortcut`;
    }
    this.showShortcutMapPicker.set(false);
  }

  async submitShortcut(): Promise<void> {
    if (!this.scForm.shortcutTitle.trim()) {
      this.snackBar.open('Please enter a Shortcut Name / Landmark.', 'OK', { duration: 3000 });
      return;
    }
    this.isSavingShortcut.set(true);
    let lat = this.lastGpsLat() ?? undefined;
    let lng = this.lastGpsLng() ?? undefined;
    let address: string | undefined = this.activeSession()?.last_address || undefined;

    if (lat == null || lng == null) {
      try {
        const pos = await this.faceService.getCurrentPosition(false);
        lat = pos.latitude;
        lng = pos.longitude;
        address = pos.address;
      } catch { /* optional */ }
    }

    this.trackingService
      .submitShortcut({
        workAreaId: this.scForm.workAreaId || null,
        shortcutTitle: this.scForm.shortcutTitle.trim(),
        shortcutReason: this.scForm.shortcutReason,
        description: this.scForm.description.trim(),
        estimatedTimeSavedMin: Number(this.scForm.estimatedTimeSavedMin) || 0,
        latitude: lat,
        longitude: lng,
        address,
        shortcutPath: this.scForm.shortcutPath
      })
      .subscribe({
        next: (res) => {
          this.isSavingShortcut.set(false);
          this.showShortcutModal.set(false);
          this.snackBar.open(res?.message || 'Route shortcut sent to Tracker Admin!', 'OK', { duration: 3000 });
          this.loadStatus();
        },
        error: (err) => {
          this.isSavingShortcut.set(false);
          this.snackBar.open(err?.error?.message || 'Failed to submit shortcut.', 'OK', { duration: 3500 });
        }
      });
  }

  private mapObserver?: IntersectionObserver;
  private positionMarker?: L.CircleMarker;
  private lastRoutes?: AssignedWorkAreaRoute[];

  private initEmpMapIfReady(): void {
    if (this.empMap || !this.empMapContainer?.nativeElement || this.mapObserver) return;
    if (typeof IntersectionObserver === 'undefined') {
      this.createMap();
      return;
    }
    this.mapObserver = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      this.mapObserver?.disconnect();
      this.createMap();
      this.renderEmpMap(true);
    }, { rootMargin: '180px' });
    this.mapObserver.observe(this.empMapContainer.nativeElement);
  }

  private createMap(): void {
    if (this.empMap || !this.empMapContainer?.nativeElement) return;
    this.empMap = L.map(this.empMapContainer.nativeElement, {
      center: [18.5204, 73.8567],
      zoom: 13,
      zoomControl: true
    });
    addRouteTiles(this.empMap);
    this.empLayerGroup = L.layerGroup().addTo(this.empMap);
    setTimeout(() => this.empMap?.invalidateSize(), 150);
  }

  renderEmpMap(fitBounds = false): void {
    if (!this.empMap || !this.empLayerGroup) return;
    const routes = this.assignedRoutes();
    const redraw = this.lastRoutes !== routes;
    const bounds = L.latLngBounds([]);
    if (redraw || fitBounds) {
      this.empLayerGroup.clearLayers();
      for (const rt of routes) drawRoute(this.empLayerGroup, rt, bounds);
      this.lastRoutes = routes;
    }

    const lat = this.lastGpsLat(), lng = this.lastGpsLng();
    if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
      bounds.extend([lat, lng]);
      const fillColor = this.activeSession()?.current_zone_status === 'outside' ? '#dc2626' : '#16a34a';
      if (!this.positionMarker) {
        this.positionMarker = L.circleMarker([lat, lng], {
          radius: 9, color: '#fff', weight: 3, fillColor, fillOpacity: 1
        }).addTo(this.empMap).bindTooltip('You', { permanent: true, direction: 'right' });
      } else {
        this.positionMarker.setLatLng([lat, lng]).setStyle({ fillColor }).bringToFront();
      }
    } else {
      this.positionMarker?.remove();
      this.positionMarker = undefined;
    }

    if (fitBounds && bounds.isValid()) {
      this.empMap.fitBounds(bounds, { padding: [58, 58], maxZoom: 18 });
    }
  }

  readonly photoBusy = signal(false);

  async onWorkPhotoSelected(event: Event, photoType: 'before_work' | 'after_work'): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.photoBusy()) return;
    this.photoBusy.set(true);
    try {
      const [photo, coords] = await Promise.all([
        prepareWorkPhoto(file), this.faceService.getCurrentPosition(true).catch(() => undefined)
      ]);
      await firstValueFrom(this.trackingService.uploadWorkPhoto(photoType, photo, coords || {}));
      this.snackBar.open(coords ? 'Work photo and location uploaded' : 'Photo uploaded without GPS', 'OK', { duration: 3000 });
    } catch (err: any) {
      this.snackBar.open(err?.error?.message || 'Could not upload photo. Try again.', 'OK', { duration: 3500 });
    } finally {
      this.photoBusy.set(false);
    }
  }

  logout(): void {
    this.stopPingLoop();
    this.authService.logout();
    this.router.navigateByUrl('/auth/field-login');
  }
}
