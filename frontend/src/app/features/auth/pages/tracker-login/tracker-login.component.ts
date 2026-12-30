import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AuthService } from '../../../../core/services/auth.service';
import { isTrackerAdminRole } from '../../../../core/enums/roles.enum';

@Component({
  selector: 'app-tracker-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <div class="tl-wrapper">
      <div class="tl-left">
        <div class="tl-left-inner">
          <div class="tl-brand">
            <div class="tl-logo"><mat-icon>share_location</mat-icon></div>
            <div>
              <h3>Field Tracker Portal</h3>
              <p>Work Area, Routes &amp; Ride Monitoring</p>
            </div>
          </div>

          <div class="tl-hero">
            <h1>Track Routes.<br />Monitor <span class="hl">Every Ride.</span></h1>
            <p>Dedicated lightweight control center for live GPS route boundaries, area employee counts, ride completion targets, and security alerts.</p>
          </div>

          <div class="tl-features">
            <div class="tl-feat">
              <div class="fi fi-green"><mat-icon>map</mat-icon></div>
              <div>
                <h4>Live Color-Coded Map</h4>
                <p>Green for Inside Route • Red for Outside Deviation</p>
              </div>
            </div>
            <div class="tl-feat">
              <div class="fi fi-sky"><mat-icon>two_wheeler</mat-icon></div>
              <div>
                <h4>Rides &amp; Time Targets</h4>
                <p>Assign target rides per route &amp; track on-time completion</p>
              </div>
            </div>
            <div class="tl-feat">
              <div class="fi fi-amber"><mat-icon>groups</mat-icon></div>
              <div>
                <h4>Area-Wise Employee Counts</h4>
                <p>Instant visibility into how many employees are on each track</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="tl-right">
        <div class="tl-card">
          <div class="tl-badge">
            <mat-icon>radar</mat-icon>
            <span>TRACKER ADMIN PORTAL</span>
          </div>

          <h2>Sign In to Tracker Portal</h2>
          <p class="sub">Use your dedicated Tracker Admin credentials to manage routes, rides &amp; live tracking.</p>

          @if (errorMessage()) {
            <div class="err-box">
              <mat-icon>error_outline</mat-icon>
              <span>{{ errorMessage() }}</span>
            </div>
          }

          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="tl-form" novalidate>
            <div class="fg">
              <label>Tracker Admin Email</label>
              <div class="inp-box">
                <mat-icon>mail_outline</mat-icon>
                <input type="email" formControlName="email" placeholder="tracker@technobuzz.com" autocomplete="email" />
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
                <span>Open Tracker Portal</span>
                <mat-icon>arrow_forward</mat-icon>
              }
            </button>
          </form>

          <div class="tl-footer-links">
            <a routerLink="/auth/field-login" class="emp-link">
              <mat-icon>badge</mat-icon> Field Employee Punch-In &amp; Tracking Login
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
    .tl-wrapper { min-height: 100vh; display: grid; grid-template-columns: 1.05fr 1fr; font-family: 'Inter', sans-serif; background: #f8fafc; }
    .tl-left {
      background: linear-gradient(145deg, #0f172a 0%, #064e3b 58%, #0f766e 100%);
      color: #fff; padding: 48px 54px; display: flex; align-items: center;
    }
    .tl-left-inner { max-width: 500px; display: flex; flex-direction: column; gap: 32px; }
    .tl-brand { display: flex; align-items: center; gap: 14px; }
    .tl-logo {
      width: 50px; height: 50px; border-radius: 14px; background: rgba(16, 185, 129, 0.2);
      border: 1px solid rgba(52, 211, 153, 0.4); color: #34d399;
      display: flex; align-items: center; justify-content: center;
    }
    .tl-brand h3 { margin: 0; font-size: 1.25rem; font-weight: 800; }
    .tl-brand p { margin: 2px 0 0; font-size: 0.82rem; color: #a7f3d0; }
    .tl-hero h1 { margin: 0 0 12px; font-size: 2.4rem; font-weight: 800; line-height: 1.15; }
    .tl-hero .hl { color: #34d399; }
    .tl-hero p { margin: 0; color: #cbd5e1; font-size: 0.96rem; line-height: 1.6; }

    .tl-features { display: flex; flex-direction: column; gap: 16px; }
    .tl-feat { display: flex; align-items: center; gap: 14px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); padding: 13px 16px; border-radius: 14px; }
    .fi { width: 40px; height: 40px; border-radius: 11px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .fi-green { background: rgba(34, 197, 94, 0.22); color: #4ade80; }
    .fi-sky { background: rgba(56, 189, 248, 0.22); color: #38bdf8; }
    .fi-amber { background: rgba(251, 191, 36, 0.22); color: #fbbf24; }
    .tl-feat h4 { margin: 0; font-size: 0.92rem; font-weight: 700; }
    .tl-feat p { margin: 2px 0 0; font-size: 0.78rem; color: #cbd5e1; }

    .tl-right { display: flex; align-items: center; justify-content: center; padding: 32px 24px; }
    .tl-card {
      width: 100%; max-width: 430px; background: #fff; border: 1px solid #e2e8f0;
      border-radius: 22px; padding: 34px 32px; box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
    }
    .tl-badge {
      display: inline-flex; align-items: center; gap: 6px; background: #ecfdf5; color: #047857;
      border: 1px solid #a7f3d0; padding: 5px 12px; border-radius: 20px; font-size: 0.72rem;
      font-weight: 800; letter-spacing: 0.05em; margin-bottom: 14px;
    }
    .tl-badge mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .tl-card h2 { margin: 0 0 6px; font-size: 1.5rem; font-weight: 800; color: #0f172a; }
    .tl-card .sub { margin: 0 0 22px; font-size: 0.85rem; color: #64748b; line-height: 1.45; }

    .err-box {
      display: flex; align-items: center; gap: 8px; background: #fef2f2; color: #b91c1c;
      border: 1px solid #fecaca; padding: 10px 12px; border-radius: 11px; font-size: 0.82rem;
      font-weight: 600; margin-bottom: 16px;
    }

    .tl-form { display: flex; flex-direction: column; gap: 16px; }
    .fg { display: flex; flex-direction: column; gap: 6px; }
    .fg label { font-size: 0.8rem; font-weight: 700; color: #334155; }
    .inp-box {
      display: flex; align-items: center; gap: 8px; border: 1.5px solid #cbd5e1;
      border-radius: 11px; padding: 0 12px; background: #fff; transition: border-color 0.15s;
    }
    .inp-box:focus-within { border-color: #059669; box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.12); }
    .inp-box mat-icon { color: #64748b; font-size: 20px; width: 20px; height: 20px; }
    .inp-box input {
      flex: 1; border: none; outline: none; padding: 12px 2px; font-size: 0.9rem; background: transparent;
    }
    .eye-btn { border: none; background: transparent; cursor: pointer; padding: 4px; display: flex; color: #64748b; }

    .btn-submit {
      border: none; background: linear-gradient(135deg, #059669, #0d9488); color: #fff;
      padding: 13px 18px; border-radius: 12px; font-weight: 700; font-size: 0.95rem;
      display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer;
      box-shadow: 0 8px 20px rgba(5, 150, 105, 0.28); margin-top: 4px;
    }
    .btn-submit:disabled { opacity: 0.65; cursor: not-allowed; }

    .tl-footer-links { margin-top: 22px; padding-top: 16px; border-top: 1px solid #f1f5f9; display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .emp-link {
      display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 10px;
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1d4ed8; font-size: 0.81rem; font-weight: 700; text-decoration: none;
    }
    .emp-link mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .back-link {
      display: inline-flex; align-items: center; gap: 5px; color: #475569; text-decoration: none;
      font-size: 0.82rem; font-weight: 600;
    }
    .back-link:hover { color: #059669; }
    .back-link mat-icon { font-size: 16px; width: 16px; height: 16px; }

    @media (max-width: 900px) {
      .tl-wrapper { min-height:100dvh; grid-template-columns:minmax(0,1fr); }
      .tl-right,.tl-card,.inp-box,.inp-box input { min-width:0; }
      .tl-card { overflow-wrap:anywhere; }
      .inp-box,.btn-submit,.eye-btn,.back-link,.emp-link { min-height:46px; }
      .eye-btn { align-items:center; }
      mat-icon { flex-shrink:0; }
      .tl-left { display: none; }
      .tl-right { padding: 20px 14px; }
      .tl-card { padding: 26px 22px; }
    }
  `]
})
export class TrackerLoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      this.router.navigateByUrl(this.authService.getHomeRouteForUser(), { replaceUrl: true });
    }
  }

  isLoading = signal(false);
  hidePwd = signal(true);
  errorMessage = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Please enter a valid Tracker Admin email and password.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { email, password } = this.form.getRawValue();
    this.authService.login(email, password, true).subscribe({
      next: () => {
        const user = this.authService.getCurrentUser()();
        const role = user?.role || (user as any)?.roleName || '';
        const hasGrantedAccess = Boolean((user as any)?.hasTrackerAdminAccess);
        if (!isTrackerAdminRole(role) && !hasGrantedAccess) {
          this.isLoading.set(false);
          this.authService.logout();
          this.errorMessage.set('This account does not have Tracker Admin access. Ask your Tracker Admin to grant you access, or use Field Employee Login.');
          return;
        }
        const returnUrl = this.route.snapshot.queryParams['returnUrl'];
        const target = returnUrl && String(returnUrl).startsWith('/tracker') ? returnUrl : '/tracker/dashboard';
        this.router.navigateByUrl(target);
      },
      error: (err: any) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.userFriendly || 'Invalid Tracker Admin email or password.');
        this.form.controls.password.reset();
      },
      complete: () => {
        this.isLoading.set(false);
      }
    });
  }
}
