import { Component, OnInit, OnDestroy, inject, signal, computed, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { environment } from '../../../../../environments/environment';
import { AuthService } from '../../../../core/services/auth.service';
import { FaceRecognitionService, GeoCoordinates } from '../../../../core/services/face-recognition.service';
import { isManagementRole, isSuperAdminRole } from '../../../../core/enums/roles.enum';

export interface WorkLocationLog {
  id: string;
  employee_id: string;
  employee_code?: string;
  employee_name?: string;
  first_name?: string;
  last_name?: string;
  user_role?: string;
  branch_name?: string;
  company_name?: string;
  department_name?: string;
  work_date: string;
  task_title?: string;
  before_photo?: string | null;
  before_time?: string | null;
  before_timestamp?: string | null;
  before_lat?: number | null;
  before_lng?: number | null;
  before_address?: string | null;
  before_remarks?: string | null;
  after_photo?: string | null;
  after_time?: string | null;
  after_timestamp?: string | null;
  after_lat?: number | null;
  after_lng?: number | null;
  after_address?: string | null;
  after_remarks?: string | null;
  status: 'in_progress' | 'completed';
  created_at: string;
  updated_at: string;
}

@Component({
  selector: 'app-work-location',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule
  ],
  template: `
    <div class="work-loc-page">

      <!-- Top Hero Header -->
      <div class="hero-banner">
        <div class="hero-left">
          <div class="hero-icon">
            <mat-icon>add_a_photo</mat-icon>
          </div>
          <div>
            <h1 class="hero-title">Work Location Photo & GPS Tracker</h1>
            <p class="hero-subtitle">
              Capture live <strong>Before Work</strong> & <strong>After Work</strong> site photos with Front/Back Camera, GPS Location & Exact Indian Standard Time (IST)
            </p>
          </div>
        </div>

        <div class="hero-right">
          <div class="ist-clock-badge">
            <mat-icon>schedule</mat-icon>
            <div class="clock-text">
              <span class="clock-label">EXACT INDIAN TIME (IST)</span>
              <span class="clock-value">{{ liveIstString() }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Quick Action Bar: Capture Before / After -->
      <div class="action-cards-grid">
        <div class="capture-action-card before-card" (click)="openCameraModal('BEFORE')">
          <div class="card-badge">STEP 1 • START WORK</div>
          <div class="card-main">
            <div class="card-icon-circle before-icon">
              <mat-icon>photo_camera</mat-icon>
            </div>
            <div class="card-info">
              <h3>Capture "Before Work" Photo</h3>
              <p>
                @if (isAdminUser()) {
                  Take live site / group work photo for employees under your branch or company with live GPS & IST time (no need to enter employee names)
                } @else {
                  Take site photo before starting work with live GPS & Indian Time stamp
                }
              </p>
            </div>
          </div>
          <button mat-flat-button class="action-btn before-btn" type="button">
            <mat-icon>camera_alt</mat-icon>
            Open Camera (Before Work)
          </button>
        </div>

        <div class="capture-action-card after-card" (click)="openCameraModal('AFTER', latestOpenLog())">
          <div class="card-badge">STEP 2 • COMPLETE WORK</div>
          <div class="card-main">
            <div class="card-icon-circle after-icon">
              <mat-icon>task_alt</mat-icon>
            </div>
            <div class="card-info">
              <h3>Capture "After Work" Photo</h3>
              <p>
                @if (latestOpenLog()) {
                  Complete pending work photo started at {{ latestOpenLog()?.before_time }}
                } @else if (isAdminUser()) {
                  Take live completion photo for your branch / company site work with live GPS & IST time
                } @else {
                  Take photo after completing work with live GPS & Indian Time stamp
                }
              </p>
            </div>
          </div>
          <button mat-flat-button class="action-btn after-btn" type="button">
            <mat-icon>verified</mat-icon>
            Open Camera (After Work)
          </button>
        </div>
      </div>

      <!-- Mode Tabs & Filters (Admins see All Employees + My Uploads; Employees see My Uploads) -->
      <div class="toolbar-card">
        <div class="tabs-group">
          @if (isAdminUser()) {
            <button
              type="button"
              class="tab-pill"
              [class.active]="activeTab() === 'ALL'"
              (click)="switchTab('ALL')">
              <mat-icon>groups</mat-icon>
              <span>{{ isSuperAdmin() ? 'All Employees & Admins Work Photos' : 'Branch / Company Work Photos' }}</span>
              <span class="count-chip">{{ allLogs().length }}</span>
            </button>
          }
          <button
            type="button"
            class="tab-pill"
            [class.active]="activeTab() === 'MY'"
            (click)="switchTab('MY')">
            <mat-icon>person_pin_circle</mat-icon>
            <span>My Work Location Photos</span>
            <span class="count-chip">{{ myLogs().length }}</span>
          </button>
        </div>

        <div class="filters-group">
          @if (activeTab() === 'ALL' && isAdminUser()) {
            <div class="search-box">
              <mat-icon>search</mat-icon>
              <input
                type="text"
                placeholder="Search employee, ID, location, task..."
                [(ngModel)]="searchQuery"
                (input)="loadLogs()" />
            </div>
          }

          <div class="date-box">
            <mat-icon>event</mat-icon>
            <input
              type="date"
              [(ngModel)]="selectedDate"
              (change)="loadLogs()" />
            @if (selectedDate) {
              <button type="button" class="clear-btn" (click)="clearDateFilter()" matTooltip="Show All Dates">
                <mat-icon>close</mat-icon>
              </button>
            }
          </div>

          <select class="status-select" [(ngModel)]="selectedStatus" (change)="loadLogs()">
            <option value="">All Status</option>
            <option value="in_progress">In Progress (Before Only)</option>
            <option value="completed">Completed (Before & After)</option>
          </select>

          <button mat-stroked-button type="button" class="refresh-btn" (click)="loadLogs()">
            <mat-icon>refresh</mat-icon>
            Refresh
          </button>
        </div>
      </div>

      <!-- Logs List / Grid -->
      @if (isLoading()) {
        <div class="loading-box">
          <mat-spinner diameter="40"></mat-spinner>
          <span>Loading Work Location Photos & GPS Logs...</span>
        </div>
      } @else if (displayedLogs().length === 0) {
        <div class="empty-box">
          <div class="empty-icon"><mat-icon>Burst_mode</mat-icon><mat-icon>add_location_alt</mat-icon></div>
          <h3>No Work Location Photos Found</h3>
          <p>Click <strong>"Open Camera (Before Work)"</strong> above to capture your first work site photo with live GPS & Indian Time.</p>
        </div>
      } @else {
        <div class="logs-grid">
          @for (log of displayedLogs(); track log.id) {
            <div class="work-log-card">

              <!-- Card Header: Employee Info & Status -->
              <div class="log-card-header">
                <div class="emp-meta">
                  <div class="emp-avatar">
                    {{ (log.employee_name || log.first_name || 'U').charAt(0).toUpperCase() }}
                  </div>
                  <div>
                    <div class="emp-name-row">
                      <span class="emp-name">{{ log.employee_name || (log.first_name + ' ' + log.last_name) }}</span>
                      @if (log.employee_code) {
                        <span class="emp-code">{{ log.employee_code }}</span>
                      }
                      @if (log.user_role) {
                        <span class="role-tag">{{ log.user_role }}</span>
                      }
                    </div>
                    <div class="emp-sub-row">
                      @if (log.branch_name) {
                        <span><mat-icon>store</mat-icon> {{ log.branch_name }}</span>
                      }
                      @if (log.task_title) {
                        <span class="task-pill"><mat-icon>work_outline</mat-icon> {{ log.task_title }}</span>
                      }
                    </div>
                  </div>
                </div>

                <div class="header-right-actions">
                  <span class="status-pill" [class.completed]="log.status === 'completed'" [class.pending]="log.status !== 'completed'">
                    <mat-icon>{{ log.status === 'completed' ? 'check_circle' : 'pending' }}</mat-icon>
                    {{ log.status === 'completed' ? 'Work Completed' : 'In Progress' }}
                  </span>
                  <button
                    type="button"
                    class="delete-icon-btn"
                    matTooltip="Delete Record"
                    (click)="deleteLog(log)">
                    <mat-icon>delete_outline</mat-icon>
                  </button>
                </div>
              </div>

              <!-- Side-by-Side Before & After Photos -->
              <div class="photos-comparison-grid">

                <!-- BEFORE WORK PHOTO BOX -->
                <div class="photo-slot before-slot">
                  <div class="slot-header">
                    <span class="stage-tag before-tag">
                      <mat-icon>play_circle</mat-icon> BEFORE WORK
                    </span>
                    @if (log.before_time) {
                      <span class="time-stamp"><mat-icon>schedule</mat-icon> {{ log.before_time }}</span>
                    }
                  </div>

                  @if (log.before_photo) {
                    <div class="photo-preview-wrap" (click)="openPhotoPreview(log.before_photo!, 'Before Work — ' + (log.employee_name || ''), log.before_time, log.before_address, log.before_lat, log.before_lng)">
                      <img [src]="log.before_photo" alt="Before Work Photo" />
                      <div class="zoom-hint"><mat-icon>zoom_in</mat-icon> View Full Photo</div>
                    </div>
                    <div class="geo-meta-box">
                      <div class="geo-line">
                        <mat-icon>place</mat-icon>
                        <span>{{ log.before_address || (log.before_lat + ', ' + log.before_lng) }}</span>
                      </div>
                      @if (log.before_lat && log.before_lng) {
                        <div class="coord-line">
                          <span>GPS: {{ log.before_lat }}, {{ log.before_lng }}</span>
                          <a
                            [href]="'https://www.google.com/maps?q=' + log.before_lat + ',' + log.before_lng"
                            target="_blank"
                            rel="noopener"
                            class="map-link">
                            <mat-icon>open_in_new</mat-icon> View Map
                          </a>
                        </div>
                      }
                      @if (log.before_remarks) {
                        <div class="remarks-line">
                          <mat-icon>notes</mat-icon> {{ log.before_remarks }}
                        </div>
                      }
                    </div>
                  } @else {
                    <div class="missing-photo-box">
                      <mat-icon>add_a_photo</mat-icon>
                      <span>No Before Photo Uploaded</span>
                      <button
                        mat-stroked-button
                        color="primary"
                        type="button"
                        (click)="openCameraModal('BEFORE', log)">
                        Capture Before Photo
                      </button>
                    </div>
                  }
                </div>

                <!-- AFTER WORK PHOTO BOX -->
                <div class="photo-slot after-slot">
                  <div class="slot-header">
                    <span class="stage-tag after-tag">
                      <mat-icon>check_circle</mat-icon> AFTER WORK
                    </span>
                    @if (log.after_time) {
                      <span class="time-stamp"><mat-icon>schedule</mat-icon> {{ log.after_time }}</span>
                    }
                  </div>

                  @if (log.after_photo) {
                    <div class="photo-preview-wrap" (click)="openPhotoPreview(log.after_photo!, 'After Work — ' + (log.employee_name || ''), log.after_time, log.after_address, log.after_lat, log.after_lng)">
                      <img [src]="log.after_photo" alt="After Work Photo" />
                      <div class="zoom-hint"><mat-icon>zoom_in</mat-icon> View Full Photo</div>
                    </div>
                    <div class="geo-meta-box">
                      <div class="geo-line">
                        <mat-icon>place</mat-icon>
                        <span>{{ log.after_address || (log.after_lat + ', ' + log.after_lng) }}</span>
                      </div>
                      @if (log.after_lat && log.after_lng) {
                        <div class="coord-line">
                          <span>GPS: {{ log.after_lat }}, {{ log.after_lng }}</span>
                          <a
                            [href]="'https://www.google.com/maps?q=' + log.after_lat + ',' + log.after_lng"
                            target="_blank"
                            rel="noopener"
                            class="map-link">
                            <mat-icon>open_in_new</mat-icon> View Map
                          </a>
                        </div>
                      }
                      @if (log.after_remarks) {
                        <div class="remarks-line">
                          <mat-icon>notes</mat-icon> {{ log.after_remarks }}
                        </div>
                      }
                    </div>
                  } @else {
                    <div class="missing-photo-box pending-after">
                      <mat-icon>pending_actions</mat-icon>
                      <span>Work in Progress — Upload After Photo upon completion</span>
                      <button
                        mat-flat-button
                        class="upload-after-inline-btn"
                        type="button"
                        (click)="openCameraModal('AFTER', log)">
                        <mat-icon>photo_camera</mat-icon>
                        Capture & Upload After Photo
                      </button>
                    </div>
                  }
                </div>

              </div>
            </div>
          }
        </div>
      }

      <!-- CAMERA & LIVE GPS CAPTURE MODAL -->
      @if (showCameraModal()) {
        <div class="camera-modal-backdrop" (click)="closeCameraModal()">
          <div class="camera-modal-card" (click)="$event.stopPropagation()">

            <div class="modal-top-bar" [class.after-mode]="captureStage() === 'AFTER'">
              <div class="modal-title-group">
                <mat-icon>{{ captureStage() === 'BEFORE' ? 'photo_camera' : 'task_alt' }}</mat-icon>
                <div>
                  <h3>{{ captureStage() === 'BEFORE' ? 'Capture "Before Work" Photo' : 'Capture "After Work" Photo' }}</h3>
                  <span>Live Camera + GPS Location + Exact Indian Time (IST)</span>
                </div>
              </div>
              <button type="button" class="close-modal-btn" (click)="closeCameraModal()">
                <mat-icon>close</mat-icon>
              </button>
            </div>

            <div class="modal-body-content">

              <!-- Stage Switcher inside Modal -->
              <div class="stage-toggle-row">
                <button
                  type="button"
                  class="stage-switch-btn"
                  [class.active-before]="captureStage() === 'BEFORE'"
                  (click)="setCaptureStage('BEFORE')">
                  <mat-icon>play_circle</mat-icon> Before Work Photo
                </button>
                <button
                  type="button"
                  class="stage-switch-btn"
                  [class.active-after]="captureStage() === 'AFTER'"
                  (click)="setCaptureStage('AFTER')">
                  <mat-icon>check_circle</mat-icon> After Work Photo
                </button>
              </div>

              <!-- Camera Viewport or Captured Image Preview -->
              <div class="camera-viewport-container">
                @if (!capturedPhotoDataUrl()) {
                  <video
                    #workVideo
                    autoplay
                    playsinline
                    muted
                    [class.mirrored]="cameraFacingMode() === 'user'">
                  </video>
                } @else {
                  <img [src]="capturedPhotoDataUrl()" class="captured-preview-img" alt="Captured Work Location" />
                }

                <!-- Floating Top Camera Switch Button (Front / Back) -->
                @if (!capturedPhotoDataUrl()) {
                  <button
                    type="button"
                    class="switch-cam-floating-btn"
                    (click)="toggleCameraFacingMode()">
                    <mat-icon>flip_camera_ios</mat-icon>
                    <span>{{ cameraFacingMode() === 'environment' ? 'Back Camera (Switch to Front)' : 'Front Camera (Switch to Back)' }}</span>
                  </button>
                }

                <!-- Live Overlay Stamp on Camera (Time + GPS + Stage + Uploader Name) -->
                <div class="live-camera-stamp-overlay">
                  <div class="stamp-badge-row">
                    <span class="stamp-stage" [class.after]="captureStage() === 'AFTER'">
                      {{ captureStage() }} WORK • {{ uploaderDisplayName() }}
                    </span>
                    <span class="stamp-ist">
                      <mat-icon>schedule</mat-icon> {{ liveIstString() }}
                    </span>
                  </div>
                  <div class="stamp-geo-row">
                    <mat-icon>location_on</mat-icon>
                    @if (geoCoords()) {
                      <span>
                        {{ geoCoords()?.address || (geoCoords()?.latitude + ', ' + geoCoords()?.longitude) }}
                        ({{ geoCoords()?.latitude }}, {{ geoCoords()?.longitude }})
                      </span>
                    } @else if (geoError()) {
                      <span class="text-warn">{{ geoError() }}</span>
                    } @else {
                      <span>Fetching live GPS coordinates...</span>
                    }
                  </div>
                </div>
              </div>

              <!-- GPS Status Bar -->
              <div class="gps-status-strip" [class.gps-ok]="!!geoCoords()" [class.gps-err]="!!geoError()">
                <div class="gps-left">
                  <mat-icon>{{ geoCoords() ? 'my_location' : 'location_searching' }}</mat-icon>
                  @if (geoCoords()) {
                    <div>
                      <strong>GPS Locked: {{ geoCoords()?.latitude }}, {{ geoCoords()?.longitude }}</strong>
                      <div class="gps-addr">{{ geoCoords()?.address }}</div>
                    </div>
                  } @else if (geoError()) {
                    <span>{{ geoError() }}</span>
                  } @else {
                    <span>Detecting exact GPS location...</span>
                  }
                </div>
                <button type="button" class="retry-gps-btn" (click)="fetchLiveGps(true)">
                  <mat-icon>refresh</mat-icon> Refresh GPS
                </button>
              </div>

              <!-- Live GPS Only Info Banner (No Employee Selection Needed) -->
              @if (isAdminUser()) {
                <div class="admin-group-site-banner">
                  <mat-icon>groups</mat-icon>
                  <span>
                    <strong>Site / Team Work Photo Mode:</strong> Capture live <strong>{{ captureStage() }} WORK</strong> photo for employees working at this site with <strong>Live GPS Location & IST Time</strong> only — no need to enter multiple employee names.
                  </span>
                </div>
              }

              <!-- Optional Task Name & Remarks -->
              <div class="form-inputs-row">
                <div class="input-group">
                  <label>Work / Site Location Note (Optional)</label>
                  <input
                    type="text"
                    placeholder="Optional site/work note (leave blank for GPS only)..."
                    [(ngModel)]="taskTitleInput" />
                </div>
                <div class="input-group">
                  <label>Remarks (Optional)</label>
                  <input
                    type="text"
                    placeholder="Optional remarks..."
                    [(ngModel)]="remarksInput" />
                </div>
              </div>

              <!-- Action Buttons: Take Photo / Retake / Upload -->
              <div class="modal-footer-btns">
                @if (!capturedPhotoDataUrl()) {
                  <button
                    mat-flat-button
                    type="button"
                    class="snap-photo-btn"
                    [disabled]="!!cameraError()"
                    (click)="capturePhotoWithWatermark()">
                    <mat-icon>camera</mat-icon>
                    TAKE PHOTO NOW
                  </button>
                } @else {
                  <button
                    mat-stroked-button
                    type="button"
                    class="retake-btn"
                    [disabled]="isUploading()"
                    (click)="retakePhoto()">
                    <mat-icon>replay</mat-icon>
                    Retake Photo
                  </button>

                  <button
                    mat-flat-button
                    type="button"
                    class="upload-confirm-btn"
                    [disabled]="isUploading() || !geoCoords()"
                    (click)="uploadCapturedPhoto()">
                    @if (isUploading()) {
                      <mat-spinner diameter="20"></mat-spinner>
                      <span>Uploading...</span>
                    } @else {
                      <mat-icon>cloud_upload</mat-icon>
                      <span>UPLOAD {{ captureStage() }} WORK PHOTO</span>
                    }
                  </button>
                }
              </div>

            </div>
          </div>
        </div>
      }

      <!-- FULL PHOTO LIGHTBOX MODAL -->
      @if (previewPhoto()) {
        <div class="camera-modal-backdrop" (click)="previewPhoto.set(null)">
          <div class="lightbox-card" (click)="$event.stopPropagation()">
            <div class="lightbox-header">
              <div>
                <h4>{{ previewPhoto()?.title }}</h4>
                @if (previewPhoto()?.time) {
                  <span class="lightbox-sub"><mat-icon>schedule</mat-icon> {{ previewPhoto()?.time }}</span>
                }
              </div>
              <button type="button" class="close-modal-btn" (click)="previewPhoto.set(null)">
                <mat-icon>close</mat-icon>
              </button>
            </div>
            <div class="lightbox-body">
              <img [src]="previewPhoto()?.url" alt="Work Location Full View" />
            </div>
            @if (previewPhoto()?.address || previewPhoto()?.lat) {
              <div class="lightbox-footer">
                <div>
                  <mat-icon>location_on</mat-icon>
                  <span>{{ previewPhoto()?.address }} ({{ previewPhoto()?.lat }}, {{ previewPhoto()?.lng }})</span>
                </div>
                @if (previewPhoto()?.lat && previewPhoto()?.lng) {
                  <a
                    [href]="'https://www.google.com/maps?q=' + previewPhoto()?.lat + ',' + previewPhoto()?.lng"
                    target="_blank"
                    rel="noopener"
                    class="map-btn">
                    Open in Google Maps ↗
                  </a>
                }
              </div>
            }
          </div>
        </div>
      }

    </div>
  `,
  styles: [`
    .work-loc-page {
      padding: 20px;
      max-width: 1360px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .hero-banner {
      background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
      color: #fff;
      border-radius: 16px;
      padding: 22px 26px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 16px;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.18);
    }

    .hero-left {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .hero-icon {
      width: 54px;
      height: 54px;
      border-radius: 14px;
      background: rgba(56, 189, 248, 0.18);
      border: 1px solid rgba(56, 189, 248, 0.4);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .hero-icon mat-icon {
      font-size: 28px;
      width: 28px;
      height: 28px;
      color: #38bdf8;
    }

    .hero-title {
      margin: 0 0 4px 0;
      font-size: 1.35rem;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    .hero-subtitle {
      margin: 0;
      font-size: 0.88rem;
      color: #cbd5e1;
    }

    .ist-clock-badge {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 12px;
      padding: 10px 16px;
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .ist-clock-badge mat-icon {
      color: #34d399;
    }

    .clock-text {
      display: flex;
      flex-direction: column;
    }

    .clock-label {
      font-size: 0.68rem;
      font-weight: 700;
      color: #94a3b8;
      letter-spacing: 0.06em;
    }

    .clock-value {
      font-size: 0.95rem;
      font-weight: 700;
      color: #f8fafc;
      font-variant-numeric: tabular-nums;
    }

    /* Quick Action Cards */
    .action-cards-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 18px;
    }

    .capture-action-card {
      background: #fff;
      border-radius: 16px;
      padding: 20px;
      border: 2px solid #e2e8f0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 16px;
      cursor: pointer;
      transition: all 0.2s ease;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
    }

    .capture-action-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 10px 24px rgba(15, 23, 42, 0.1);
    }

    .before-card {
      border-color: rgba(37, 99, 235, 0.25);
      background: linear-gradient(180deg, #eff6ff 0%, #ffffff 60%);
    }

    .after-card {
      border-color: rgba(16, 185, 129, 0.28);
      background: linear-gradient(180deg, #ecfdf5 0%, #ffffff 60%);
    }

    .card-badge {
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #475569;
    }

    .card-main {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .card-icon-circle {
      width: 52px;
      height: 52px;
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .before-icon {
      background: #dbeafe;
      color: #1d4ed8;
    }

    .after-icon {
      background: #d1fae5;
      color: #047857;
    }

    .card-info h3 {
      margin: 0 0 4px 0;
      font-size: 1.1rem;
      font-weight: 700;
      color: #0f172a;
    }

    .card-info p {
      margin: 0;
      font-size: 0.85rem;
      color: #64748b;
    }

    .action-btn {
      width: 100%;
      height: 44px;
      border-radius: 10px !important;
      font-weight: 700 !important;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .before-btn {
      background: #2563eb !important;
      color: #fff !important;
    }

    .after-btn {
      background: #059669 !important;
      color: #fff !important;
    }

    /* Toolbar */
    .toolbar-card {
      background: #fff;
      border-radius: 14px;
      padding: 14px 18px;
      border: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 14px;
    }

    .tabs-group {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .tab-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 9px 16px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      transition: all 0.15s;
    }

    .tab-pill.active {
      background: #1e293b;
      color: #fff;
      border-color: #1e293b;
    }

    .count-chip {
      background: rgba(255, 255, 255, 0.2);
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.75rem;
    }

    .tab-pill:not(.active) .count-chip {
      background: #e2e8f0;
      color: #0f172a;
    }

    .filters-group {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .search-box, .date-box {
      display: flex;
      align-items: center;
      gap: 6px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 6px 12px;
    }

    .search-box input, .date-box input {
      border: none;
      background: transparent;
      outline: none;
      font-size: 0.86rem;
      color: #0f172a;
    }

    .search-box input {
      min-width: 210px;
    }

    .clear-btn {
      border: none;
      background: transparent;
      cursor: pointer;
      padding: 0;
      display: flex;
      color: #64748b;
    }

    .status-select {
      height: 36px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      padding: 0 12px;
      font-size: 0.86rem;
      color: #0f172a;
    }

    /* Logs Grid */
    .logs-grid {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .work-log-card {
      background: #fff;
      border-radius: 16px;
      border: 1px solid #e2e8f0;
      padding: 18px 20px;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
    }

    .log-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding-bottom: 14px;
      border-bottom: 1px solid #f1f5f9;
      margin-bottom: 16px;
    }

    .emp-meta {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .emp-avatar {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: linear-gradient(135deg, #2563eb, #1d4ed8);
      color: #fff;
      font-weight: 700;
      font-size: 1.1rem;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .emp-name-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .emp-name {
      font-weight: 700;
      font-size: 1rem;
      color: #0f172a;
    }

    .emp-code {
      background: #f1f5f9;
      color: #475569;
      font-size: 0.75rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
    }

    .role-tag {
      background: #ede9fe;
      color: #6d28d9;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
    }

    .emp-sub-row {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 4px;
      font-size: 0.82rem;
      color: #64748b;
    }

    .emp-sub-row span {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .emp-sub-row mat-icon {
      font-size: 15px;
      width: 15px;
      height: 15px;
    }

    .task-pill {
      color: #0f172a;
      font-weight: 600;
    }

    .header-right-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 700;
    }

    .status-pill.completed {
      background: #dcfce7;
      color: #15803d;
    }

    .status-pill.pending {
      background: #fef3c7;
      color: #b45309;
    }

    .status-pill mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }

    .delete-icon-btn {
      border: 1px solid #fee2e2;
      background: #fef2f2;
      color: #dc2626;
      border-radius: 8px;
      width: 34px;
      height: 34px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    /* Before & After Comparison Grid */
    .photos-comparison-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
    }

    .photo-slot {
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 14px;
      background: #f8fafc;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .before-slot {
      border-top: 4px solid #2563eb;
    }

    .after-slot {
      border-top: 4px solid #059669;
    }

    .slot-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }

    .stage-tag {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.76rem;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: 6px;
    }

    .before-tag {
      background: #dbeafe;
      color: #1e40af;
    }

    .after-tag {
      background: #d1fae5;
      color: #065f46;
    }

    .stage-tag mat-icon {
      font-size: 15px;
      width: 15px;
      height: 15px;
    }

    .time-stamp {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.78rem;
      font-weight: 700;
      color: #334155;
    }

    .time-stamp mat-icon {
      font-size: 15px;
      width: 15px;
      height: 15px;
      color: #0284c7;
    }

    .photo-preview-wrap {
      position: relative;
      width: 100%;
      height: 250px;
      border-radius: 10px;
      overflow: hidden;
      background: #0f172a;
      cursor: pointer;
    }

    .photo-preview-wrap img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .zoom-hint {
      position: absolute;
      right: 10px;
      bottom: 10px;
      background: rgba(15, 23, 42, 0.78);
      color: #fff;
      font-size: 0.74rem;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .zoom-hint mat-icon {
      font-size: 15px;
      width: 15px;
      height: 15px;
    }

    .geo-meta-box {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 0.82rem;
    }

    .geo-line {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      color: #0f172a;
      font-weight: 600;
    }

    .geo-line mat-icon {
      font-size: 17px;
      width: 17px;
      height: 17px;
      color: #ef4444;
      flex-shrink: 0;
      margin-top: 1px;
    }

    .coord-line {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      color: #64748b;
      font-size: 0.76rem;
    }

    .map-link {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      color: #2563eb;
      font-weight: 700;
      text-decoration: none;
    }

    .map-link mat-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }

    .remarks-line {
      display: flex;
      align-items: center;
      gap: 6px;
      color: #475569;
      font-style: italic;
      border-top: 1px dashed #e2e8f0;
      padding-top: 6px;
    }

    .missing-photo-box {
      height: 250px;
      border: 2px dashed #cbd5e1;
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 20px;
      text-align: center;
      color: #64748b;
      background: #fff;
    }

    .missing-photo-box mat-icon {
      font-size: 38px;
      width: 38px;
      height: 38px;
      color: #94a3b8;
    }

    .upload-after-inline-btn {
      background: #059669 !important;
      color: #fff !important;
      font-weight: 700 !important;
    }

    /* Camera Modal */
    .camera-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.78);
      backdrop-filter: blur(4px);
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 14px;
    }

    .camera-modal-card {
      background: #fff;
      width: 100%;
      max-width: 600px;
      max-height: 94vh;
      border-radius: 18px;
      overflow-y: auto;
      box-shadow: 0 24px 48px rgba(0, 0, 0, 0.35);
      display: flex;
      flex-direction: column;
    }

    .modal-top-bar {
      background: linear-gradient(135deg, #1d4ed8, #1e40af);
      color: #fff;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .modal-top-bar.after-mode {
      background: linear-gradient(135deg, #059669, #047857);
    }

    .modal-title-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .modal-title-group h3 {
      margin: 0;
      font-size: 1.08rem;
      font-weight: 700;
    }

    .modal-title-group span {
      font-size: 0.76rem;
      opacity: 0.9;
    }

    .close-modal-btn {
      border: none;
      background: rgba(255, 255, 255, 0.2);
      color: #fff;
      width: 34px;
      height: 34px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    .modal-body-content {
      padding: 16px 20px 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .stage-toggle-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    .stage-switch-btn {
      padding: 10px;
      border-radius: 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #475569;
      font-weight: 700;
      font-size: 0.85rem;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      cursor: pointer;
    }

    .stage-switch-btn.active-before {
      background: #dbeafe;
      border-color: #2563eb;
      color: #1e40af;
    }

    .stage-switch-btn.active-after {
      background: #d1fae5;
      border-color: #059669;
      color: #065f46;
    }

    .camera-viewport-container {
      position: relative;
      width: 100%;
      height: 340px;
      background: #000;
      border-radius: 14px;
      overflow: hidden;
    }

    .camera-viewport-container video,
    .captured-preview-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .camera-viewport-container video.mirrored {
      transform: scaleX(-1);
    }

    .switch-cam-floating-btn {
      position: absolute;
      top: 12px;
      right: 12px;
      background: rgba(15, 23, 42, 0.82);
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 999px;
      padding: 7px 14px;
      font-size: 0.78rem;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      z-index: 5;
    }

    .live-camera-stamp-overlay {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      background: linear-gradient(transparent, rgba(0, 0, 0, 0.88));
      color: #fff;
      padding: 20px 14px 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 0.78rem;
      pointer-events: none;
    }

    .stamp-badge-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .stamp-stage {
      background: #2563eb;
      color: #fff;
      padding: 2px 8px;
      border-radius: 4px;
      font-weight: 800;
      font-size: 0.7rem;
    }

    .stamp-stage.after {
      background: #059669;
    }

    .stamp-ist {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-weight: 700;
      color: #fde047;
    }

    .stamp-ist mat-icon, .stamp-geo-row mat-icon {
      font-size: 14px;
      width: 14px;
      height: 14px;
    }

    .stamp-geo-row {
      display: flex;
      align-items: center;
      gap: 4px;
      color: #e2e8f0;
      font-size: 0.74rem;
    }

    .gps-status-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      border-radius: 10px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      font-size: 0.82rem;
    }

    .gps-status-strip.gps-ok {
      background: #ecfdf5;
      border-color: #6ee7b7;
      color: #065f46;
    }

    .gps-status-strip.gps-err {
      background: #fef2f2;
      border-color: #fca5a5;
      color: #991b1b;
    }

    .gps-left {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .gps-addr {
      font-size: 0.76rem;
      opacity: 0.85;
    }

    .retry-gps-btn {
      border: 1px solid currentColor;
      background: transparent;
      color: inherit;
      border-radius: 6px;
      padding: 4px 10px;
      font-size: 0.76rem;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      flex-shrink: 0;
    }

    .form-inputs-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .admin-group-site-banner {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      border-radius: 10px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e3a8a;
      font-size: 0.8rem;
      line-height: 1.4;
    }

    .admin-group-site-banner mat-icon {
      color: #2563eb;
      flex-shrink: 0;
    }

    .input-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .input-group label {
      font-size: 0.76rem;
      font-weight: 700;
      color: #475569;
    }

    .input-group input {
      height: 38px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      padding: 0 10px;
      font-size: 0.85rem;
    }

    .modal-footer-btns {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .snap-photo-btn {
      width: 100%;
      height: 48px;
      background: #2563eb !important;
      color: #fff !important;
      font-weight: 800 !important;
      font-size: 0.95rem !important;
      border-radius: 12px !important;
    }

    .retake-btn {
      flex: 1;
      height: 46px;
      border-radius: 10px !important;
      font-weight: 700 !important;
    }

    .upload-confirm-btn {
      flex: 2;
      height: 46px;
      background: #059669 !important;
      color: #fff !important;
      font-weight: 800 !important;
      border-radius: 10px !important;
    }

    /* Lightbox */
    .lightbox-card {
      background: #0f172a;
      color: #fff;
      border-radius: 16px;
      max-width: 820px;
      width: 100%;
      overflow: hidden;
    }

    .lightbox-header {
      padding: 14px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }

    .lightbox-header h4 {
      margin: 0;
      font-size: 1rem;
    }

    .lightbox-sub {
      font-size: 0.78rem;
      color: #fde047;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .lightbox-body {
      max-height: 72vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #000;
    }

    .lightbox-body img {
      max-width: 100%;
      max-height: 72vh;
      object-fit: contain;
    }

    .lightbox-footer {
      padding: 12px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 0.84rem;
    }

    .map-btn {
      background: #2563eb;
      color: #fff;
      padding: 6px 14px;
      border-radius: 8px;
      text-decoration: none;
      font-weight: 700;
    }

    .loading-box, .empty-box {
      background: #fff;
      border-radius: 16px;
      padding: 48px 20px;
      text-align: center;
      border: 1px solid #e2e8f0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }

    .empty-icon mat-icon {
      font-size: 42px;
      width: 42px;
      height: 42px;
      color: #2563eb;
    }

    @media (max-width: 768px) {
      .work-loc-page {
        padding: 12px;
      }
      .action-cards-grid,
      .photos-comparison-grid,
      .form-inputs-row {
        grid-template-columns: 1fr;
      }
      .camera-viewport-container {
        height: 280px;
      }
    }
  `]
})
export class WorkLocationComponent implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private faceService = inject(FaceRecognitionService);
  private snackBar = inject(MatSnackBar);

  @ViewChild('workVideo') workVideoRef?: ElementRef<HTMLVideoElement>;

  private readonly apiUrl = `${environment.apiBaseUrl}/work-locations`;

  readonly currentUser = this.authService.getCurrentUser();
  readonly isAdminUser = computed(() => isManagementRole(this.currentUser()?.role));
  readonly isSuperAdmin = computed(() => isSuperAdminRole(this.currentUser()?.role));
  readonly uploaderDisplayName = computed(() => {
    const u: any = this.currentUser();
    if (!u) return 'Employee';
    const full = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.fullName || u.email || 'Employee';
    return u.employeeCode ? `${full} (${u.employeeCode})` : full;
  });

  readonly activeTab = signal<'ALL' | 'MY'>('MY');
  readonly myLogs = signal<WorkLocationLog[]>([]);
  readonly allLogs = signal<WorkLocationLog[]>([]);
  readonly isLoading = signal<boolean>(false);

  searchQuery = '';
  selectedDate = '';
  selectedStatus = '';

  // Live Indian Standard Time Clock
  readonly liveIstString = signal<string>('');
  private clockInterval: any = null;

  // Camera Modal State
  readonly showCameraModal = signal<boolean>(false);
  readonly captureStage = signal<'BEFORE' | 'AFTER'>('BEFORE');
  readonly targetLog = signal<WorkLocationLog | null>(null);
  readonly cameraFacingMode = signal<'user' | 'environment'>('environment');
  readonly capturedPhotoDataUrl = signal<string | null>(null);
  readonly cameraError = signal<string | null>(null);
  readonly isUploading = signal<boolean>(false);

  readonly geoCoords = signal<GeoCoordinates | null>(null);
  readonly geoError = signal<string | null>(null);

  taskTitleInput = '';
  remarksInput = '';

  private activeStream: MediaStream | null = null;

  readonly previewPhoto = signal<{
    url: string;
    title: string;
    time?: string | null;
    address?: string | null;
    lat?: number | null;
    lng?: number | null;
  } | null>(null);

  readonly displayedLogs = computed(() => {
    return this.activeTab() === 'ALL' && this.isAdminUser() ? this.allLogs() : this.myLogs();
  });

  readonly latestOpenLog = computed(() => {
    const myOpen = this.myLogs().find((l) => !l.after_photo);
    if (myOpen) return myOpen;
    if (this.isAdminUser()) {
      return this.allLogs().find((l) => !l.after_photo) || null;
    }
    return null;
  });

  ngOnInit(): void {
    if (this.isAdminUser()) {
      this.activeTab.set('ALL');
    }
    this.updateIstClock();
    this.clockInterval = setInterval(() => this.updateIstClock(), 1000);
    this.loadLogs();
  }

  ngOnDestroy(): void {
    if (this.clockInterval) {
      clearInterval(this.clockInterval);
    }
    this.stopCamera();
  }

  private updateIstClock(): void {
    const now = new Date();
    const formatted = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).format(now);
    this.liveIstString.set(`${formatted.toUpperCase()} IST`);
  }

  switchTab(tab: 'ALL' | 'MY'): void {
    this.activeTab.set(tab);
    this.loadLogs();
  }

  clearDateFilter(): void {
    this.selectedDate = '';
    this.loadLogs();
  }

  loadLogs(): void {
    this.isLoading.set(true);
    const params: any = {};
    if (this.selectedDate) params.date = this.selectedDate;
    if (this.selectedStatus) params.status = this.selectedStatus;
    if (this.searchQuery.trim()) params.search = this.searchQuery.trim();

    // Always load user's own logs
    this.http.get<any>(`${this.apiUrl}/my`, { params }).subscribe({
      next: (res) => {
        this.myLogs.set(res?.data?.logs || []);
        if (!this.isAdminUser()) {
          this.isLoading.set(false);
        }
      },
      error: () => {
        if (!this.isAdminUser()) {
          this.isLoading.set(false);
        }
      }
    });

    if (this.isAdminUser()) {
      this.http.get<any>(`${this.apiUrl}/all`, { params }).subscribe({
        next: (res) => {
          this.allLogs.set(res?.data?.logs || []);
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
        }
      });
    }
  }

  async openCameraModal(stage: 'BEFORE' | 'AFTER', existingLog: WorkLocationLog | null = null): Promise<void> {
    this.captureStage.set(stage);
    this.targetLog.set(existingLog);
    this.capturedPhotoDataUrl.set(null);
    this.cameraError.set(null);
    this.taskTitleInput = existingLog?.task_title || '';
    this.remarksInput = '';
    this.showCameraModal.set(true);

    this.fetchLiveGps();

    setTimeout(async () => {
      await this.startCamera();
    }, 150);
  }

  setCaptureStage(stage: 'BEFORE' | 'AFTER'): void {
    this.captureStage.set(stage);
    if (stage === 'AFTER' && !this.targetLog()) {
      this.targetLog.set(this.latestOpenLog());
    }
  }

  closeCameraModal(): void {
    this.stopCamera();
    this.showCameraModal.set(false);
  }

  async startCamera(): Promise<void> {
    this.stopCamera();
    const videoEl = this.workVideoRef?.nativeElement;
    if (!videoEl) return;

    try {
      this.activeStream = await this.faceService.startCamera(videoEl, this.cameraFacingMode());
      this.cameraError.set(null);
    } catch (err: any) {
      // Fallback to any available camera if environment/user preference fails on laptop
      try {
        const fallbackMode = this.cameraFacingMode() === 'environment' ? 'user' : 'environment';
        this.cameraFacingMode.set(fallbackMode);
        this.activeStream = await this.faceService.startCamera(videoEl, fallbackMode);
        this.cameraError.set(null);
      } catch {
        this.cameraError.set('Camera access denied or unavailable. Please allow camera permission.');
      }
    }
  }

  stopCamera(): void {
    this.faceService.stopCamera(this.activeStream, this.workVideoRef?.nativeElement);
    this.activeStream = null;
  }

  async toggleCameraFacingMode(): Promise<void> {
    this.cameraFacingMode.set(this.cameraFacingMode() === 'user' ? 'environment' : 'user');
    await this.startCamera();
  }

  async fetchLiveGps(force = false): Promise<void> {
    this.geoError.set(null);
    try {
      const coords = await this.faceService.getCurrentPosition(force);
      this.geoCoords.set(coords);
    } catch (err: any) {
      this.geoError.set(err.message || 'Location permission required');
    }
  }

  /**
   * Captures a high-clarity photo from the live video stream and burns the
   * Exact Indian Time (IST), Stage (BEFORE/AFTER), Employee Name & GPS Location watermark onto the image.
   */
  capturePhotoWithWatermark(): void {
    const videoEl = this.workVideoRef?.nativeElement;
    if (!videoEl) return;

    const width = videoEl.videoWidth || 640;
    const height = videoEl.videoHeight || 480;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw video frame
    ctx.drawImage(videoEl, 0, 0, width, height);

    // Draw bottom dark gradient bar for GPS + Indian Time stamp
    const barHeight = Math.max(82, Math.round(height * 0.2));
    const grad = ctx.createLinearGradient(0, height - barHeight - 20, 0, height);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.35, 'rgba(15, 23, 42, 0.82)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.95)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, height - barHeight - 20, width, barHeight + 20);

    const stageLabel = `${this.captureStage()} WORK PHOTO`;
    const istTime = this.liveIstString();
    const coords = this.geoCoords();
    const locLine = coords
      ? `GPS: ${coords.latitude}, ${coords.longitude} | ${coords.address || ''}`
      : 'GPS Location Pending';
    const userLine = this.uploaderDisplayName();

    ctx.fillStyle = this.captureStage() === 'BEFORE' ? '#38bdf8' : '#34d399';
    ctx.font = 'bold 15px Inter, Arial, sans-serif';
    ctx.fillText(`${stageLabel} • ${userLine}`, 14, height - barHeight + 18);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 14px Inter, Arial, sans-serif';
    ctx.fillText(`IST Time: ${istTime}`, 14, height - barHeight + 40);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '12px Inter, Arial, sans-serif';
    ctx.fillText(locLine.substring(0, 95), 14, height - barHeight + 62);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    this.capturedPhotoDataUrl.set(dataUrl);
    this.stopCamera();
  }

  async retakePhoto(): Promise<void> {
    this.capturedPhotoDataUrl.set(null);
    setTimeout(async () => {
      await this.startCamera();
    }, 100);
  }

  uploadCapturedPhoto(): void {
    const photoDataUrl = this.capturedPhotoDataUrl();
    const coords = this.geoCoords();

    if (!photoDataUrl) {
      this.snackBar.open('Please take a photo first.', 'Close', { duration: 3000 });
      return;
    }

    if (!coords) {
      this.snackBar.open('Live GPS Location is required! Please click Refresh GPS.', 'Close', { duration: 3500 });
      return;
    }

    this.isUploading.set(true);

    const payload = {
      stage: this.captureStage(),
      logId: this.targetLog()?.id || null,
      photoDataUrl,
      latitude: coords.latitude,
      longitude: coords.longitude,
      address: coords.address,
      taskTitle: this.taskTitleInput.trim() || undefined,
      remarks: this.remarksInput.trim() || undefined
    };

    this.http.post<any>(`${this.apiUrl}/upload`, payload).subscribe({
      next: (res) => {
        this.faceService.playSuccessBeep();
        this.isUploading.set(false);
        this.snackBar.open(res?.message || 'Work location photo uploaded successfully! ✅', 'Close', {
          duration: 4000
        });
        this.closeCameraModal();
        this.loadLogs();
      },
      error: (err) => {
        this.isUploading.set(false);
        this.snackBar.open(err?.error?.message || 'Failed to upload work location photo.', 'Close', {
          duration: 4500
        });
      }
    });
  }

  openPhotoPreview(
    url: string,
    title: string,
    time?: string | null,
    address?: string | null,
    lat?: number | null,
    lng?: number | null
  ): void {
    this.previewPhoto.set({ url, title, time, address, lat, lng });
  }

  deleteLog(log: WorkLocationLog): void {
    if (!confirm('Are you sure you want to delete this work location photo record?')) return;

    this.http.delete<any>(`${this.apiUrl}/${log.id}`).subscribe({
      next: () => {
        this.snackBar.open('Work location record deleted.', 'Close', { duration: 3000 });
        this.loadLogs();
      },
      error: (err) => {
        this.snackBar.open(err?.error?.message || 'Failed to delete record.', 'Close', { duration: 3500 });
      }
    });
  }
}
