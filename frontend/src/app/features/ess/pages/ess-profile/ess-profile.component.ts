import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DatePipe, TitleCasePipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-ess-profile',
  standalone: true,
  imports: [CommonModule, MatCardModule, MatIconModule, MatProgressSpinnerModule, MatChipsModule, RouterModule, MatButtonModule, DatePipe, TitleCasePipe],
  template: `
    <div class="profile-wrap">

      @if (isLoading()) {
        <div class="loading-state">
          <mat-spinner diameter="48"></mat-spinner>
          <p>Loading your profile...</p>
        </div>
      } @else if (profile()) {

        <!-- Hero -->
        <div class="profile-hero">
          <div class="avatar-circle">{{ initials() }}</div>
          <div class="hero-info">
            <h1 class="hero-name">{{ profile().first_name }} {{ profile().last_name }}</h1>
            <p class="hero-role">{{ profile().designation_name || 'Employee' }}</p>
            <div class="hero-tags">
              <span class="tag tag-dept">
                <mat-icon>business</mat-icon>{{ profile().department_name || '—' }}
              </span>
              <span class="tag tag-code">
                <mat-icon>badge</mat-icon>{{ profile().employee_code }}
              </span>
              <span class="tag" [class]="'tag-status-' + profile().status">
                <mat-icon>circle</mat-icon>{{ profile().status | titlecase }}
              </span>
            </div>
          </div>
        </div>

        <!-- Cards Grid -->
        <div class="cards-grid">

          <!-- Personal Info -->
          <mat-card class="info-card">
            <div class="card-title"><mat-icon>person</mat-icon> Personal Information</div>
            <div class="info-list">
              <div class="info-row">
                <span class="info-key">Email</span>
                <span class="info-val">{{ profile().email || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Phone</span>
                <span class="info-val">{{ profile().contact_number || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Gender</span>
                <span class="info-val">{{ (profile().gender | titlecase) || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Date of Birth</span>
                <span class="info-val">{{ profile().date_of_birth ? (profile().date_of_birth | date:'mediumDate') : '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Address</span>
                <span class="info-val">{{ profile().address || '—' }}</span>
              </div>
            </div>
          </mat-card>

          <!-- Employment Info -->
          <mat-card class="info-card">
            <div class="card-title"><mat-icon>work</mat-icon> Employment Details</div>
            <div class="info-list">
              <div class="info-row">
                <span class="info-key">Department</span>
                <span class="info-val">{{ profile().department_name || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Designation</span>
                <span class="info-val">{{ profile().designation_name || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Reporting Manager</span>
                <span class="info-val">{{ profile().reporting_manager || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Employment Type</span>
                <span class="info-val">{{ (profile().employment_type | titlecase) || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Salary Type</span>
                <span class="info-val">{{ (profile().salary_type | titlecase) || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Joining Date</span>
                <span class="info-val">{{ profile().joining_date ? (profile().joining_date | date:'mediumDate') : '—' }}</span>
              </div>
            </div>
          </mat-card>

          <!-- Bank Info -->
          <mat-card class="info-card">
            <div class="card-title"><mat-icon>account_balance</mat-icon> Bank Details</div>
            <div class="info-list">
              <div class="info-row">
                <span class="info-key">Bank Name</span>
                <span class="info-val">{{ profile().bank_name || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Account Number</span>
                <span class="info-val">{{ profile().bank_account_number ? maskAccount(profile().bank_account_number) : '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">IFSC Code</span>
                <span class="info-val">{{ profile().bank_ifsc || '—' }}</span>
              </div>
            </div>
          </mat-card>

          <!-- Statutory Info -->
          <mat-card class="info-card">
            <div class="card-title"><mat-icon>gavel</mat-icon> Statutory Details</div>
            <div class="info-list">
              <div class="info-row">
                <span class="info-key">PAN Number</span>
                <span class="info-val">{{ profile().pan_number ? maskPan(profile().pan_number) : '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">Aadhaar Number</span>
                <span class="info-val">{{ profile().aadhaar_number ? maskAadhaar(profile().aadhaar_number) : '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">PF Number</span>
                <span class="info-val">{{ profile().pf_number || '—' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">ESI Number</span>
                <span class="info-val">{{ profile().esi_number || '—' }}</span>
              </div>
            </div>
          </mat-card>

        </div>

        <!-- Back button -->
        <div class="back-row">
          <a mat-stroked-button routerLink="/dashboard">
            <mat-icon>arrow_back</mat-icon> Back to Dashboard
          </a>
        </div>

      } @else {
        <div class="empty-state">
          <mat-icon>person_off</mat-icon>
          <p>No profile found for your account.</p>
        </div>
      }

    </div>
  `,
  styles: [`
    .profile-wrap { padding: 28px; max-width: 1000px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px; }

    .loading-state { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 300px; gap: 16px; color: var(--text-muted); }
    .empty-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; min-height: 300px; color: var(--text-muted); }
    .empty-state mat-icon { font-size: 64px; width: 64px; height: 64px; }

    /* Hero */
    .profile-hero { display: flex; align-items: center; gap: 24px; background: linear-gradient(135deg, var(--primary-color), var(--secondary-color)); color: #fff; border-radius: var(--radius-xl); padding: 32px 36px; box-shadow: var(--shadow-md); }
    .avatar-circle { width: 80px; height: 80px; border-radius: 50%; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center; font-size: 2rem; font-weight: 700; flex-shrink: 0; border: 3px solid rgba(255,255,255,0.4); }
    .hero-name { font-size: 1.8rem; font-weight: 700; margin: 0 0 4px; }
    .hero-role { color: rgba(255,255,255,0.75); margin: 0 0 14px; font-size: 1rem; }
    .hero-tags { display: flex; flex-wrap: wrap; gap: 8px; }
    .tag { display: inline-flex; align-items: center; gap: 5px; padding: 5px 12px; border-radius: var(--radius-pill); font-size: 0.82rem; font-weight: 500; background: rgba(255,255,255,0.15); backdrop-filter: blur(4px); }
    .tag mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .tag-status-active { background: rgba(16, 185, 129, 0.4); }
    .tag-status-inactive { background: rgba(239, 68, 68, 0.4); }

    /* Cards */
    .cards-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
    .info-card { border-radius: var(--radius-xl); padding: 24px; box-shadow: var(--shadow-sm); background: var(--card-bg); transition: var(--transition-normal); }
    .info-card:hover { box-shadow: var(--shadow-md); transform: translateY(-2px); }
    .card-title { display: flex; align-items: center; gap: 8px; font-size: 1rem; font-weight: 700; color: var(--text-main); margin-bottom: 18px; padding-bottom: 12px; border-bottom: 1px solid var(--border-color); }
    .card-title mat-icon { color: var(--primary-color); }
    .info-list { display: flex; flex-direction: column; gap: 12px; }
    .info-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .info-key { color: var(--text-muted); font-size: 0.85rem; font-weight: 500; flex-shrink: 0; }
    .info-val { color: var(--text-main); font-size: 0.9rem; font-weight: 500; text-align: right; word-break: break-all; }

    .back-row { display: flex; justify-content: flex-start; }

    @media (max-width: 700px) {
      .profile-hero { flex-direction: column; text-align: center; padding: 24px 20px; }
      .hero-tags { justify-content: center; }
      .cards-grid { grid-template-columns: 1fr; }
      .info-row { flex-direction: column; }
      .info-val { text-align: left; }
    }
  `]
})
export class EssProfileComponent implements OnInit {
  private http = inject(HttpClient);

  profile = signal<any>(null);
  isLoading = signal<boolean>(true);

  initials = () => {
    const p = this.profile();
    if (!p) return '?';
    return `${(p.first_name || '')[0] || ''}${(p.last_name || '')[0] || ''}`.toUpperCase();
  };

  ngOnInit() {
    this.http.get<any>(`${environment.apiBaseUrl}/ess/profile`).subscribe({
      next: (res) => {
        if (res.success) this.profile.set(res.data);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }

  maskAccount(val: string) {
    return val.length > 4 ? '●'.repeat(val.length - 4) + val.slice(-4) : val;
  }

  maskPan(val: string) {
    return val.length > 4 ? val.slice(0, 2) + '●'.repeat(val.length - 4) + val.slice(-2) : val;
  }

  maskAadhaar(val: string) {
    return val.length > 4 ? '●●●● ●●●● ' + val.slice(-4) : val;
  }
}
