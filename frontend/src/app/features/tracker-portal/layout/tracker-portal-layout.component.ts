import { Component, OnInit, DestroyRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { AuthService } from '../../../core/services/auth.service';
import { RealTimeService } from '../../../core/services/real-time';

@Component({
  selector: 'app-tracker-portal-layout',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatSnackBarModule],
  template: `
    <div class="tp-shell" [class.mob-open]="mobileMenuOpen()">
      <!-- Mobile Backdrop -->
      @if (mobileMenuOpen()) {
        <div class="tp-backdrop" (click)="mobileMenuOpen.set(false)"></div>
      }

      <!-- Dedicated Tracker Admin Sidebar -->
      <aside class="tp-sidebar">
        <div class="tp-brand">
          <div class="tp-brand-ico"><mat-icon>share_location</mat-icon></div>
          <div>
            <strong>Siddhivinayak Group</strong>
            <small>Field Operations Portal</small>
          </div>
          <button type="button" class="mob-close" (click)="mobileMenuOpen.set(false)">
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <nav class="tp-nav">
          <div style="font-size:0.65rem;font-weight:800;color:#64748b;letter-spacing:0.08em;padding:6px 12px 2px;text-transform:uppercase;">Daily Work</div>
          <a routerLink="/tracker/dashboard" routerLinkActive="active" (click)="mobileMenuOpen.set(false)">
            <mat-icon>dashboard</mat-icon>
            <span>Dashboard</span>
          </a>
          <a routerLink="/tracker/live-map" routerLinkActive="active" (click)="mobileMenuOpen.set(false)">
            <mat-icon>map</mat-icon>
            <span>Live Map</span>
          </a>
          <a routerLink="/tracker/operations" [queryParams]="{ tab: 'attendance' }" (click)="mobileMenuOpen.set(false)">
            <mat-icon>photo_camera</mat-icon>
            <span>Attendance &amp; Faces</span>
          </a>
          <a routerLink="/tracker/operations" [queryParams]="{ tab: 'face-logs' }" (click)="mobileMenuOpen.set(false)">
            <mat-icon>face_retouching_natural</mat-icon>
            <span>Face Scan Logs</span>
          </a>

          <div style="font-size:0.65rem;font-weight:800;color:#64748b;letter-spacing:0.08em;padding:12px 12px 2px;text-transform:uppercase;">Team &amp; Routes</div>
          <a routerLink="/tracker/operations" [queryParams]="{ tab: 'staff' }" (click)="mobileMenuOpen.set(false)">
            <mat-icon>person_add</mat-icon>
            <span>Employees &amp; Staff</span>
          </a>
          <a routerLink="/tracker/routes" routerLinkActive="active" (click)="mobileMenuOpen.set(false)">
            <mat-icon>alt_route</mat-icon>
            <span>Assign Routes</span>
          </a>
          <a routerLink="/tracker/operations" [queryParams]="{ tab: 'roster' }" (click)="mobileMenuOpen.set(false)">
            <mat-icon>history</mat-icon>
            <span>Zones &amp; Previous Roster</span>
          </a>

          <div style="font-size:0.65rem;font-weight:800;color:#64748b;letter-spacing:0.08em;padding:12px 12px 2px;text-transform:uppercase;">Admin &amp; Reports</div>
          <a routerLink="/tracker/operations" [queryParams]="{ tab: 'approvals' }" (click)="mobileMenuOpen.set(false)">
            <mat-icon>verified_user</mat-icon>
            <span>Device &amp; Face Approvals</span>
          </a>
          <a routerLink="/tracker/reports" routerLinkActive="active" (click)="mobileMenuOpen.set(false)">
            <mat-icon>assessment</mat-icon>
            <span>Reports &amp; Excel</span>
          </a>
          <a routerLink="/tracker/accounts" routerLinkActive="active" (click)="mobileMenuOpen.set(false)">
            <mat-icon>manage_accounts</mat-icon>
            <span>Logins &amp; Access</span>
          </a>
          <details #settingsMenu class="tp-settings">
            <summary>
              <mat-icon>settings</mat-icon>
              <span>Settings</span>
              <mat-icon class="tp-chevron">expand_more</mat-icon>
            </summary>
            <a routerLink="/tracker/attendance-review" routerLinkActive="active" ariaCurrentWhenActive="page"
               (isActiveChange)="settingsMenu.open = $event" (click)="mobileMenuOpen.set(false)">
              <mat-icon>fact_check</mat-icon>
              <span>Attendance Review</span>
            </a>
          </details>
        </nav>

        <div class="tp-sidebar-foot">
          <div class="tp-user-box">
            <div class="tp-avatar">TA</div>
            <div class="tp-user-meta">
              <strong>{{ userName() }}</strong>
              <small>{{ userEmail() }}</small>
            </div>
          </div>
          <button type="button" class="btn-tp-logout" (click)="logout()">
            <mat-icon>logout</mat-icon>
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <!-- Main Area -->
      <div class="tp-main">
        <header class="tp-topbar">
          <div class="tp-top-left">
            <button type="button" class="mob-menu-btn" (click)="mobileMenuOpen.set(true)">
              <mat-icon>menu</mat-icon>
            </button>
            <span class="tp-top-badge">
              <span class="live-dot"></span>
              FIELD TRACKING CONTROL CENTER
            </span>
            @if (companyScopeLabel()) {
              <span class="tp-company-badge">
                <mat-icon>business</mat-icon>
                <span>{{ companyScopeLabel() }}</span>
              </span>
            }
          </div>

          <div class="tp-top-right">
            @if (liveAlertCount() > 0) {
              <button type="button" class="alert-pill-btn" (click)="openAlerts()">
                <mat-icon>notifications_active</mat-icon>
                <span>{{ liveAlertCount() }} New Alert(s)</span>
              </button>
            }
            <button type="button" class="top-logout-btn" (click)="logout()" title="Logout">
              <mat-icon>logout</mat-icon>
              <span class="hide-sm">Logout</span>
            </button>
          </div>
        </header>

        <main class="tp-content">
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .tp-shell { display: flex; min-height: 100vh; background: #f1f5f9; font-family: 'Inter', sans-serif; }
    .tp-backdrop { display: none; }

    .tp-sidebar {
      width: 256px; background: #0f172a; color: #e2e8f0;
      display: flex; flex-direction: column; flex-shrink: 0;
      position: sticky; top: 0; height: 100vh; z-index: 400;
    }
    .tp-brand {
      padding: 18px 18px 16px; border-bottom: 1px solid rgba(255,255,255,0.08);
      display: flex; align-items: center; gap: 11px;
    }
    .tp-brand-ico {
      width: 40px; height: 40px; border-radius: 11px;
      background: linear-gradient(135deg, #10b981, #0ea5e9); color: #fff;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .tp-brand strong { display: block; font-size: 0.98rem; font-weight: 800; color: #fff; }
    .tp-brand small { display: block; font-size: 0.72rem; color: #94a3b8; }
    .mob-close { display: none; margin-left: auto; border: none; background: transparent; color: #cbd5e1; cursor: pointer; }

    .tp-nav { flex: 1; padding: 14px 12px; display: flex; flex-direction: column; gap: 4px; overflow-y: auto; }
    .tp-nav a, .tp-settings summary {
      display: flex; align-items: center; gap: 11px; padding: 11px 13px; border-radius: 10px;
      color: #cbd5e1; text-decoration: none; font-size: 0.86rem; font-weight: 600; transition: all 0.15s;
    }
    .tp-nav mat-icon { font-size: 20px; width: 20px; height: 20px; color: #94a3b8; }
    .tp-nav a:hover, .tp-settings summary:hover { background: rgba(255,255,255,0.07); color: #fff; }
    .tp-settings summary { cursor: pointer; list-style: none; }
    .tp-settings summary::-webkit-details-marker { display: none; }
    .tp-settings .tp-chevron { margin-left: auto; }
    .tp-settings[open] .tp-chevron { transform: rotate(180deg); }
    .tp-settings a { margin: 4px 0 0 14px; }
    .tp-nav a.active { background: linear-gradient(135deg, #059669, #0d9488); color: #fff; box-shadow: 0 4px 14px rgba(5, 150, 105, 0.35); }
    .tp-nav a.active mat-icon { color: #fff; }

    .tp-sidebar-foot {
      padding: 14px; border-top: 1px solid rgba(255,255,255,0.08); display: flex; flex-direction: column; gap: 10px;
    }
    .tp-user-box { display: flex; align-items: center; gap: 10px; }
    .tp-avatar {
      width: 36px; height: 36px; border-radius: 10px; background: #1e293b; color: #34d399;
      font-weight: 800; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .tp-user-meta { min-width: 0; }
    .tp-user-meta strong { display: block; font-size: 0.82rem; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tp-user-meta small { display: block; font-size: 0.7rem; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .btn-tp-logout {
      width: 100%; border: 1px solid rgba(248, 113, 113, 0.35); background: rgba(239, 68, 68, 0.14);
      color: #fca5a5; padding: 8px 12px; border-radius: 9px; font-weight: 700; font-size: 0.8rem;
      display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;
    }
    .btn-tp-logout:hover { background: rgba(239, 68, 68, 0.28); color: #fff; }

    .tp-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .tp-topbar {
      height: 60px; background: #fff; border-bottom: 1px solid #e2e8f0; padding: 0 22px;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      position: sticky; top: 0; z-index: 300;
    }
    .tp-top-left { display: flex; align-items: center; gap: 12px; }
    .mob-menu-btn { display: none; border: 1px solid #e2e8f0; background: #f8fafc; width: 38px; height: 38px; border-radius: 9px; cursor: pointer; align-items: center; justify-content: center; }
    .tp-top-badge {
      display: inline-flex; align-items: center; gap: 7px; background: #ecfdf5; color: #047857;
      border: 1px solid #a7f3d0; padding: 5px 12px; border-radius: 20px; font-size: 0.72rem; font-weight: 800; letter-spacing: 0.04em;
    }
    .tp-company-badge {
      display: inline-flex; align-items: center; gap: 5px; background: #eef2ff; color: #3730a3;
      border: 1px solid #c7d2fe; padding: 5px 12px; border-radius: 20px; font-size: 0.76rem; font-weight: 700;
    }
    .tp-company-badge mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; animation: tp-pulse 1.5s infinite; }
    @keyframes tp-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }

    .tp-top-right { display: flex; align-items: center; gap: 10px; }
    .alert-pill-btn {
      border: 1px solid #fca5a5; background: #fef2f2; color: #dc2626; padding: 6px 12px; border-radius: 20px;
      font-size: 0.78rem; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
    }
    .alert-pill-btn mat-icon { font-size: 17px; width: 17px; height: 17px; }
    .top-logout-btn {
      border: 1px solid #e2e8f0; background: #fff; color: #dc2626; padding: 7px 12px; border-radius: 9px;
      font-size: 0.8rem; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
    }
    .top-logout-btn:hover { background: #fef2f2; border-color: #fecaca; }
    .top-logout-btn mat-icon { font-size: 18px; width: 18px; height: 18px; }

    .tp-content { flex: 1; padding: 20px 24px 90px; max-width: 1440px; width: 100%; margin: 0 auto; box-sizing: border-box; }

    @media (max-width: 960px) {
      .mob-menu-btn { display: inline-flex; }
      .mob-close { display: inline-flex; }
      .tp-sidebar {
        position: fixed; left: -270px; top: 0; bottom: 0; transition: left 0.22s ease;
        box-shadow: 12px 0 35px rgba(15,23,42,0.35);
      }
      .tp-shell.mob-open .tp-sidebar { left: 0; }
      .tp-shell.mob-open .tp-backdrop {
        display: block; position: fixed; inset: 0; background: rgba(15,23,42,0.5); z-index: 350;
      }
      .tp-content { padding: 14px; }
      .hide-sm { display: none; }
    }
  `]
})
export class TrackerPortalLayoutComponent implements OnInit {
  private authService = inject(AuthService);
  private realTime = inject(RealTimeService);
  private router = inject(Router);
  private snackBar = inject(MatSnackBar);
  private destroyRef = inject(DestroyRef);

  mobileMenuOpen = signal(false);
  liveAlertCount = signal(0);

  userName(): string {
    const u = this.authService.getCurrentUser()();
    return u ? `${u.firstName || 'Tracker'} ${u.lastName || 'Admin'}`.trim() : 'Tracker Admin';
  }

  userEmail(): string {
    return this.authService.getCurrentUser()()?.email || '';
  }

  companyScopeLabel(): string {
    const u: any = this.authService.getCurrentUser()();
    if (!u?.companyName) return '';
    return u.branchName ? `${u.companyName} • ${u.branchName}` : `${u.companyName} • All Branches`;
  }

  ngOnInit(): void {
    this.realTime.onWorkAreaAlert()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload: any) => {
        this.liveAlertCount.update((c) => c + 1);
        const msg = payload?.title || payload?.message || 'New Field Tracking Alert!';
        this.snackBar.open(msg, 'View', { duration: 6000 });
      });
  }

  openAlerts(): void {
    this.liveAlertCount.set(0);
    this.router.navigate(['/tracker/live-map']);
  }

  logout(): void {
    this.authService.logout();
    this.router.navigateByUrl('/auth/tracker-login');
  }
}
