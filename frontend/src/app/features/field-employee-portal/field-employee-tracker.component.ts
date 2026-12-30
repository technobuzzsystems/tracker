import {
  Component,
  OnInit,
  OnDestroy,
  AfterViewInit,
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
import { Capacitor, registerPlugin } from '@capacitor/core';

const BackgroundGeolocation = registerPlugin<any>('BackgroundGeolocation');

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
          <button type="button" class="btn-top" (click)="loadStatus()" title="Refresh">
            <mat-icon>refresh</mat-icon>
          </button>
          <button type="button" class="btn-top btn-logout" (click)="logout()">
            <mat-icon>logout</mat-icon>
            <span class="hide-xs">Logout</span>
          </button>
        </div>
      </header>

      <main class="ft-main">
        <app-field-workflow-panel #workflowPanel (breakChanged)="onBreakChanged($event)"></app-field-workflow-panel>
        @if (isLoading()) {
          <div class="ft-loading">
            <mat-spinner diameter="36"></mat-spinner>
            <span>Loading your routes, attendance &amp; live tracking...</span>
          </div>
        } @else {
          <!-- 1. ONE-TAP PUNCH IN + AUTO-START LIVE TRACKING HERO CARD -->
          <section class="ft-card hero-card"
            [class.hero-inside]="isTrackingActive() && activeSession()?.current_zone_status !== 'outside'"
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
            @if (empProfile() && empProfile()?.hasRegisteredFace === false) {
              <div style="margin-bottom:12px;background:#fef3c7;border:1.5px solid #f59e0b;border-radius:12px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                <div style="color:#92400e;font-size:0.84rem;line-height:1.4;">
                  <strong>⚠️ तुमचा चेहरा अजून Register केलेला नाही (Face Not Registered)</strong><br />
                  @if (empProfile()?.faceRequestStatus === 'pending') {
                    <span>तुमची Face Registration request <b>Admin Approval</b> साठी प्रलंबित आहे.</span>
                  } @else {
                    <span>Punch-In करण्यासाठी आधी स्वतःचा चेहरा register करा किंवा Admin/Supervisor ला सांगा.</span>
                  }
                </div>
                <button type="button" (click)="openFaceRegistrationRequest()" style="border:none;background:#d97706;color:#fff;padding:8px 14px;border-radius:10px;font-weight:800;font-size:0.8rem;cursor:pointer;white-space:nowrap;">
                  {{ empProfile()?.faceRequestStatus === 'pending' ? 'View / Retake Face' : 'Request Face Registration' }}
                </button>
              </div>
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
            @if (showPunchFaceCam()) {
              <div style="margin-bottom:12px;border-radius:12px;overflow:hidden;border:2px solid #10b981;background:#0f172a;max-width:380px;width:100%;position:relative;">
                <video id="trackerFacePunchVideo" autoplay muted playsinline style="width:100%;max-height:240px;object-fit:cover;display:block;"></video>
                <button type="button" (click)="togglePunchCameraFacing()" style="position:absolute;top:8px;right:8px;border:none;background:rgba(15,23,42,0.8);color:#fff;padding:5px 10px;border-radius:8px;font-size:11.5px;font-weight:700;cursor:pointer;">
                  🔄 {{ punchFacingMode() === 'user' ? 'Back Cam' : 'Front Cam' }}
                </button>
                <div style="padding:8px 10px;background:rgba(15,23,42,0.9);color:#e2e8f0;font-size:12px;text-align:center;font-weight:600;">
                  {{ punchFaceStatus() }}
                </div>
              </div>
            }
            <div class="hero-top">
              <div>
                <span class="eyebrow">माझे आजचे काम • TODAY'S DUTY</span>
                <h1 style="font-size:1.38rem;margin:4px 0 0;">
                  @if (isTrackingActive() && (activeSession()?.current_zone_status === 'outside' || activeSession()?.gps_state === 'outside')) {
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
              @if (!attendance()?.hasPunchedIn) {
                <button type="button" class="btn-punch-in" style="width:100%;justify-content:center;min-height:60px;font-size:1.1rem;border-radius:16px;" [disabled]="isSubmitting()" (click)="punchInAndTrack()">
                  <mat-icon style="font-size:28px;width:28px;height:28px;">fingerprint</mat-icon>
                  <span>{{ isSubmitting() ? 'चेहरा स्कॅन होत आहे...' : '🟢 काम सुरू करा (FACE PUNCH IN)' }}</span>
                </button>
              } @else if (!isTrackingActive() && !attendance()?.hasPunchedOut) {
                <button type="button" class="btn-punch-in" style="width:100%;justify-content:center;min-height:58px;font-size:1.05rem;border-radius:16px;" [disabled]="isSubmitting()" (click)="punchInAndTrack()">
                  <mat-icon style="font-size:26px;width:26px;height:26px;">play_arrow</mat-icon>
                  <span>{{ isSubmitting() ? 'सुरू होत आहे...' : '▶ काम पुन्हा सुरू करा (Resume)' }}</span>
                </button>
                <button type="button" class="btn-punch-out" style="width:100%;justify-content:center;min-height:54px;font-size:1rem;border-radius:14px;" [disabled]="isSubmitting()" (click)="stopAndPunchOut()">
                  <mat-icon>logout</mat-icon>
                  <span>🔴 काम बंद करा (PUNCH OUT)</span>
                </button>
              } @else if (isTrackingActive()) {
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                  <button type="button" class="btn-ping" style="justify-content:center;min-height:52px;border-radius:14px;font-size:0.9rem;flex-direction:column;gap:2px;padding:10px 8px;" [disabled]="isPinging()" (click)="sendLivePing(true)">
                    <mat-icon>my_location</mat-icon>
                    <span>{{ isPinging() ? 'अपडेट...' : '📍 लोकेशन (' + autoGpsCountdown() + 's)' }}</span>
                  </button>
                  <button type="button" class="btn-shortcut-quick" style="justify-content:center;min-height:52px;border-radius:14px;font-size:0.9rem;flex-direction:column;gap:2px;padding:10px 8px;" (click)="openShortcutModal()">
                    <mat-icon>alt_route</mat-icon>
                    <span>🛣️ शॉर्टकट सांगा</span>
                  </button>
                  <label style="cursor:pointer;background:#eff6ff;color:#1d4ed8;border:2px solid #93c5fd;padding:12px 8px;border-radius:14px;font-size:0.88rem;font-weight:800;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;min-height:58px;">
                    <span style="font-size:1.3rem;">📸</span>
                    <span>आधीचा फोटो (Before)</span>
                    <input type="file" accept="image/*" capture="environment" style="display:none;" (change)="onWorkPhotoSelected($event, 'before_work')" />
                  </label>
                  <label style="cursor:pointer;background:#f0fdf4;color:#15803d;border:2px solid #86efac;padding:12px 8px;border-radius:14px;font-size:0.88rem;font-weight:800;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-align:center;min-height:58px;">
                    <span style="font-size:1.3rem;">📸</span>
                    <span>नंतरचा फोटो (After)</span>
                    <input type="file" accept="image/*" capture="environment" style="display:none;" (change)="onWorkPhotoSelected($event, 'after_work')" />
                  </label>
                </div>
                <button type="button" class="btn-punch-out" style="width:100%;justify-content:center;min-height:58px;font-size:1.05rem;border-radius:16px;" [disabled]="isSubmitting()" (click)="stopAndPunchOut()">
                  <mat-icon style="font-size:26px;width:26px;height:26px;">stop_circle</mat-icon>
                  <span>{{ isSubmitting() ? 'चेहरा स्कॅन होत आहे...' : '🔴 काम बंद करा (FACE PUNCH OUT)' }}</span>
                </button>
              } @else {
                <div class="done-shift-msg">
                  <mat-icon>verified</mat-icon>
                  <span>You have completed today's shift ({{ attendance()?.workHours || '0' }} hrs).</span>
                </div>
              }
            </div>

            @if (isTrackingActive()) {
              <div class="tele-strip">
                <div class="tele-box">
                  <small>STATUS</small>
                  <strong [class.txt-red]="activeSession()?.current_zone_status === 'outside' || activeSession()?.gps_state === 'outside'"
                          [class.txt-amber]="activeSession()?.current_zone_status !== 'outside' && activeSession()?.gps_state !== 'outside' && (activeSession()?.current_zone_status === 'checking' || activeSession()?.gps_state === 'checking_location')"
                          [class.txt-green]="activeSession()?.current_zone_status !== 'outside' && activeSession()?.gps_state !== 'outside' && activeSession()?.current_zone_status !== 'checking' && activeSession()?.gps_state !== 'checking_location'">
                    {{ (activeSession()?.current_zone_status === 'outside' || activeSession()?.gps_state === 'outside') ? 'OUTSIDE ROUTE' : ((activeSession()?.current_zone_status === 'checking' || activeSession()?.gps_state === 'checking_location') ? 'CHECKING EXIT' : 'INSIDE ROUTE') }}
                  </strong>
                </div>
                <div class="tele-box">
                  <small>AUTO GPS</small>
                  <strong>{{ isPinging() ? 'Sending...' : ('Next in ' + autoGpsCountdown() + 's') }}</strong>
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

          <!-- 2. OUTSIDE-ROUTE REASON ALERT (SHOWN PROMINENTLY WHEN OUTSIDE OR PRE-DECLARING) -->
          @if (isTrackingActive()) {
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
                  No route assigned yet. Contact your Tracker Admin to assign a route on the map.
                </div>
              } @else {
                <div class="route-chips">
                  @for (rt of assignedRoutes(); track rt.id) {
                    <span class="rt-chip">
                      {{ rt.route_type === 'path' ? '✍️' : '📍' }} {{ rt.route_name }}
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

    @media (max-width: 900px) {
      .ft-grid { grid-template-columns: 1fr; }
      .reason-form-grid { grid-template-columns: 1fr; }
      .tele-box.tele-wide { grid-column: span 1; }
      .fg-2 { grid-template-columns: 1fr; }
      .hide-xs { display: none; }
    }
  `]
})
export class FieldEmployeeTrackerComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('empMapContainer') empMapContainer?: ElementRef<HTMLDivElement>;

  private authService = inject(AuthService);
  private trackingService = inject(WorkAreaTrackingService);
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
  assignedRoutes = signal<AssignedWorkAreaRoute[]>([]);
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
  autoGpsCountdown = signal<number>(30);
  Number = Number;

  isTrackingActive = computed(() => Boolean(this.activeSession() && this.activeSession().status === 'active'));
  currentUserName = computed(() => {
    const u = this.authService.getCurrentUser()();
    return u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() : 'Field Employee';
  });

  private empMap: L.Map | null = null;
  private empLayerGroup: L.LayerGroup | null = null;
  private pingTimer: any;
  private pingStartedAt = 0;

  private wakeLock: any = null;
  private geoWatchId: number | null = null;
  private nativeBgWatcherId: string | null = null;
  private lastNativePingAt = 0;
  isOnBreak = signal(false);

  private syncNativeLocationService(active: boolean): void {
    try {
      const bridge = (window as any)?.AndroidLocationTracker;
      if (!bridge) return;
      if (active) {
        const token = this.authService.getToken() || '';
        if (!token) return;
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
      let coords: any = { latitude: 18.5204, longitude: 73.8567, accuracy: 50 };
      try {
        coords = await this.getGpsWithFallback(false);
      } catch {
        const lastLat = this.lastGpsLat();
        const lastLng = this.lastGpsLng();
        if (lastLat && lastLng) coords = { latitude: lastLat, longitude: lastLng, accuracy: 50 };
      }
      this.trackingService.startTracking({
        workAreaId: this.selectedRouteId() || 'ALL',
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy || 50,
        address: coords.address,
        deviceId: this.currentDevice.deviceId,
        deviceName: this.currentDevice.deviceName,
        devicePlatform: this.currentDevice.devicePlatform,
        userAgent: this.currentDevice.userAgent
      }).subscribe({
        next: (r) => {
          this.autoResuming = false;
          if (r?.success && r.data?.session) {
            this.activeSession.set(r.data.session);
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
    this.isOnBreak.set(Boolean(onBreak));
    if (onBreak) {
      this.stopPingLoop();
      this.syncNativeLocationService(false);
    } else if (this.isTrackingActive()) {
      this.startPingLoop();
      this.syncNativeLocationService(true);
      this.sendLivePing(false);
    } else if (this.attendance()?.hasPunchedIn && !this.attendance()?.hasPunchedOut) {
      this.tryAutoResumeTracking();
    }
  }

  private onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      this.checkDeviceSecurity();
      if (this.isTrackingActive() && !this.isOnBreak()) {
        this.acquireWakeLock();
        this.startPingLoop();
        this.syncNativeLocationService(true);
        this.sendLivePing(false);
      } else if (this.attendance()?.hasPunchedIn && !this.attendance()?.hasPunchedOut && !this.isOnBreak()) {
        this.loadStatus();
      }
    }
  };

  ngOnInit(): void {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.checkDeviceSecurity();
    // Pre-warm MediaPipe FaceLandmarker immediately so Punch-In / Punch-Out is instant (1–2 blinks)
    this.faceService.ensureMediaPipeLoaded().catch(() => {});
    this.faceService.ensureModelsLoaded().catch(() => {});
    this.loadStatus();
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.initEmpMapIfReady(), 250);
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.stopPingLoop();
    if (this.empMap) {
      this.empMap.remove();
      this.empMap = null;
    }
  }

  loadStatus(): void {
    this.trackingService.getMyStatus().subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res?.success && res.data) {
          this.empProfile.set(res.data.employee || null);
          this.attendance.set(res.data.attendance || null);
          const routes = res.data.assignedRoutes || [];
          this.assignedRoutes.set(routes);
          if (routes.length === 1) {
            this.selectedRouteId.set(routes[0].id);
          } else {
            this.selectedRouteId.set('ALL');
          }
          this.activeSession.set(res.data.activeSession || null);
          this.openExit.set(res.data.openExit || null);
          this.todayRideSchedules.set(res.data.todayRideSchedules || []);
          this.myShortcuts.set(res.data.myShortcuts || []);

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
  showPunchFaceCam = signal(false);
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
  punchFaceStatus = signal('Starting camera...');
  punchFacingMode = signal<'user' | 'environment'>('user');
  private activePunchStream: MediaStream | null = null;

  openFaceRegistrationRequest(): void {
    this.workflowPanelRef?.openEnrollModal();
  }

  async togglePunchCameraFacing(): Promise<void> {
    const next = this.punchFacingMode() === 'user' ? 'environment' : 'user';
    this.punchFacingMode.set(next);
    const video = document.getElementById('trackerFacePunchVideo') as HTMLVideoElement | null;
    if (video && this.showPunchFaceCam()) {
      try {
        this.activePunchStream?.getTracks().forEach((t) => t.stop());
        this.activePunchStream = await this.faceService.startCamera(video, next);
      } catch {
        this.snackBar.open('Could not switch camera on this device.', 'OK', { duration: 2500 });
      }
    }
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

    this.isSubmitting.set(true);
    this.showPunchFaceCam.set(true);
    this.punchFaceStatus.set('Loading face models & camera...');
    let stream: MediaStream | null = null;
    try {
      await this.faceService.ensureModelsLoaded();
      let video: HTMLVideoElement | null = null;
      for (let i = 0; i < 25; i++) {
        video = document.getElementById('trackerFacePunchVideo') as HTMLVideoElement | null;
        if (video) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      if (!video) throw new Error('Camera preview could not initialize. Please tap again.');
      stream = await this.faceService.startCamera(video, this.punchFacingMode());
      this.activePunchStream = stream;
      await new Promise((r) => setTimeout(r, 500));

      this.punchFaceStatus.set('Look straight & blink once...');
      const det = await this.faceService.scanFaceWithFastBlink(video, (m) => this.punchFaceStatus.set(m), 8000);
      if (!det || (!det.photoDataUrl && (!det.descriptor || det.descriptor.length === 0))) {
        const failPhoto = this.faceService.captureVideoSnapshot(video, 240, 180);
        const token = this.authService.getToken();
        const reasonMsg = this.faceService.getLastRejectionReason() || 'Full face not detected clearly. Look straight at the camera and blink once.';
        fetch(`${environment.apiBaseUrl}/work-area-tracking/face-log`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({
            attemptType: 'self_punch_in',
            status: 'liveness_failed',
            livenessVerified: false,
            photoData: failPhoto,
            deviceId: this.currentDevice.deviceId,
            deviceName: this.currentDevice.deviceName,
            reason: reasonMsg
          })
        }).catch(() => {});
        throw new Error(reasonMsg);
      }
      const faceDescriptor: number[] = Array.isArray(det.descriptor) && det.descriptor.length === 128 ? Array.from(det.descriptor as ArrayLike<number>) : [];
      const facePhoto = det.photoDataUrl || this.faceService.captureVideoSnapshot(video, 240, 180);
      stream.getTracks().forEach((t) => t.stop());
      this.activePunchStream = null;
      this.showPunchFaceCam.set(false);

      const pos = await this.getGpsWithFallback(true);
      this.lastGpsLat.set(pos.latitude);
      this.lastGpsLng.set(pos.longitude);

      this.trackingService
        .punchInAndStartTracking({
          workAreaId: this.selectedRouteId() || 'ALL',
          latitude: pos.latitude,
          longitude: pos.longitude,
          accuracy: pos.accuracy,
          address: pos.address,
          faceDescriptor,
          facePhoto,
          livenessVerified: true,
          deviceId: this.currentDevice.deviceId,
          deviceName: this.currentDevice.deviceName,
          devicePlatform: this.currentDevice.devicePlatform,
          userAgent: this.currentDevice.userAgent
        } as any)
        .subscribe({
          next: (res) => {
            this.isSubmitting.set(false);
            if (res?.blocked || res?.success === false) {
              const warningMsg = res?.message || 'Please go to your assigned work location to punch in.';
              const isNoGps = res?.warningCode === 'NO_GPS' || res?.data?.warningCode === 'NO_GPS';
              this.locationWarning.set({
                title: isNoGps ? 'Location (GPS) Required' : 'Outside Assigned Work Location',
                message: warningMsg,
                distanceM: res?.data?.distanceM,
                allowedRadiusM: res?.data?.allowedRadiusM
              });
              this.snackBar.open(warningMsg, 'OK', { duration: 8000 });
              return;
            }
            this.locationWarning.set(null);
            this.syncNativeLocationService(true);
            this.snackBar.open(res?.message || 'Face Verified, Punched In & Live Tracking Started!', 'OK', { duration: 4000 });
            this.loadStatus();
          },
          error: (err) => {
            this.isSubmitting.set(false);
            this.showPunchFaceCam.set(false);
            stream?.getTracks().forEach((t) => t.stop());
            const msg = err?.error?.message || 'Unable to punch in right now. Please try again.';
            this.snackBar.open(msg, 'OK', { duration: 6000 });
          }
        });
    } catch (e: any) {
      stream?.getTracks().forEach((t) => t.stop());
      this.showPunchFaceCam.set(false);
      this.isSubmitting.set(false);
      this.snackBar.open(e?.message || 'Please allow camera & GPS permission to Punch In.', 'OK', { duration: 4000 });
    }
  }

  async stopAndPunchOut(): Promise<void> {
    if (!confirm('Stop Live Route Tracking and Face Punch Out for today?')) return;
    this.isSubmitting.set(true);
    let faceDescriptor: number[] | undefined;
    let facePhoto: string | undefined;
    let livenessVerified = false;
    let stream: MediaStream | null = null;

    try {
      // Capture live Face Punch-Out scan (with fast eye-blink + front/back camera switch!)
      this.showPunchFaceCam.set(true);
      this.punchFaceStatus.set('Loading camera for Face Punch Out...');
      await this.faceService.ensureModelsLoaded();
      let video: HTMLVideoElement | null = null;
      for (let i = 0; i < 25; i++) {
        video = document.getElementById('trackerFacePunchVideo') as HTMLVideoElement | null;
        if (video) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      if (!video) throw new Error('Camera preview could not initialize.');
      stream = await this.faceService.startCamera(video, this.punchFacingMode());
      this.activePunchStream = stream;
      await new Promise((r) => setTimeout(r, 500));

      this.punchFaceStatus.set('Look straight & blink once to Punch Out...');
      const det = await this.faceService.scanFaceWithFastBlink(video, (m) => this.punchFaceStatus.set(m), 8000);
      if (!det || (!det.photoDataUrl && (!det.descriptor || det.descriptor.length === 0))) {
        const failPhoto = this.faceService.captureVideoSnapshot(video, 240, 180);
        const token = this.authService.getToken();
        const reasonMsg = this.faceService.getLastRejectionReason() || 'Full face not detected clearly for Punch Out. Look straight & blink once.';
        fetch(`${environment.apiBaseUrl}/work-area-tracking/face-log`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({
            attemptType: 'self_punch_out', status: 'liveness_failed', livenessVerified: false,
            photoData: failPhoto, deviceId: this.currentDevice.deviceId, deviceName: this.currentDevice.deviceName,
            reason: reasonMsg
          })
        }).catch(() => {});
        throw new Error(reasonMsg);
      }
      faceDescriptor = Array.isArray(det.descriptor) && det.descriptor.length === 128 ? Array.from(det.descriptor as ArrayLike<number>) : undefined;
      facePhoto = det.photoDataUrl || this.faceService.captureVideoSnapshot(video, 240, 180);
      livenessVerified = true;
      stream.getTracks().forEach((t) => t.stop());
      this.activePunchStream = null;
      this.showPunchFaceCam.set(false);
    } catch (e: any) {
      stream?.getTracks().forEach((t) => t.stop());
      this.activePunchStream = null;
      this.showPunchFaceCam.set(false);
      this.isSubmitting.set(false);
      this.snackBar.open(e?.message || 'Face scan required for Punch Out.', 'OK', { duration: 4000 });
      return;
    }

    let coords: any = {};
    try {
      const pos = await this.getGpsWithFallback(true);
      coords = { latitude: pos.latitude, longitude: pos.longitude, accuracy: pos.accuracy, address: pos.address };
    } catch {
      // proceed even if GPS fails on punch-out
    }

    this.trackingService.stopTrackingAndPunchOut({
      ...coords,
      faceDescriptor,
      facePhoto,
      livenessVerified,
      deviceId: this.currentDevice.deviceId,
      deviceName: this.currentDevice.deviceName
    } as any).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.stopPingLoop();
        this.syncNativeLocationService(false);
        this.snackBar.open(res?.message || 'Face Verified, Tracking Stopped & Punched Out!', 'OK', { duration: 4000 });
        this.loadStatus();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.snackBar.open(err?.error?.message || 'Failed to Punch Out.', 'OK', { duration: 4500 });
      }
    });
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

  private startPingLoop(): void {
    this.acquireWakeLock();
    if (!this.pingTimer) {
      this.autoGpsCountdown.set(30);
      // Send an initial fresh GPS update shortly after tracking starts/resumes
      const lastPingMs = this.activeSession()?.last_ping_at
        ? new Date(this.activeSession().last_ping_at).getTime()
        : 0;
      if (!lastPingMs || Date.now() - lastPingMs > 20000) {
        setTimeout(() => {
          if (this.isTrackingActive()) {
            this.sendLivePing(false);
          }
        }, 1500);
      }

      // 1-second tick driving an automatic fresh GPS ping every 30 seconds (pauses ONLY on break or punch-out!)
      this.pingTimer = setInterval(() => {
        if (!this.isTrackingActive() || this.isOnBreak()) return;
        const next = this.autoGpsCountdown() - 1;
        if (next <= 0) {
          this.autoGpsCountdown.set(30);
          this.sendLivePing(false);
        } else {
          this.autoGpsCountdown.set(next);
        }
      }, 1000);
    }
    if (this.pingTimer) {
      // keep running
    }
    if (this.geoWatchId === null && 'geolocation' in navigator) {
      try {
        let lastWatchPing = 0;
        this.geoWatchId = navigator.geolocation.watchPosition(
          (pos) => {
            const now = Date.now();
            if (!this.isTrackingActive() || now - lastWatchPing < 12000) return;
            lastWatchPing = now;
            this.lastGpsLat.set(pos.coords.latitude);
            this.lastGpsLng.set(pos.coords.longitude);
            this.trackingService
              .recordPing({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy: pos.coords.accuracy,
                deviceId: this.currentDevice.deviceId,
                deviceName: this.currentDevice.deviceName
              })
              .subscribe({
                next: (res) => {
                  if (res?.success && res.data?.session) {
                    this.activeSession.set(res.data.session);
                    if (res.data.openExit !== undefined) this.openExit.set(res.data.openExit);
                    this.renderEmpMap(false);
                  }
                }
              });
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
        );
      } catch {
        // ignore
      }
    }
  }

  private stopPingLoop(): void {
    if (this.nativeBgWatcherId) {
      const id = this.nativeBgWatcherId;
      this.nativeBgWatcherId = null;
      BackgroundGeolocation.removeWatcher({ id }).catch(() => {});
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.autoGpsCountdown.set(30);
    if (this.geoWatchId !== null && 'geolocation' in navigator) {
      try {
        navigator.geolocation.clearWatch(this.geoWatchId);
      } catch {
        // ignore
      }
      this.geoWatchId = null;
    }
    this.releaseWakeLock();
  }

  private getGpsWithFallback(forceRefresh: boolean): Promise<{ latitude: number; longitude: number; accuracy: number; address?: string }> {
    return this.faceService.getCurrentPosition(forceRefresh).catch(() => {
      return new Promise((resolve, reject) => {
        if (!('geolocation' in navigator)) {
          reject(new Error('Geolocation unavailable'));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            resolve({
              latitude: Number(pos.coords.latitude.toFixed(6)),
              longitude: Number(pos.coords.longitude.toFixed(6)),
              accuracy: Math.round(pos.coords.accuracy || 50)
            });
          },
          (err) => reject(err),
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 10000 }
        );
      });
    });
  }

  async sendLivePing(manual = false): Promise<void> {
    if (!this.isTrackingActive()) return;
    // Safety reset: never let a stalled GPS or HTTP call block future 30s auto-pings forever
    if (this.isPinging() && Date.now() - this.pingStartedAt < 15000) return;

    this.isPinging.set(true);
    this.pingStartedAt = Date.now();
    this.autoGpsCountdown.set(30);
    try {
      const pos = await this.getGpsWithFallback(true);
      this.lastGpsLat.set(pos.latitude);
      this.lastGpsLng.set(pos.longitude);

      this.trackingService
        .recordPing({
          latitude: pos.latitude,
          longitude: pos.longitude,
          accuracy: pos.accuracy,
          address: pos.address,
          deviceId: this.currentDevice.deviceId,
          deviceName: this.currentDevice.deviceName
        })
        .subscribe({
          next: (res) => {
            this.isPinging.set(false);
            this.autoGpsCountdown.set(30);
            this.flushOfflinePings();
            if (res?.success && res.data?.session) {
              this.activeSession.set(res.data.session);
              if (res.data.openExit !== undefined) this.openExit.set(res.data.openExit);
              this.renderEmpMap(false);
              if (manual) {
                this.snackBar.open('Live GPS updated!', 'OK', { duration: 2000 });
              }
            }
          },
          error: () => {
            this.isPinging.set(false);
            this.queueOfflinePing({
              latitude: pos.latitude,
              longitude: pos.longitude,
              accuracy: pos.accuracy,
              address: pos.address,
              deviceId: this.currentDevice.deviceId,
              deviceName: this.currentDevice.deviceName
            });
          }
        });
    } catch {
      this.isPinging.set(false);
    }
  }

  private offlineQueue = inject(OfflineGpsQueueService);

  private queueOfflinePing(ping: any): void {
    this.offlineQueue.enqueue({ ...ping, recordedAt: new Date().toISOString() });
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

  private initEmpMapIfReady(): void {
    if (this.empMap || !this.empMapContainer?.nativeElement) return;
    this.empMap = L.map(this.empMapContainer.nativeElement, {
      center: [18.5204, 73.8567],
      zoom: 13,
      zoomControl: true
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(this.empMap);
    this.empLayerGroup = L.layerGroup().addTo(this.empMap);
    setTimeout(() => this.empMap?.invalidateSize(), 150);
  }

  renderEmpMap(fitBounds = false): void {
    if (!this.empMap || !this.empLayerGroup) return;
    this.empLayerGroup.clearLayers();
    const bounds = L.latLngBounds([]);
    const isOut = this.activeSession()?.current_zone_status === 'outside';
    const color = this.isTrackingActive() ? (isOut ? '#dc2626' : '#16a34a') : '#2563eb';

    for (const rt of this.assignedRoutes()) {
      const pts: [number, number][] = Array.isArray(rt.path_points)
        ? rt.path_points.map((p: any) => [Number(p.lat), Number(p.lng)] as [number, number]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
        : [];
      if (rt.route_type === 'path' && pts.length >= 2) {
        pts.forEach((p) => bounds.extend(p));
        L.polyline(pts, { color, weight: 16, opacity: 0.22, lineCap: 'round' }).addTo(this.empLayerGroup);
        L.polyline(pts, { color, weight: 4.5, opacity: 0.95, lineCap: 'round' })
          .addTo(this.empLayerGroup)
          .bindTooltip(`✍️ ${rt.route_name} (±${rt.radius_m}m)`, { sticky: true });
      } else {
        const lat = Number(rt.latitude);
        const lng = Number(rt.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          bounds.extend([lat, lng]);
          L.circle([lat, lng], {
            radius: Math.max(20, Number(rt.radius_m) || 250),
            color,
            fillColor: color,
            fillOpacity: 0.18,
            weight: 2.5
          })
            .addTo(this.empLayerGroup)
            .bindTooltip(`📍 ${rt.route_name} (${rt.radius_m}m)`, { permanent: true, direction: 'top' });
        }
      }
    }

    const lat = this.lastGpsLat();
    const lng = this.lastGpsLng();
    if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
      bounds.extend([lat, lng]);
      L.circleMarker([lat, lng], {
        radius: 9,
        color: '#ffffff',
        weight: 3,
        fillColor: isOut ? '#dc2626' : '#16a34a',
        fillOpacity: 1
      })
        .addTo(this.empLayerGroup)
        .bindTooltip('You (Live)', { permanent: true, direction: 'right' });
    }

    if (fitBounds && bounds.isValid()) {
      this.empMap.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
    }
  }

  onWorkPhotoSelected(event: Event, photoType: 'before_work' | 'after_work' | 'face_punch_in'): void {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || '');
      if (!base64) return;
      let location: { latitude?: number; longitude?: number; address?: string } = {};
      try {
        const pos = await this.faceService.getCurrentPosition(true);
        location = { latitude: pos.latitude, longitude: pos.longitude, address: pos.address };
        this.lastGpsLat.set(pos.latitude);
        this.lastGpsLng.set(pos.longitude);
      } catch {}

      this.trackingService.uploadWorkPhoto(photoType, base64, location).subscribe({
        next: () => {
          this.snackBar.open(
            photoType === 'before_work' ? 'Before Work photo & live location uploaded!' : 'After Work photo & live location uploaded!',
            'OK',
            { duration: 3000 }
          );
          this.loadStatus();
        },
        error: (err) => {
          this.snackBar.open(err?.error?.message || 'Failed to upload photo.', 'OK', { duration: 3500 });
        }
      });
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  logout(): void {
    this.syncNativeLocationService(false);
    this.stopPingLoop();
    this.authService.logout();
    this.router.navigateByUrl('/auth/field-login');
  }
}
