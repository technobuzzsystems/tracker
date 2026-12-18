import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  WorkAreaTrackingService,
  AssignedWorkAreaRoute,
  REASON_CATEGORIES,
  DeviceIdentity
} from '../../services/work-area-tracking.service';
import { FaceRecognitionService, GeoCoordinates } from '../../../../core/services/face-recognition.service';

@Component({
  selector: 'app-ess-work-area-tracking',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DatePipe,
    MatIconModule,
    MatButtonModule,
    MatSnackBarModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="wat-page">
      <!-- Header -->
      <div class="wat-header">
        <div class="wat-header-left">
          <div class="wat-icon-box">
            <mat-icon>my_location</mat-icon>
          </div>
          <div>
            <h1>My Work Area Tracking</h1>
            <p>Start tracking from your assigned route/work area. Tracking starts only when you click Start.</p>
          </div>
        </div>
        <div class="wat-header-right">
          <span class="device-pill" [class.device-warn]="activeSession()?.device_changed">
            <mat-icon>{{ activeSession()?.device_changed ? 'warning' : 'smartphone' }}</mat-icon>
            <span>{{ currentDevice.deviceName }}</span>
          </span>
        </div>
      </div>

      @if (isLoading()) {
        <div class="loading-box">
          <mat-spinner diameter="36"></mat-spinner>
          <span>Loading your assigned routes &amp; tracking status...</span>
        </div>
      } @else {
        <!-- Device Change Alert Banner -->
        @if (activeSession()?.device_changed) {
          <div class="alert-banner alert-amber">
            <mat-icon>phonelink_erase</mat-icon>
            <div>
              <strong>Different Device Detected — Admin Notified!</strong>
              <p>
                Tracking was started from a new device (<b>{{ activeSession().device_name }}</b>) instead of your registered device
                (<b>{{ activeSession().previous_device_name || 'Primary Phone' }}</b>). Your Branch/Company Admin has been notified.
              </p>
            </div>
          </div>
        }

        <!-- Today's Assigned Rides (from Tracker Admin) -->
        @if (todayRideSchedules().length > 0) {
          <div class="wat-card rides-card">
            <div class="rides-head">
              <div>
                <span class="section-eyebrow">TODAY'S ASSIGNED RIDES</span>
                <h3>Complete Your Scheduled Rides</h3>
              </div>
              <span class="rides-count-badge">{{ todayRideSchedules().length }} Schedule(s)</span>
            </div>

            <div class="ride-sched-list">
              @for (sc of todayRideSchedules(); track sc.id) {
                <div class="ride-sched-item" [class.ride-all-done]="sc.all_completed">
                  <div class="rs-top">
                    <div>
                      <strong>🏍️ {{ sc.route_name }}</strong>
                      <small class="d-block text-muted">
                        Allowed Window: <b>{{ sc.allowed_start_time }} – {{ sc.allowed_end_time }}</b>
                        @if (sc.max_minutes_per_ride) { • Max {{ sc.max_minutes_per_ride }} min/ride }
                      </small>
                      @if (sc.notes) {
                        <small class="d-block text-muted">{{ sc.notes }}</small>
                      }
                    </div>
                    <span class="rs-progress-pill" [class.pill-done]="sc.all_completed">
                      {{ sc.completed_rides }} / {{ sc.target_rides }} Rides Done
                    </span>
                  </div>

                  <div class="rs-bar">
                    <div class="rs-bar-fill" [style.width.%]="(sc.completed_rides / (sc.target_rides || 1)) * 100"></div>
                  </div>

                  @if (sc.ride_logs?.length > 0) {
                    <div class="rs-logs-row">
                      @for (rl of sc.ride_logs; track rl.id) {
                        <span class="rs-log-chip" [class.chip-done]="rl.status === 'completed'" [class.chip-live]="rl.status === 'in_progress'">
                          Ride #{{ rl.ride_number }}:
                          @if (rl.status === 'completed') {
                            {{ rl.duration_minutes }}m {{ rl.is_on_time ? '✅' : '⏰' }}
                          } @else {
                            Running since {{ rl.started_at | date:'hh:mm a' }}
                          }
                        </span>
                      }
                    </div>
                  }

                  <div class="rs-actions">
                    @if (sc.all_completed) {
                      <span class="done-banner">🎉 All {{ sc.target_rides }} Rides Completed! (Total Route Time: {{ sc.total_route_minutes }} mins)</span>
                    } @else if (sc.active_ride) {
                      <button
                        type="button"
                        class="btn-complete-ride"
                        [disabled]="rideSubmittingId() === sc.id"
                        (click)="completeCurrentRide(sc)">
                        <mat-icon>check_circle</mat-icon>
                        {{ rideSubmittingId() === sc.id ? 'Completing...' : ('Complete Ride #' + sc.active_ride.ride_number) }}
                      </button>
                    } @else {
                      <button
                        type="button"
                        class="btn-start-ride"
                        [disabled]="rideSubmittingId() === sc.id"
                        (click)="startNextRide(sc)">
                        <mat-icon>play_circle</mat-icon>
                        {{ rideSubmittingId() === sc.id ? 'Starting...' : ('Start Ride #' + (sc.completed_rides + 1)) }}
                      </button>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- Active Status & Controls Card -->
        <div class="wat-card main-status-card">
          <div class="card-top">
            <div>
              <span class="section-eyebrow">LIVE WORK AREA STATUS</span>
              <h2>
                @if (!isTrackingActive()) {
                  Tracking Not Started
                } @else if (activeSession()?.current_zone_status === 'outside') {
                  🚨 Outside Assigned Work Area
                } @else {
                  ✅ Inside Assigned Work Area
                }
              </h2>
            </div>
            <span
              class="status-pill"
              [class.pill-idle]="!isTrackingActive()"
              [class.pill-inside]="isTrackingActive() && activeSession()?.current_zone_status !== 'outside'"
              [class.pill-outside]="isTrackingActive() && activeSession()?.current_zone_status === 'outside'">
              <span class="dot"></span>
              @if (!isTrackingActive()) {
                IDLE
              } @else if (activeSession()?.current_zone_status === 'outside') {
                OUTSIDE AREA
              } @else {
                TRACKING ACTIVE
              }
            </span>
          </div>

          <!-- Route Selection (when idle or viewing assigned routes) -->
          @if (assignedRoutes().length === 0) {
            <div class="empty-routes-box">
              <mat-icon>wrong_location</mat-icon>
              <div>
                <strong>No Work Area / Route Assigned Yet</strong>
                <p>Please contact your Branch Admin or Company Admin to assign at least one Work Area / Route to your profile.</p>
              </div>
            </div>
          } @else {
            @if (!isTrackingActive()) {
              <div class="route-selector-box">
                <label class="field-label">Select Assigned Route / Work Area to Start:</label>
                <div class="route-cards-grid">
                  @if (assignedRoutes().length > 1) {
                    <div
                      class="route-option-card"
                      [class.selected]="selectedRouteId() === 'ALL'"
                      (click)="selectedRouteId.set('ALL')">
                      <div class="route-opt-head">
                        <mat-icon>alt_route</mat-icon>
                        <strong>All Assigned Routes ({{ assignedRoutes().length }})</strong>
                      </div>
                      <small>Stay inside any of your {{ assignedRoutes().length }} assigned work zones</small>
                    </div>
                  }
                  @for (rt of assignedRoutes(); track rt.id) {
                    <div
                      class="route-option-card"
                      [class.selected]="selectedRouteId() === rt.id"
                      (click)="selectedRouteId.set(rt.id)">
                      <div class="route-opt-head">
                        <mat-icon>location_on</mat-icon>
                        <strong>{{ rt.route_name }}</strong>
                      </div>
                      <small>
                        Radius: <b>{{ rt.radius_m }}m</b>
                        @if (rt.waypoints?.length) {
                          • +{{ rt.waypoints.length }} stop(s)
                        }
                      </small>
                      @if (rt.description) {
                        <span class="route-desc">{{ rt.description }}</span>
                      }
                    </div>
                  }
                </div>
              </div>

              <div class="action-row">
                <button
                  type="button"
                  class="btn-start-track"
                  [disabled]="isSubmitting()"
                  (click)="startWorkAreaTracking()">
                  <mat-icon>play_arrow</mat-icon>
                  {{ isSubmitting() ? 'Capturing GPS & Starting...' : 'Start Work Area Tracking' }}
                </button>
              </div>
            } @else {
              <!-- Live Tracking Telemetry -->
              <div class="live-telemetry-grid">
                <div class="tele-item">
                  <span class="tele-label">Active Route</span>
                  <strong>{{ activeRouteDisplayName() }}</strong>
                </div>
                <div class="tele-item">
                  <span class="tele-label">Started At</span>
                  <strong>{{ activeSession().started_at | date:'hh:mm a' }}</strong>
                </div>
                <div class="tele-item">
                  <span class="tele-label">Distance from Area</span>
                  <strong [class.text-danger]="activeSession().current_zone_status === 'outside'">
                    {{ activeSession().last_distance_m ?? 0 }} m
                  </strong>
                </div>
                <div class="tele-item">
                  <span class="tele-label">Last GPS Ping</span>
                  <strong>{{ activeSession().last_ping_at ? (activeSession().last_ping_at | date:'hh:mm:ss a') : 'Just now' }}</strong>
                </div>
              </div>

              <div class="live-address-bar">
                <mat-icon>place</mat-icon>
                <div class="addr-text">
                  <strong>Current Location:</strong>
                  <span>{{ activeSession().last_address || 'Fetching address...' }}</span>
                </div>
                @if (activeSession().last_lat && activeSession().last_lng) {
                  <a
                    [href]="'https://www.google.com/maps?q=' + activeSession().last_lat + ',' + activeSession().last_lng"
                    target="_blank"
                    class="map-link">
                    Map ↗
                  </a>
                }
              </div>

              @if (openExit()) {
                <div class="alert-banner alert-red">
                  <mat-icon>notification_important</mat-icon>
                  <div class="flex-1">
                    <strong>You are outside your assigned work area! (Admin Notified)</strong>
                    <p>
                      Exited at {{ openExit().exit_time | date:'hh:mm a' }} •
                      @if (openExit().reason_category) {
                        Submitted Reason: <b>{{ openExit().reason_category }}</b>
                        @if (openExit().reason_remarks) { ({{ openExit().reason_remarks }}) }
                      } @else {
                        <b>No reason submitted yet.</b> Please add your reason below so Admin knows why you left.
                      }
                    </p>
                  </div>
                  <button type="button" class="btn-reason-quick" (click)="openReasonModal()">
                    {{ openExit().reason_category ? 'Update Reason' : 'Add Reason Now' }}
                  </button>
                </div>
              }

              <div class="action-row">
                <button
                  type="button"
                  class="btn-ping-now"
                  [disabled]="isPinging()"
                  (click)="sendManualPing()">
                  <mat-icon>my_location</mat-icon>
                  {{ isPinging() ? 'Updating GPS...' : 'Check Location Now' }}
                </button>
                <button
                  type="button"
                  class="btn-add-reason-outline"
                  (click)="openReasonModal()">
                  <mat-icon>edit_note</mat-icon>
                  {{ openExit() ? 'Add / Edit Exit Reason' : 'Declare Reason (Going Outside)' }}
                </button>
                <button
                  type="button"
                  class="btn-stop-track"
                  [disabled]="isSubmitting()"
                  (click)="stopWorkAreaTracking()">
                  <mat-icon>stop_circle</mat-icon>
                  Stop Tracking
                </button>
              </div>
              <small class="auto-ping-hint">
                <mat-icon>autorenew</mat-icon>
                Live GPS automatically checks every 60 seconds while tracking is active.
              </small>
            }
          }
        </div>

        <!-- Assigned Routes Summary List (visible while tracking too) -->
        @if (assignedRoutes().length > 0 && isTrackingActive()) {
          <div class="wat-card">
            <h3 class="card-subtitle"><mat-icon>alt_route</mat-icon> Your Assigned Routes ({{ assignedRoutes().length }})</h3>
            <div class="mini-routes-list">
              @for (rt of assignedRoutes(); track rt.id) {
                <div class="mini-route-chip">
                  <strong>{{ rt.route_name }}</strong>
                  <span>Radius: {{ rt.radius_m }}m</span>
                  @if (rt.waypoints?.length) {
                    <span>+{{ rt.waypoints.length }} stop(s)</span>
                  }
                  <a [href]="'https://www.google.com/maps?q=' + rt.latitude + ',' + rt.longitude" target="_blank">View Zone ↗</a>
                </div>
              }
            </div>
          </div>
        }

        <!-- Today's Out-of-Area Exits & Reasons -->
        <div class="wat-card">
          <div class="card-head-row">
            <h3 class="card-subtitle"><mat-icon>history</mat-icon> Today's Out-of-Area Log &amp; Reasons ({{ todayExits().length }})</h3>
            <button type="button" class="btn-refresh-sm" (click)="loadStatus()">
              <mat-icon>refresh</mat-icon> Refresh
            </button>
          </div>

          @if (todayExits().length === 0) {
            <p class="empty-text">No out-of-area exits recorded today. Great job staying within your assigned work area!</p>
          } @else {
            <div class="table-wrap">
              <table class="wat-table">
                <thead>
                  <tr>
                    <th>Route</th>
                    <th>Exit Time</th>
                    <th>Return Time</th>
                    <th>Duration</th>
                    <th>Location</th>
                    <th>Reason</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  @for (ex of todayExits(); track ex.id) {
                    <tr>
                      <td><strong>{{ ex.route_name || 'Work Area' }}</strong></td>
                      <td>{{ ex.exit_time | date:'hh:mm a' }}</td>
                      <td>{{ ex.return_time ? (ex.return_time | date:'hh:mm a') : 'Still Outside' }}</td>
                      <td><strong>{{ ex.duration_minutes || 0 }} min</strong></td>
                      <td>
                        @if (ex.last_outside_lat || ex.exit_lat) {
                          <a
                            [href]="'https://www.google.com/maps?q=' + (ex.last_outside_lat || ex.exit_lat) + ',' + (ex.last_outside_lng || ex.exit_lng)"
                            target="_blank"
                            class="map-link-sm">
                            📍 {{ ex.last_outside_address || ex.exit_address || 'View Map' }} ↗
                          </a>
                        } @else {
                          <span>—</span>
                        }
                      </td>
                      <td>
                        @if (ex.reason_category) {
                          <span class="reason-tag">{{ ex.reason_category }}</span>
                          @if (ex.reason_remarks) {
                            <small class="d-block text-muted">{{ ex.reason_remarks }}</small>
                          }
                        } @else {
                          <button type="button" class="btn-link-add" (click)="openReasonModal(ex)">+ Add Reason</button>
                        }
                      </td>
                      <td>
                        <span class="review-chip" [ngClass]="'rev-' + (ex.admin_status || 'pending')">
                          {{ (ex.admin_status || 'pending') | uppercase }}
                        </span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      }

      <!-- Reason Modal -->
      @if (showReasonModal()) {
        <div class="modal-backdrop" (click)="closeReasonModal()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <div>
                <h3>Submit Out-of-Area Reason</h3>
                <small>Your reason will be sent immediately to Branch &amp; Company Admin</small>
              </div>
              <button type="button" class="close-x" (click)="closeReasonModal()">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="modal-body">
              <label class="field-label">Select Reason Category *</label>
              <div class="reason-chips-grid">
                @for (cat of reasonCategories; track cat) {
                  <button
                    type="button"
                    class="reason-opt-btn"
                    [class.active]="reasonCategory() === cat"
                    (click)="reasonCategory.set(cat)">
                    {{ cat }}
                  </button>
                }
              </div>

              <label class="field-label mt-3">Additional Remarks / Destination Details</label>
              <textarea
                rows="3"
                class="reason-textarea"
                placeholder="e.g. Visiting ABC Client office in Baner for machine delivery..."
                [ngModel]="reasonRemarks()"
                (ngModelChange)="reasonRemarks.set($event)">
              </textarea>
            </div>

            <div class="modal-foot">
              <button type="button" class="btn-cancel" (click)="closeReasonModal()">Cancel</button>
              <button
                type="button"
                class="btn-submit-reason"
                [disabled]="!reasonCategory() || isSavingReason()"
                (click)="saveReason()">
                <mat-icon>send</mat-icon>
                {{ isSavingReason() ? 'Submitting...' : 'Submit Reason to Admin' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .wat-page { padding: 20px 24px; max-width: 1100px; margin: 0 auto; font-family: 'Inter', sans-serif; display: flex; flex-direction: column; gap: 18px; }
    .wat-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; background: #fff; padding: 18px 22px; border-radius: 16px; border: 1px solid #e2e8f0; box-shadow: 0 2px 10px rgba(0,0,0,0.03); }
    .wat-header-left { display: flex; align-items: center; gap: 14px; }
    .wat-icon-box { width: 48px; height: 48px; border-radius: 14px; background: linear-gradient(135deg, #4f46e5, #0ea5e9); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .wat-header h1 { margin: 0; font-size: 1.3rem; font-weight: 700; color: #0f172a; }
    .wat-header p { margin: 3px 0 0; font-size: 0.83rem; color: #64748b; }
    .device-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 20px; background: #f1f5f9; color: #334155; font-size: 0.78rem; font-weight: 600; }
    .device-pill mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .device-pill.device-warn { background: #fef3c7; color: #b45309; border: 1px solid #f59e0b; }

    .loading-box { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 48px; background: #fff; border-radius: 16px; color: #64748b; }
    .wat-card { background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 20px 22px; box-shadow: 0 2px 12px rgba(0,0,0,0.03); }
    .card-top { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
    .section-eyebrow { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.8px; color: #6366f1; }
    .card-top h2 { margin: 4px 0 0; font-size: 1.25rem; font-weight: 700; color: #0f172a; }

    .status-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border-radius: 20px; font-size: 0.76rem; font-weight: 700; }
    .status-pill .dot { width: 8px; height: 8px; border-radius: 50%; }
    .pill-idle { background: #f1f5f9; color: #64748b; } .pill-idle .dot { background: #94a3b8; }
    .pill-inside { background: #dcfce7; color: #15803d; } .pill-inside .dot { background: #16a34a; }
    .pill-outside { background: #fee2e2; color: #b91c1c; } .pill-outside .dot { background: #dc2626; }

    .alert-banner { display: flex; align-items: flex-start; gap: 12px; padding: 14px 16px; border-radius: 14px; margin-bottom: 14px; flex-wrap: wrap; }
    .alert-banner mat-icon { flex-shrink: 0; margin-top: 2px; }
    .alert-banner p { margin: 4px 0 0; font-size: 0.84rem; }
    .alert-amber { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; }
    .alert-red { background: #fef2f2; border: 1px solid #fca5a5; color: #991b1b; }
    .flex-1 { flex: 1; min-width: 200px; }
    .btn-reason-quick { border: none; background: #dc2626; color: #fff; padding: 8px 14px; border-radius: 8px; font-weight: 600; font-size: 0.82rem; cursor: pointer; align-self: center; }

    .empty-routes-box { display: flex; align-items: center; gap: 14px; padding: 20px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; color: #475569; }
    .empty-routes-box mat-icon { font-size: 36px; width: 36px; height: 36px; color: #94a3b8; }
    .empty-routes-box p { margin: 4px 0 0; font-size: 0.85rem; }

    .field-label { display: block; font-size: 0.82rem; font-weight: 600; color: #334155; margin-bottom: 8px; }
    .route-cards-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .route-option-card { border: 2px solid #e2e8f0; border-radius: 12px; padding: 14px; cursor: pointer; transition: all 0.2s; background: #f8fafc; display: flex; flex-direction: column; gap: 4px; }
    .route-option-card:hover { border-color: #a5b4fc; background: #fff; }
    .route-option-card.selected { border-color: #4f46e5; background: #eef2ff; box-shadow: 0 4px 12px rgba(79,70,229,0.12); }
    .route-opt-head { display: flex; align-items: center; gap: 6px; color: #1e293b; }
    .route-opt-head mat-icon { color: #4f46e5; font-size: 20px; width: 20px; height: 20px; }
    .route-desc { font-size: 0.76rem; color: #64748b; }

    .live-telemetry-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 14px; }
    .tele-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }
    .tele-label { font-size: 0.74rem; color: #64748b; font-weight: 600; text-transform: uppercase; }
    .tele-item strong { font-size: 0.96rem; color: #0f172a; }
    .text-danger { color: #dc2626 !important; }

    .live-address-bar { display: flex; align-items: center; gap: 10px; padding: 12px 14px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; margin-bottom: 16px; }
    .live-address-bar mat-icon { color: #2563eb; flex-shrink: 0; }
    .addr-text { flex: 1; font-size: 0.85rem; color: #1e3a8a; display: flex; flex-direction: column; }
    .map-link { background: #2563eb; color: #fff; text-decoration: none; padding: 6px 12px; border-radius: 8px; font-size: 0.78rem; font-weight: 600; white-space: nowrap; }

    .action-row { display: flex; gap: 10px; flex-wrap: wrap; }
    .btn-start-track { border: none; background: linear-gradient(135deg, #10b981, #059669); color: #fff; padding: 12px 24px; border-radius: 12px; font-weight: 700; font-size: 0.95rem; display: inline-flex; align-items: center; gap: 8px; cursor: pointer; box-shadow: 0 4px 14px rgba(16,185,129,0.3); }
    .btn-ping-now { border: none; background: #4f46e5; color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 600; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-add-reason-outline { border: 1px solid #4f46e5; background: #eef2ff; color: #4338ca; padding: 10px 18px; border-radius: 10px; font-weight: 600; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-stop-track { border: 1px solid #ef4444; background: #fef2f2; color: #dc2626; padding: 10px 18px; border-radius: 10px; font-weight: 600; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; margin-left: auto; }
    .btn-start-track:disabled, .btn-ping-now:disabled, .btn-stop-track:disabled { opacity: 0.6; cursor: not-allowed; }
    .auto-ping-hint { display: inline-flex; align-items: center; gap: 5px; margin-top: 12px; color: #64748b; font-size: 0.78rem; }
    .auto-ping-hint mat-icon { font-size: 15px; width: 15px; height: 15px; }

    .card-head-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .card-subtitle { margin: 0; font-size: 1rem; font-weight: 700; color: #0f172a; display: flex; align-items: center; gap: 8px; }
    .card-subtitle mat-icon { color: #4f46e5; font-size: 20px; width: 20px; height: 20px; }
    .btn-refresh-sm { border: 1px solid #cbd5e1; background: #fff; padding: 5px 10px; border-radius: 8px; font-size: 0.78rem; font-weight: 600; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
    .btn-refresh-sm mat-icon { font-size: 16px; width: 16px; height: 16px; }

    .mini-routes-list { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    .mini-route-chip { display: inline-flex; align-items: center; gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 8px 12px; border-radius: 10px; font-size: 0.82rem; }
    .mini-route-chip a { color: #4f46e5; font-weight: 600; text-decoration: none; }

    .table-wrap { overflow-x: auto; }
    .wat-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
    .wat-table th { text-align: left; padding: 10px 12px; background: #f8fafc; color: #64748b; font-size: 0.75rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; }
    .wat-table td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .map-link-sm { color: #0369a1; text-decoration: none; font-weight: 600; }
    .reason-tag { display: inline-block; background: #eef2ff; color: #4338ca; padding: 3px 9px; border-radius: 10px; font-size: 0.76rem; font-weight: 600; }
    .btn-link-add { border: 1px dashed #dc2626; background: #fef2f2; color: #dc2626; padding: 4px 10px; border-radius: 8px; font-size: 0.76rem; font-weight: 600; cursor: pointer; }
    .review-chip { padding: 3px 8px; border-radius: 10px; font-size: 0.72rem; font-weight: 700; }
    .rev-pending { background: #fef3c7; color: #b45309; }
    .rev-approved { background: #dcfce7; color: #15803d; }
    .rev-flagged { background: #fee2e2; color: #b91c1c; }
    .empty-text { color: #64748b; font-size: 0.86rem; margin: 8px 0 0; }

    /* Modal */
    .modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.65); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .modal-card { background: #fff; width: 100%; max-width: 480px; border-radius: 18px; overflow: hidden; box-shadow: 0 20px 45px rgba(0,0,0,0.3); }
    .modal-head { padding: 16px 20px; border-bottom: 1px solid #f1f5f9; display: flex; justify-content: space-between; align-items: center; }
    .modal-head h3 { margin: 0; font-size: 1.05rem; font-weight: 700; }
    .modal-head small { color: #64748b; font-size: 0.78rem; }
    .close-x { border: none; background: #f1f5f9; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .modal-body { padding: 18px 20px; }
    .reason-chips-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .reason-opt-btn { border: 1px solid #cbd5e1; background: #f8fafc; color: #334155; padding: 9px 10px; border-radius: 10px; font-size: 0.8rem; font-weight: 600; cursor: pointer; text-align: left; }
    .reason-opt-btn.active { border-color: #4f46e5; background: #eef2ff; color: #312e81; }
    .reason-textarea { width: 100%; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; font-size: 0.88rem; outline: none; box-sizing: border-box; }
    .reason-textarea:focus { border-color: #4f46e5; }
    .modal-foot { padding: 14px 20px; border-top: 1px solid #f1f5f9; display: flex; justify-content: flex-end; gap: 10px; }
    .btn-cancel { border: 1px solid #cbd5e1; background: #fff; padding: 9px 16px; border-radius: 10px; font-weight: 600; cursor: pointer; }
    .btn-submit-reason { border: none; background: #4f46e5; color: #fff; padding: 9px 18px; border-radius: 10px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-submit-reason:disabled { opacity: 0.5; cursor: not-allowed; }

    /* Today's Assigned Rides Card */
    .rides-card { border: 1.5px solid #a7f3d0; background: #f0fdf4; }
    .rides-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .rides-head h3 { margin: 2px 0 0; font-size: 1.05rem; font-weight: 800; color: #064e3b; }
    .rides-count-badge { background: #059669; color: #fff; padding: 4px 10px; border-radius: 12px; font-size: 0.74rem; font-weight: 700; }
    .ride-sched-list { display: flex; flex-direction: column; gap: 12px; }
    .ride-sched-item { background: #fff; border: 1px solid #d1fae5; border-radius: 13px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .ride-sched-item.ride-all-done { border-color: #86efac; background: #f7fee7; }
    .rs-top { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 8px; }
    .rs-progress-pill { background: #e0f2fe; color: #0369a1; padding: 4px 10px; border-radius: 10px; font-size: 0.76rem; font-weight: 800; }
    .rs-progress-pill.pill-done { background: #dcfce7; color: #15803d; }
    .rs-bar { height: 7px; background: #e2e8f0; border-radius: 6px; overflow: hidden; }
    .rs-bar-fill { height: 100%; background: linear-gradient(90deg, #10b981, #059669); border-radius: 6px; transition: width 0.3s; }
    .rs-logs-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .rs-log-chip { padding: 3px 9px; border-radius: 8px; font-size: 0.74rem; font-weight: 700; background: #f1f5f9; color: #334155; }
    .rs-log-chip.chip-done { background: #dcfce7; color: #15803d; }
    .rs-log-chip.chip-live { background: #fef3c7; color: #b45309; }
    .rs-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .btn-start-ride { border: none; background: linear-gradient(135deg, #059669, #0d9488); color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 700; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-complete-ride { border: none; background: linear-gradient(135deg, #2563eb, #4f46e5); color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 700; font-size: 0.86rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    .btn-start-ride:disabled, .btn-complete-ride:disabled { opacity: 0.55; cursor: not-allowed; }
    .done-banner { font-size: 0.84rem; font-weight: 800; color: #15803d; }

    @media (max-width: 768px) {
      .wat-page { padding: 12px; }
      .live-telemetry-grid { grid-template-columns: repeat(2, 1fr); }
      .action-row button, .btn-start-ride, .btn-complete-ride { width: 100%; justify-content: center; margin-left: 0; }
      .reason-chips-grid { grid-template-columns: 1fr; }
    }
  `]
})
export class EssWorkAreaTrackingComponent implements OnInit, OnDestroy {
  private trackingService = inject(WorkAreaTrackingService);
  private faceService = inject(FaceRecognitionService);
  private snackBar = inject(MatSnackBar);

  readonly reasonCategories = REASON_CATEGORIES;
  readonly currentDevice: DeviceIdentity = this.trackingService.getDeviceIdentity();

  isLoading = signal<boolean>(true);
  isSubmitting = signal<boolean>(false);
  isPinging = signal<boolean>(false);
  isSavingReason = signal<boolean>(false);
  rideSubmittingId = signal<string | null>(null);

  assignedRoutes = signal<AssignedWorkAreaRoute[]>([]);
  todayRideSchedules = signal<any[]>([]);
  activeSession = signal<any | null>(null);
  openExit = signal<any | null>(null);
  todayExits = signal<any[]>([]);
  selectedRouteId = signal<string>('ALL');

  // Reason Modal State
  showReasonModal = signal<boolean>(false);
  targetExitId = signal<string | undefined>(undefined);
  reasonCategory = signal<string>('Client Visit / Meeting');
  reasonRemarks = signal<string>('');

  isTrackingActive = computed(() => this.activeSession()?.status === 'active');

  activeRouteDisplayName = computed(() => {
    const sess = this.activeSession();
    if (!sess) return '—';
    if (sess.route_mode === 'all' || !sess.work_area_id) {
      return `All Assigned Routes (${this.assignedRoutes().length})`;
    }
    return sess.route_name || this.assignedRoutes().find((r) => r.id === sess.work_area_id)?.route_name || 'Assigned Route';
  });

  private pingTimer: any = null;
  private hasAutoPromptedExitId: string | null = null;

  ngOnInit(): void {
    this.loadStatus();
  }

  ngOnDestroy(): void {
    this.clearPingTimer();
  }

  loadStatus(): void {
    this.isLoading.set(true);
    this.trackingService.getMyStatus().subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res?.success && res.data) {
          const routes: AssignedWorkAreaRoute[] = res.data.assignedRoutes || [];
          this.assignedRoutes.set(routes);
          this.todayRideSchedules.set(res.data.todayRideSchedules || []);
          this.activeSession.set(res.data.activeSession || null);
          this.openExit.set(res.data.openExit || null);
          this.todayExits.set(res.data.todayExits || []);

          if (routes.length === 1) {
            this.selectedRouteId.set(routes[0].id);
          } else if (routes.length > 1 && this.selectedRouteId() !== 'ALL' && !routes.some((r) => r.id === this.selectedRouteId())) {
            this.selectedRouteId.set('ALL');
          }

          if (res.data.activeSession?.status === 'active') {
            this.startPingTimer();
          } else {
            this.clearPingTimer();
          }
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        this.snackBar.open(err?.error?.message || 'Failed to load Work Area status', 'OK', { duration: 3500 });
      }
    });
  }

  async startWorkAreaTracking(): Promise<void> {
    if (this.assignedRoutes().length === 0) {
      this.snackBar.open('No assigned route available.', 'OK', { duration: 3000 });
      return;
    }

    this.isSubmitting.set(true);
    try {
      const coords: GeoCoordinates = await this.faceService.getCurrentPosition(true);
      const dev = this.trackingService.getDeviceIdentity();

      this.trackingService.startTracking({
        workAreaId: this.selectedRouteId(),
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        address: coords.address,
        deviceId: dev.deviceId,
        deviceName: dev.deviceName,
        devicePlatform: dev.devicePlatform,
        userAgent: dev.userAgent
      }).subscribe({
        next: (res) => {
          this.isSubmitting.set(false);
          if (res?.success && res.data) {
            this.snackBar.open(res.message || 'Work Area Tracking started!', 'OK', { duration: 4500 });
            this.loadStatus();
            if (res.data.promptReason && res.data.openExit) {
              this.openReasonModal(res.data.openExit);
            }
          }
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.snackBar.open(err?.error?.message || 'Failed to start tracking', 'OK', { duration: 4000 });
        }
      });
    } catch (err: any) {
      this.isSubmitting.set(false);
      this.snackBar.open(err?.message || 'Please allow GPS Location access to start tracking.', 'OK', { duration: 4500 });
    }
  }

  async sendManualPing(isAuto = false): Promise<void> {
    if (!this.isTrackingActive() || this.isPinging()) return;
    this.isPinging.set(true);

    try {
      const coords: GeoCoordinates = await this.faceService.getCurrentPosition(true);
      const dev = this.trackingService.getDeviceIdentity();

      this.trackingService.recordPing({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        address: coords.address,
        deviceId: dev.deviceId,
        deviceName: dev.deviceName,
        devicePlatform: dev.devicePlatform,
        userAgent: dev.userAgent
      }).subscribe({
        next: (res) => {
          this.isPinging.set(false);
          if (res?.success && res.data) {
            if (!res.data.trackingActive) {
              this.clearPingTimer();
              this.activeSession.set(null);
              return;
            }
            this.activeSession.set({
              ...this.activeSession(),
              ...res.data.session
            });
            this.openExit.set(res.data.openExit || null);

            if (!isAuto) {
              const statusTxt = res.data.evaluation?.isOutside
                ? `🚨 Outside Work Area (${res.data.evaluation.distanceM}m away) — Admin Notified`
                : `✅ Inside Work Area (${res.data.evaluation.distanceM}m)`;
              this.snackBar.open(statusTxt, 'OK', { duration: 4000 });
            }

            if (res.data.promptReason && res.data.openExit && this.hasAutoPromptedExitId !== res.data.openExit.id) {
              this.hasAutoPromptedExitId = res.data.openExit.id;
              this.openReasonModal(res.data.openExit);
            }

            if (res.data.eventTriggered) {
              this.loadStatus();
            }
          }
        },
        error: () => {
          this.isPinging.set(false);
        }
      });
    } catch (err: any) {
      this.isPinging.set(false);
      if (!isAuto) {
        this.snackBar.open(err?.message || 'Could not acquire GPS location', 'OK', { duration: 3500 });
      }
    }
  }

  async stopWorkAreaTracking(): Promise<void> {
    this.isSubmitting.set(true);
    let coords: GeoCoordinates | null = null;
    try {
      coords = await this.faceService.getCurrentPosition(false);
    } catch {
      // Stop cleanly even if GPS times out
    }

    this.trackingService.stopTracking({
      latitude: coords?.latitude,
      longitude: coords?.longitude,
      address: coords?.address
    }).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.clearPingTimer();
        this.snackBar.open('Work Area Tracking stopped.', 'OK', { duration: 3500 });
        this.loadStatus();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.snackBar.open(err?.error?.message || 'Failed to stop tracking', 'OK', { duration: 3500 });
      }
    });
  }

  openReasonModal(exitRecord?: any): void {
    const target = exitRecord || this.openExit();
    this.targetExitId.set(target?.id);
    this.reasonCategory.set(target?.reason_category || 'Client Visit / Meeting');
    this.reasonRemarks.set(target?.reason_remarks || '');
    this.showReasonModal.set(true);
  }

  closeReasonModal(): void {
    this.showReasonModal.set(false);
  }

  saveReason(): void {
    if (!this.reasonCategory()) return;
    this.isSavingReason.set(true);
    this.trackingService.submitReason({
      exitId: this.targetExitId(),
      reasonCategory: this.reasonCategory(),
      reasonRemarks: this.reasonRemarks()
    }).subscribe({
      next: (res) => {
        this.isSavingReason.set(false);
        this.showReasonModal.set(false);
        this.snackBar.open(res?.message || 'Reason submitted to Admin!', 'OK', { duration: 4000 });
        this.loadStatus();
      },
      error: (err) => {
        this.isSavingReason.set(false);
        this.snackBar.open(err?.error?.message || 'Failed to submit reason', 'OK', { duration: 3500 });
      }
    });
  }

  async startNextRide(schedule: any): Promise<void> {
    this.rideSubmittingId.set(schedule.id);
    try {
      const coords: GeoCoordinates = await this.faceService.getCurrentPosition(true);
      const dev = this.trackingService.getDeviceIdentity();
      this.trackingService.startRide({
        scheduleId: schedule.id,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        address: coords.address,
        deviceId: dev.deviceId,
        deviceName: dev.deviceName,
        devicePlatform: dev.devicePlatform,
        userAgent: dev.userAgent
      }).subscribe({
        next: (res) => {
          this.rideSubmittingId.set(null);
          this.snackBar.open(res?.message || 'Ride started!', 'OK', { duration: 4000 });
          this.loadStatus();
        },
        error: (err) => {
          this.rideSubmittingId.set(null);
          this.snackBar.open(err?.error?.message || 'Failed to start ride', 'OK', { duration: 4000 });
        }
      });
    } catch (err: any) {
      this.rideSubmittingId.set(null);
      this.snackBar.open(err?.message || 'Please allow GPS Location access to start a ride.', 'OK', { duration: 4000 });
    }
  }

  async completeCurrentRide(schedule: any): Promise<void> {
    if (!schedule?.active_ride) return;
    this.rideSubmittingId.set(schedule.id);
    let coords: GeoCoordinates | null = null;
    try {
      coords = await this.faceService.getCurrentPosition(true);
    } catch {
      // Allow completion even if GPS is slow
    }

    this.trackingService.completeRide({
      rideId: schedule.active_ride.id,
      scheduleId: schedule.id,
      latitude: coords?.latitude,
      longitude: coords?.longitude,
      address: coords?.address
    }).subscribe({
      next: (res) => {
        this.rideSubmittingId.set(null);
        this.snackBar.open(res?.message || 'Ride completed!', 'OK', { duration: 4500 });
        this.loadStatus();
      },
      error: (err) => {
        this.rideSubmittingId.set(null);
        this.snackBar.open(err?.error?.message || 'Failed to complete ride', 'OK', { duration: 4000 });
      }
    });
  }

  private startPingTimer(): void {
    this.clearPingTimer();
    this.pingTimer = setInterval(() => {
      this.sendManualPing(true);
    }, 60000); // Every 60 seconds while active
  }

  private clearPingTimer(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }
}
