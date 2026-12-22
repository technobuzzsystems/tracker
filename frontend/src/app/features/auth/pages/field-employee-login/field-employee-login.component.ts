import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AuthService } from '../../../../core/services/auth.service';
import { FaceRecognitionService } from '../../../../core/services/face-recognition.service';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-field-employee-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <div class="fl-wrapper">
      <div class="fl-left">
        <div class="fl-left-inner">
          <div class="fl-brand">
            <div class="fl-logo"><mat-icon>my_location</mat-icon></div>
            <div>
              <h3>Field Employee Tracker</h3>
              <p>Punch In • Live Route • Rides &amp; Shortcuts</p>
            </div>
          </div>

          <div class="fl-hero">
            <h1>One-Tap Punch In.<br /><span class="hl">Auto Live Tracking.</span></h1>
            <p>Dedicated lightweight login for field employees. Punch in to start live route tracking automatically, log rides, submit reasons, and mention route shortcuts.</p>
          </div>

          <div class="fl-features">
            <div class="fl-feat">
              <div class="fi fi-green"><mat-icon>fingerprint</mat-icon></div>
              <div>
                <h4>Instant Punch-In &amp; Auto Track</h4>
                <p>Attendance Punch-In automatically starts your assigned route tracking</p>
              </div>
            </div>
            <div class="fl-feat">
              <div class="fi fi-amber"><mat-icon>alt_route</mat-icon></div>
              <div>
                <h4>Mention Shortcuts &amp; Reasons</h4>
                <p>Report alternate shortcuts or outside-route reasons directly to Tracker Admin</p>
              </div>
            </div>
            <div class="fl-feat">
              <div class="fi fi-sky"><mat-icon>two_wheeler</mat-icon></div>
              <div>
                <h4>Start &amp; Complete Rides</h4>
                <p>Track all your scheduled daily rides and on-time completion</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="fl-right">
        <div class="fl-card">
          <div class="fl-badge">
            <mat-icon>badge</mat-icon>
            <span>FIELD EMPLOYEE LOGIN</span>
          </div>

          <h2>Sign In to Field Tracker</h2>
          <p class="sub">
            @if (loginMode() === 'otp') {
              Enter your <b>Mobile Number, Field Username, Employee Code, or Email</b> to receive a 6-digit OTP.
            } @else {
              Enter the <b>Username &amp; Password</b> given by your Tracker Admin (or your Employee Email).
            }
          </p>

          <div class="mode-tabs">
            <button type="button" class="mode-tab" [class.active]="loginMode() === 'otp'" (click)="switchMode('otp')">
              <mat-icon>sms</mat-icon> OTP Login
            </button>
            <button type="button" class="mode-tab" [class.active]="loginMode() === 'password'" (click)="switchMode('password')">
              <mat-icon>lock</mat-icon> Password Login
            </button>
          </div>

          @if (errorMessage()) {
            <div class="err-box">
              <mat-icon>error_outline</mat-icon>
              <span>{{ errorMessage() }}</span>
            </div>
          }

          @if (infoMessage()) {
            <div class="info-box">
              <mat-icon>mark_email_read</mat-icon>
              <span>{{ infoMessage() }}</span>
            </div>
          }

          @if (loginMode() === 'otp') {
            <form [formGroup]="otpForm" (ngSubmit)="otpSent() ? onVerifyOtp() : onRequestOtp()" class="fl-form" novalidate>
              <div class="fg">
                <label>Mobile Number / Username / Employee Code / Email</label>
                <div class="inp-box">
                  <mat-icon>phone_android</mat-icon>
                  <input
                    type="text"
                    formControlName="identifier"
                    placeholder="e.g. 9876543210 or emp001"
                    [readonly]="otpSent()"
                  />
                  @if (otpSent()) {
                    <button type="button" class="change-btn" (click)="resetOtpStep()">Change</button>
                  }
                </div>
              </div>

              @if (otpSent()) {
                <div class="fg">
                  <label>Enter 6-Digit OTP</label>
                  <div class="inp-box">
                    <mat-icon>pin</mat-icon>
                    <input
                      type="text"
                      inputmode="numeric"
                      maxlength="6"
                      formControlName="otp"
                      placeholder="Enter 6-digit OTP"
                      autocomplete="one-time-code"
                    />
                  </div>
                </div>
              }

              <div id="recaptcha-container"></div>

              <button type="submit" class="btn-submit" [disabled]="isLoading()">
                @if (isLoading()) {
                  <mat-spinner diameter="20"></mat-spinner>
                  <span>{{ otpSent() ? 'Verifying OTP...' : 'Sending OTP...' }}</span>
                } @else {
                  <span>{{ otpSent() ? 'Verify & Open Field Tracker' : 'Send OTP' }}</span>
                  <mat-icon>arrow_forward</mat-icon>
                }
              </button>

              @if (otpSent()) {
                <button
                  type="button"
                  class="resend-btn"
                  [disabled]="resendCooldown() > 0 || isLoading()"
                  (click)="onRequestOtp()"
                >
                  @if (resendCooldown() > 0) {
                    Resend OTP in {{ resendCooldown() }}s
                  } @else {
                    Resend OTP
                  }
                </button>
              }
            </form>
          } @else {
            <form [formGroup]="form" (ngSubmit)="onSubmit()" class="fl-form" novalidate>
              <div class="fg">
                <label>Field Tracking Username (or Employee Email)</label>
                <div class="inp-box">
                  <mat-icon>person_outline</mat-icon>
                  <input type="text" formControlName="username" placeholder="e.g. emp001 or rahul.field" autocomplete="username" />
                </div>
              </div>

              <div class="fg">
                <label>Password</label>
                <div class="inp-box">
                  <mat-icon>lock_outline</mat-icon>
                  <input [type]="hidePwd() ? 'password' : 'text'" formControlName="password" placeholder="Enter password" autocomplete="current-password" />
                  <button type="button" class="eye-btn" (click)="hidePwd.set(!hidePwd())">
                    <mat-icon>{{ hidePwd() ? 'visibility_off' : 'visibility' }}</mat-icon>
                  </button>
                </div>
              </div>

              <button type="submit" class="btn-submit" [disabled]="isLoading()">
                @if (isLoading()) {
                  <mat-spinner diameter="20"></mat-spinner>
                  <span>Signing In...</span>
                } @else {
                  <span>Open Field Tracker</span>
                  <mat-icon>arrow_forward</mat-icon>
                }
              </button>
            </form>

            <div style="margin-top:14px;padding-top:14px;border-top:1px dashed #cbd5e1;">
              <button type="button" (click)="startFaceLogin()" [disabled]="isLoading() || faceScanning()"
                      style="width:100%;border:none;background:linear-gradient(135deg,#059669,#10b981);color:#fff;padding:12px 16px;border-radius:12px;font-weight:700;font-size:0.92rem;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 6px 16px rgba(16,185,129,0.28);">
                <mat-icon>face</mat-icon>
                <span>{{ faceScanning() ? 'Scanning Face & Starting Tracking...' : 'Login with Face (Auto Punch-In & Track)' }}</span>
              </button>
              @if (showFaceCam()) {
                <div style="margin-top:10px;border-radius:12px;overflow:hidden;border:2px solid #10b981;background:#0f172a;position:relative;">
                  <video id="fieldFaceLoginVideo" autoplay muted playsinline style="width:100%;max-height:220px;object-fit:cover;display:block;"></video>
                  <button type="button" (click)="toggleLoginCamera()" style="position:absolute;top:8px;right:8px;border:none;background:rgba(15,23,42,0.85);color:#fff;padding:5px 10px;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;">
                    🔄 {{ loginFacingMode() === 'user' ? 'Back Cam' : 'Front Cam' }}
                  </button>
                  <div style="padding:6px 10px;background:rgba(15,23,42,0.85);color:#e2e8f0;font-size:11.5px;text-align:center;">
                    {{ faceStatus() }}
                  </div>
                </div>
              }
            </div>
          }

          <div class="fl-footer-links">
            <a routerLink="/auth/tracker-login" class="admin-link">
              <mat-icon>radar</mat-icon> Tracker Admin Login
            </a>
            <a routerLink="/auth/login" class="back-link">
              <mat-icon>arrow_back</mat-icon> Go to Payroll / Main Login
            </a>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .fl-wrapper { min-height: 100vh; display: grid; grid-template-columns: 1.05fr 1fr; font-family: 'Inter', sans-serif; background: #f8fafc; }
    .fl-left {
      background: linear-gradient(145deg, #0f172a 0%, #1e3a8a 58%, #0369a1 100%);
      color: #fff; padding: 48px 54px; display: flex; align-items: center;
    }
    .fl-left-inner { max-width: 500px; display: flex; flex-direction: column; gap: 30px; }
    .fl-brand { display: flex; align-items: center; gap: 14px; }
    .fl-logo {
      width: 50px; height: 50px; border-radius: 14px; background: rgba(56, 189, 248, 0.2);
      border: 1px solid rgba(125, 211, 252, 0.4); color: #7dd3fc;
      display: flex; align-items: center; justify-content: center;
    }
    .fl-brand h3 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #ffffff; }
    .fl-brand p { margin: 2px 0 0; font-size: 0.82rem; color: #bae6fd; }
    .fl-hero h1 { margin: 0 0 12px; font-size: 2.35rem; font-weight: 800; line-height: 1.15; color: #ffffff; }
    .fl-hero .hl { color: #38bdf8; }
    .fl-hero p { margin: 0; color: #cbd5e1; font-size: 0.95rem; line-height: 1.6; }

    .fl-features { display: flex; flex-direction: column; gap: 14px; }
    .fl-feat { display: flex; align-items: center; gap: 14px; background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.12); padding: 13px 16px; border-radius: 14px; }
    .fi { width: 40px; height: 40px; border-radius: 11px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .fi-green { background: rgba(34, 197, 94, 0.22); color: #4ade80; }
    .fi-amber { background: rgba(251, 191, 36, 0.22); color: #fbbf24; }
    .fi-sky { background: rgba(56, 189, 248, 0.22); color: #38bdf8; }
    .fl-feat h4 { margin: 0; font-size: 0.92rem; font-weight: 700; color: #ffffff; }
    .fl-feat p { margin: 2px 0 0; font-size: 0.78rem; color: #cbd5e1; }

    .fl-right { display: flex; align-items: center; justify-content: center; padding: 28px 20px; }
    .fl-card {
      width: 100%; max-width: 430px; background: #fff; border: 1px solid #e2e8f0;
      border-radius: 22px; padding: 34px 30px; box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
    }
    .fl-badge {
      display: inline-flex; align-items: center; gap: 6px; background: #eff6ff; color: #1d4ed8;
      border: 1px solid #bfdbfe; padding: 5px 12px; border-radius: 20px; font-size: 0.72rem;
      font-weight: 800; letter-spacing: 0.05em; margin-bottom: 14px;
    }
    .fl-badge mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .fl-card h2 { margin: 0 0 6px; font-size: 1.48rem; font-weight: 800; color: #0f172a; }
    .fl-card .sub { margin: 0 0 22px; font-size: 0.85rem; color: #64748b; line-height: 1.45; }

    .err-box {
      display: flex; align-items: center; gap: 8px; background: #fef2f2; color: #b91c1c;
      border: 1px solid #fecaca; padding: 10px 12px; border-radius: 11px; font-size: 0.82rem;
      font-weight: 600; margin-bottom: 16px;
    }
    .info-box {
      display: flex; align-items: center; gap: 8px; background: #ecfdf5; color: #047857;
      border: 1px solid #a7f3d0; padding: 10px 12px; border-radius: 11px; font-size: 0.82rem;
      font-weight: 600; margin-bottom: 16px;
    }
    .mode-tabs {
      display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 4px;
      background: #f1f5f9; border-radius: 12px; margin-bottom: 18px;
    }
    .mode-tab {
      border: none; background: transparent; color: #475569; padding: 9px 10px;
      border-radius: 9px; font-size: 0.82rem; font-weight: 700; cursor: pointer;
      display: flex; align-items: center; justify-content: center; gap: 6px; transition: all 0.15s;
    }
    .mode-tab mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .mode-tab.active { background: #fff; color: #1d4ed8; box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08); }
    .change-btn {
      border: none; background: #eff6ff; color: #1d4ed8; padding: 4px 10px; border-radius: 7px;
      font-size: 0.75rem; font-weight: 700; cursor: pointer;
    }
    .resend-btn {
      border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 9px 14px;
      border-radius: 10px; font-size: 0.82rem; font-weight: 700; cursor: pointer;
    }
    .resend-btn:disabled { opacity: 0.55; cursor: not-allowed; }

    .fl-form { display: flex; flex-direction: column; gap: 16px; }
    .fg { display: flex; flex-direction: column; gap: 6px; }
    .fg label { font-size: 0.8rem; font-weight: 700; color: #334155; }
    .inp-box {
      display: flex; align-items: center; gap: 8px; border: 1.5px solid #cbd5e1;
      border-radius: 11px; padding: 0 12px; background: #fff; transition: border-color 0.15s;
    }
    .inp-box:focus-within { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12); }
    .inp-box mat-icon { color: #64748b; font-size: 20px; width: 20px; height: 20px; }
    .inp-box input {
      flex: 1; border: none; outline: none; padding: 12px 2px; font-size: 0.9rem; background: transparent;
    }
    .eye-btn { border: none; background: transparent; cursor: pointer; padding: 4px; display: flex; color: #64748b; }

    .btn-submit {
      border: none; background: linear-gradient(135deg, #2563eb, #0284c7); color: #fff;
      padding: 13px 18px; border-radius: 12px; font-weight: 700; font-size: 0.95rem;
      display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer;
      box-shadow: 0 8px 20px rgba(37, 99, 235, 0.28); margin-top: 4px;
    }
    .btn-submit:disabled { opacity: 0.65; cursor: not-allowed; }

    .fl-footer-links { margin-top: 22px; padding-top: 16px; border-top: 1px solid #f1f5f9; display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .admin-link {
      display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 10px;
      background: #ecfdf5; border: 1px solid #a7f3d0; color: #047857; font-size: 0.81rem; font-weight: 700; text-decoration: none;
    }
    .admin-link mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .back-link {
      display: inline-flex; align-items: center; gap: 5px; color: #475569; text-decoration: none;
      font-size: 0.82rem; font-weight: 600;
    }
    .back-link:hover { color: #2563eb; }
    .back-link mat-icon { font-size: 16px; width: 16px; height: 16px; }

    @media (max-width: 900px) {
      .fl-wrapper { grid-template-columns: 1fr; }
      .fl-left { display: none; }
      .fl-right { padding: 18px 14px; }
      .fl-card { padding: 26px 20px; }
    }
  `]
})
export class FieldEmployeeLoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private faceService = inject(FaceRecognitionService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  ngOnInit(): void {
    // Keep same-device users logged in automatically when screen wakes up or app re-opens
    if (this.authService.isAuthenticated()) {
      this.router.navigateByUrl(this.authService.getHomeRouteForUser(), { replaceUrl: true });
    }
  }

  isLoading = signal(false);
  hidePwd = signal(true);
  loginMode = signal<'otp' | 'password'>('otp');
  otpSent = signal(false);
  resendCooldown = signal(0);
  errorMessage = signal<string | null>(null);
  infoMessage = signal<string | null>(null);
  private cooldownTimer: any = null;

  form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.minLength(2)]],
    password: ['', [Validators.required, Validators.minLength(4)]]
  });

  otpForm = this.fb.nonNullable.group({
    identifier: ['', [Validators.required, Validators.minLength(2)]],
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]]
  });

  switchMode(mode: 'otp' | 'password'): void {
    this.loginMode.set(mode);
    this.errorMessage.set(null);
    this.infoMessage.set(null);
  }

  resetOtpStep(): void {
    this.otpSent.set(false);
    this.otpForm.controls.otp.reset();
    this.errorMessage.set(null);
    this.infoMessage.set(null);
  }

  private startCooldown(): void {
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    this.resendCooldown.set(30);
    this.cooldownTimer = setInterval(() => {
      const next = this.resendCooldown() - 1;
      if (next <= 0) {
        clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
        this.resendCooldown.set(0);
      } else {
        this.resendCooldown.set(next);
      }
    }, 1000);
  }

  onRequestOtp(): void {
    const identifier = this.otpForm.controls.identifier.value.trim();
    if (!identifier) {
      this.errorMessage.set('Please enter your Mobile Number, Field Username, Employee Code, or Email.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.infoMessage.set(null);

    this.authService.requestFieldEmployeeOtp(identifier).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.otpSent.set(true);
        this.startCooldown();
        const devNote = res?.data?.devOtp ? ` (Local Test OTP: ${res.data.devOtp})` : '';
        this.infoMessage.set((res?.message || 'OTP sent! Valid for 5 minutes.') + devNote);
      },
      error: (err: any) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.userFriendly || err?.error?.message || 'Failed to send OTP.');
      }
    });
  }

  onVerifyOtp(): void {
    if (this.otpForm.invalid) {
      this.otpForm.markAllAsTouched();
      this.errorMessage.set('Please enter the valid 6-digit OTP.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { identifier, otp } = this.otpForm.getRawValue();
    this.authService.verifyFieldEmployeeOtp(identifier.trim(), otp.trim()).subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParams['returnUrl'];
        const target = returnUrl && String(returnUrl).startsWith('/field-tracker') ? returnUrl : '/field-tracker';
        this.router.navigateByUrl(target);
      },
      error: (err: any) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.userFriendly || err?.error?.message || 'Invalid or expired OTP.');
      },
      complete: () => {
        this.isLoading.set(false);
      }
    });
  }

  showFaceCam = signal(false);
  faceScanning = signal(false);
  faceStatus = signal('Starting camera...');
  loginFacingMode = signal<'user' | 'environment'>('user');
  private activeLoginStream: MediaStream | null = null;

  async toggleLoginCamera(): Promise<void> {
    const next = this.loginFacingMode() === 'user' ? 'environment' : 'user';
    this.loginFacingMode.set(next);
    const video = document.getElementById('fieldFaceLoginVideo') as HTMLVideoElement | null;
    if (video && this.showFaceCam()) {
      try {
        this.activeLoginStream?.getTracks().forEach((t) => t.stop());
        this.activeLoginStream = await this.faceService.startCamera(video, next);
      } catch {}
    }
  }

  async startFaceLogin(): Promise<void> {
    this.errorMessage.set(null);
    this.showFaceCam.set(true);
    this.faceScanning.set(true);
    this.faceStatus.set('Loading face models & camera...');
    let stream: MediaStream | null = null;
    try {
      await this.faceService.ensureModelsLoaded();
      let video: HTMLVideoElement | null = null;
      for (let i = 0; i < 25; i++) {
        video = document.getElementById('fieldFaceLoginVideo') as HTMLVideoElement | null;
        if (video) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      if (!video) throw new Error('Camera preview could not initialize. Please try again.');
      stream = await this.faceService.startCamera(video, this.loginFacingMode());
      this.activeLoginStream = stream;
      await new Promise((r) => setTimeout(r, 500));

      this.faceStatus.set('Look straight & blink once...');
      const blinked = await this.faceService.waitForEyeBlink(video, (m) => this.faceStatus.set(m), 10000);
      if (!blinked) {
        const snap = this.faceService.captureVideoSnapshot(video, 240, 180);
        fetch(`${environment.apiBaseUrl}/work-area-tracking/field-login/face-log`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ attemptType: 'face_login', status: 'liveness_failed', livenessVerified: false, photoData: snap, reason: 'Eye blink not detected during face login' })
        }).catch(() => {});
        throw new Error('Eye blink not detected. चांगल्या प्रकाशात समोर पाहून डोळे एकदा मिचकावा.');
      }

      this.faceStatus.set('Scanning your face...');
      const det = await this.faceService.extractFaceDescriptor(video);
      if (!det || !det.descriptor) {
        const snap = this.faceService.captureVideoSnapshot(video, 240, 180);
        fetch(`${environment.apiBaseUrl}/work-area-tracking/field-login/face-log`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ attemptType: 'face_login', status: 'no_face', livenessVerified: true, photoData: snap, reason: 'No face detected after blink during face login' })
        }).catch(() => {});
        throw new Error('No face detected. Please look directly at the camera.');
      }
      const descriptor: number[] = Array.from(det.descriptor as ArrayLike<number>);
      const photoData = det.photoDataUrl || this.faceService.captureVideoSnapshot(video, 240, 180);

      this.faceStatus.set('Capturing GPS & logging in...');
      let coords: { latitude?: number; longitude?: number; accuracy?: number } = {};
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 })
        );
        coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy };
      } catch {}

      this.authService.fieldEmployeeFaceLogin({ descriptor, photoData, livenessVerified: true, ...coords }).subscribe({
        next: () => {
          stream?.getTracks().forEach((t) => t.stop());
          this.faceScanning.set(false);
          this.showFaceCam.set(false);
          this.router.navigateByUrl('/field-tracker');
        },
        error: (err) => {
          stream?.getTracks().forEach((t) => t.stop());
          this.faceScanning.set(false);
          this.showFaceCam.set(false);
          this.errorMessage.set(err?.userFriendly || err?.error?.message || err?.message || 'Your face is not registered yet.');
        }
      });
    } catch (err: any) {
      stream?.getTracks().forEach((t) => t.stop());
      this.faceScanning.set(false);
      this.showFaceCam.set(false);
      this.errorMessage.set(err?.message || 'Could not access camera or detect face.');
    }
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Please enter your Field Tracking Username and Password.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { username, password } = this.form.getRawValue();
    this.authService.fieldEmployeeLogin(username.trim(), password).subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParams['returnUrl'];
        const target = returnUrl && String(returnUrl).startsWith('/field-tracker') ? returnUrl : '/field-tracker';
        this.router.navigateByUrl(target);
      },
      error: (err: any) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.userFriendly || err?.error?.message || 'Invalid Field Tracking username or password.');
        this.form.controls.password.reset();
      },
      complete: () => {
        this.isLoading.set(false);
      }
    });
  }
}
