import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { ShiftService } from '../../../shifts/services/shift.service';

@Component({
  selector: 'app-my-shift',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule],
  template: `
    <div class="my-shift-page">
      <!-- Header -->
      <div class="page-header">
        <div class="header-left">
          <div class="icon-box">
            <mat-icon>alarm</mat-icon>
          </div>
          <div>
            <h1 class="page-title">My Shift</h1>
            <p class="page-subtitle">View your currently assigned work shift</p>
          </div>
        </div>
      </div>

      <!-- Loading -->
      <div class="loading-state" *ngIf="loading()">
        <div class="spinner"></div>
        <p>Loading your shift...</p>
      </div>

      <!-- No shift -->
      <div class="empty-card" *ngIf="!loading() && !shift()">
        <div class="empty-card__icon">
          <mat-icon>event_busy</mat-icon>
        </div>
        <h2 class="empty-card__title">No Shift Assigned</h2>
        <p class="empty-card__text">You haven't been assigned a shift yet. Please contact your Branch Admin or HR.</p>
      </div>

      <!-- Shift Content -->
      <div class="shift-wrapper" *ngIf="!loading() && shift()">
        
        <!-- Hero card -->
        <div class="shift-hero">
          <!-- Background shapes -->
          <div class="shape shape-1"></div>
          <div class="shape shape-2"></div>
          
          <!-- Decorative Right Side (Clock illustration substitute) -->
          <div class="hero-illustration">
            <div class="clock-circle">
              <mat-icon>schedule</mat-icon>
            </div>
            <div class="calendar-card">
              <mat-icon>event</mat-icon>
            </div>
          </div>

          <div class="hero-content">
            <div class="shift-hero__badge">YOUR CURRENT SHIFT</div>
            <div class="shift-hero__icon">
              <mat-icon>work</mat-icon>
            </div>
            <h2 class="shift-hero__name">{{ shift()!.shift_name || shift()!.shiftName }}</h2>
            
            <div class="shift-hero__timing">
              <div class="timing-block">
                <div class="timing-block__label">START</div>
                <div class="timing-block__time">{{ formatTime(shift()!.start_time || shift()!.startTime) }}</div>
              </div>
              <div class="timing-arrow">
                <mat-icon>arrow_forward</mat-icon>
              </div>
              <div class="timing-block">
                <div class="timing-block__label">END</div>
                <div class="timing-block__time">{{ formatTime(shift()!.end_time || shift()!.endTime) }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Detail Cards -->
        <div class="detail-grid">
          <div class="detail-card">
            <div class="detail-card__icon text-purple">
              <mat-icon>local_cafe</mat-icon>
            </div>
            <div class="detail-card__content">
              <div class="detail-card__label">Break Duration</div>
              <div class="detail-card__value">{{ shift()!.break_duration_minutes || shift()!.breakDurationMinutes || 0 }} min</div>
            </div>
            <div class="detail-card__line line-purple"></div>
          </div>
          
          <div class="detail-card">
            <div class="detail-card__icon text-green">
              <mat-icon>timer</mat-icon>
            </div>
            <div class="detail-card__content">
              <div class="detail-card__label">Grace Time</div>
              <div class="detail-card__value">{{ shift()!.grace_time_minutes || shift()!.graceTimeMinutes || 0 }} min</div>
            </div>
            <div class="detail-card__line line-green"></div>
          </div>

          <div class="detail-card">
            <div class="detail-card__icon text-orange">
              <mat-icon>event_available</mat-icon>
            </div>
            <div class="detail-card__content">
              <div class="detail-card__label">Weekly Off</div>
              <div class="detail-card__value">{{ formatDays(shift()!.weekly_off || shift()!.weeklyOff) }}</div>
            </div>
            <div class="detail-card__line line-orange"></div>
          </div>

          <div class="detail-card">
            <div class="detail-card__icon text-blue">
              <mat-icon>bolt</mat-icon>
            </div>
            <div class="detail-card__content">
              <div class="detail-card__label">Overtime</div>
              <div class="detail-card__value">{{ (shift()!.overtime_enabled || shift()!.overtimeEnabled) ? 'Enabled' : 'Disabled' }}</div>
            </div>
            <div class="detail-card__line line-blue"></div>
          </div>
        </div>

        <!-- Effective dates -->
        <div class="info-card">
          <div class="info-card__header">
            <mat-icon>assignment</mat-icon>
            <h3 class="info-card__title">Assignment Details</h3>
          </div>
          <div class="info-rows">
            <div class="info-row">
              <span class="info-row__label">
                <mat-icon class="sm-icon">calendar_today</mat-icon> Effective From
              </span>
              <span class="info-row__value">
                <mat-icon class="sm-icon">event</mat-icon>
                {{ shift()!.effective_from | date:'dd MMMM yyyy' }}
              </span>
            </div>
            <div class="info-row">
              <span class="info-row__label">
                <mat-icon class="sm-icon">event_busy</mat-icon> Effective To
              </span>
              <span class="info-row__value">{{ shift()!.effective_to ? (shift()!.effective_to | date:'dd MMMM yyyy') : 'Ongoing' }}</span>
            </div>
            <div class="info-row">
              <span class="info-row__label">
                <mat-icon class="sm-icon">category</mat-icon> Shift Type
              </span>
              <span class="type-chip">
                {{ (shift()!.shift_type || shift()!.shiftType) | titlecase }}
              </span>
            </div>
          </div>
        </div>

        <!-- Weekly schedule visual -->
        <div class="week-card">
          <div class="week-card__header">
            <mat-icon>date_range</mat-icon>
            <h3 class="week-card__title">Your Weekly Schedule</h3>
          </div>
          <div class="week-grid">
            <div *ngFor="let day of allDays"
              class="week-day"
              [class.week-day--off]="isOffDay(day)"
              [class.week-day--work]="!isOffDay(day)">
              <div class="week-day__name">{{ day | slice:0:3 | titlecase }}</div>
              <div class="week-day__status">
                <mat-icon>{{ isOffDay(day) ? 'event_busy' : 'domain' }}</mat-icon>
              </div>
              <div class="week-day__label">{{ isOffDay(day) ? 'Off' : 'Work' }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Error -->
      <div class="alert alert--error" *ngIf="error()">{{ error() }}</div>
    </div>
  `,
  styles: [`
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

    :host { display: block; font-family: 'Inter', sans-serif; background: #f8f9fe; min-height: 100vh; }
    .my-shift-page { padding: 40px 20px; width: 100%; max-width: 1000px; margin: 0 auto; }

    .page-header { margin-bottom: 28px; }
    .header-left { display: flex; align-items: center; gap: 16px; }
    .icon-box {
      width: 52px;
      height: 52px;
      background: #f5f3ff;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .icon-box mat-icon {
      color: #7c3aed;
      font-size: 26px;
      width: 26px;
      height: 26px;
    }

    .page-title { font-size: 24px; font-weight: 800; color: #0f172a; margin: 0 0 4px; display: flex; align-items: center; gap: 10px; }
    .page-subtitle { color: #64748b; margin: 0; font-size: 14px; font-weight: 500; }

    /* Loading & Empty */
    .loading-state, .empty-card { padding: 60px; text-align: center; color: #64748b; background: #fff; border-radius: 20px; }
    .spinner { width: 40px; height: 40px; border: 3px solid #e2e8f0; border-top-color: #6366f1; border-radius: 50%; animation: spin .7s linear infinite; margin: 0 auto 12px; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .empty-card__icon mat-icon { font-size: 56px; width: 56px; height: 56px; margin-bottom: 16px; color: #cbd5e1; }
    .empty-card__title { font-size: 20px; font-weight: 700; color: #1e293b; margin: 0 0 10px; }

    .shift-wrapper { display: flex; flex-direction: column; gap: 24px; }

    /* Hero */
    .shift-hero { 
      position: relative;
      border-radius: 24px; 
      padding: 40px; 
      text-align: center; 
      background: linear-gradient(to right, #f5f3ff, #eef2ff);
      overflow: hidden;
      box-shadow: 0 10px 25px rgba(99, 102, 241, 0.05);
      border: 1px solid #e0e7ff;
    }
    
    .shape {
      position: absolute;
      border-radius: 50%;
      background: rgba(99, 102, 241, 0.05);
    }
    .shape-1 { width: 300px; height: 300px; top: -100px; left: -100px; }
    .shape-2 { width: 200px; height: 200px; bottom: -50px; left: 20%; }

    .hero-illustration {
      position: absolute;
      right: 50px;
      top: 50%;
      transform: translateY(-50%);
      width: 180px;
      height: 180px;
      display: none; /* hidden on small screens */
    }
    @media (min-width: 800px) {
      .hero-illustration { display: block; }
    }
    .clock-circle {
      position: absolute;
      right: 0;
      top: 10px;
      width: 140px;
      height: 140px;
      background: #7c3aed;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 20px 40px rgba(124, 58, 237, 0.3);
    }
    .clock-circle mat-icon { font-size: 80px; width: 80px; height: 80px; color: white; }
    .calendar-card {
      position: absolute;
      left: 0;
      bottom: 20px;
      width: 80px;
      height: 80px;
      background: white;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 15px 30px rgba(0,0,0,0.1);
      transform: rotate(-10deg);
    }
    .calendar-card mat-icon { font-size: 40px; width: 40px; height: 40px; color: #3b82f6; }

    .hero-content {
      position: relative;
      z-index: 2;
    }

    .shift-hero__badge { 
      display: inline-block; 
      background: #7c3aed; 
      color: #fff;
      border-radius: 20px; 
      padding: 6px 16px; 
      font-size: 11px; 
      font-weight: 700; 
      letter-spacing: 1px; 
      margin-bottom: 24px; 
      box-shadow: 0 4px 10px rgba(124, 58, 237, 0.3);
    }
    .shift-hero__icon {
      width: 64px;
      height: 64px;
      background: white;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 16px;
      box-shadow: 0 10px 20px rgba(99, 102, 241, 0.15);
    }
    .shift-hero__icon mat-icon { font-size: 32px; width: 32px; height: 32px; color: #4f46e5; }
    
    .shift-hero__name { 
      font-size: 32px; 
      font-weight: 800; 
      color: #0f172a;
      margin: 0 0 32px; 
    }
    
    .shift-hero__timing { 
      display: flex; 
      align-items: center; 
      justify-content: center; 
      gap: 32px; 
    }
    .timing-block { text-align: center; }
    .timing-block__label { font-size: 11px; font-weight: 700; color: #64748b; letter-spacing: 1px; margin-bottom: 6px; }
    .timing-block__time { font-size: 26px; font-weight: 800; color: #1e3a8a; }
    .timing-arrow { 
      width: 40px; height: 40px;
      background: white; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 10px rgba(0,0,0,0.05);
      color: #94a3b8;
    }
    .timing-arrow mat-icon { font-size: 20px; width: 20px; height: 20px; }

    /* Detail cards */
    .detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px; }
    .detail-card { 
      background: #fff; 
      border-radius: 16px; 
      padding: 24px; 
      display: flex;
      align-items: center;
      gap: 16px;
      position: relative;
      overflow: hidden;
      box-shadow: 0 10px 25px rgba(0,0,0,0.03); 
    }
    .detail-card__icon { 
      width: 48px; height: 48px;
      border-radius: 12px;
      display: flex; align-items: center; justify-content: center;
      background: #f8fafc;
    }
    .detail-card__icon.text-purple { color: #8b5cf6; background: #f5f3ff; }
    .detail-card__icon.text-green { color: #10b981; background: #ecfdf5; }
    .detail-card__icon.text-orange { color: #f59e0b; background: #fffbeb; }
    .detail-card__icon.text-blue { color: #3b82f6; background: #eff6ff; }
    .detail-card__icon mat-icon { font-size: 24px; width: 24px; height: 24px; }
    
    .detail-card__content { flex: 1; }
    .detail-card__label { font-size: 12px; color: #64748b; font-weight: 600; margin-bottom: 4px; }
    .detail-card__value { font-size: 18px; font-weight: 700; color: #0f172a; }
    
    .detail-card__line { position: absolute; bottom: 0; left: 24px; right: 24px; height: 3px; border-radius: 3px 3px 0 0; }
    .line-purple { background: #8b5cf6; }
    .line-green { background: #10b981; }
    .line-orange { background: #f59e0b; }
    .line-blue { background: #3b82f6; }

    /* Info card */
    .info-card, .week-card { 
      background: #fff; 
      border-radius: 20px; 
      padding: 32px; 
      box-shadow: 0 10px 25px rgba(0,0,0,0.03); 
    }
    .info-card__header, .week-card__header {
      display: flex; align-items: center; gap: 12px; margin-bottom: 24px;
    }
    .info-card__header mat-icon, .week-card__header mat-icon { color: #6366f1; }
    .info-card__title, .week-card__title { font-size: 18px; font-weight: 700; color: #1e293b; margin: 0; }
    
    .info-rows { display: flex; flex-direction: column; gap: 0; border: 1px solid #f1f5f9; border-radius: 12px; overflow: hidden; }
    .info-row { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid #f1f5f9; background: #fff; }
    .info-row:nth-child(even) { background: #f8fafc; }
    .info-row:last-child { border-bottom: none; }
    
    .info-row__label { font-size: 14px; color: #64748b; font-weight: 500; display: flex; align-items: center; gap: 8px; }
    .info-row__value { font-size: 14px; font-weight: 600; color: #1e293b; display: flex; align-items: center; gap: 8px; }
    .sm-icon { font-size: 16px; width: 16px; height: 16px; color: #94a3b8; }

    /* Type chip */
    .type-chip { padding: 6px 16px; border-radius: 20px; font-size: 12px; font-weight: 700; background: #f3e8ff; color: #7c3aed; }

    /* Week card */
    .week-card { overflow-x: auto; }
    .week-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 12px; min-width: 600px; }
    .week-day { border-radius: 12px; padding: 20px 12px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; }
    .week-day--work { background: #ecfdf5; }
    .week-day--off { background: #fef2f2; }
    
    .week-day__name { font-size: 14px; font-weight: 700; margin-bottom: 12px; }
    .week-day--work .week-day__name { color: #10b981; }
    .week-day--off .week-day__name { color: #ef4444; }
    
    .week-day__status mat-icon { font-size: 28px; width: 28px; height: 28px; margin-bottom: 8px; }
    .week-day--work .week-day__status mat-icon { color: #10b981; }
    .week-day--off .week-day__status mat-icon { color: #ef4444; }
    
    .week-day__label { font-size: 12px; font-weight: 600; }
    .week-day--work .week-day__label { color: #10b981; }
    .week-day--off .week-day__label { color: #ef4444; }

    /* Alert */
    .alert { padding: 16px 20px; border-radius: 12px; margin-top: 20px; font-size: 14px; font-weight: 500; }
    .alert--error { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
  `]
})
export class MyShiftComponent implements OnInit {
  private shiftService = inject(ShiftService);

  shift = signal<any | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);

  allDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

  ngOnInit() {
    this.shiftService.getMyShift().subscribe({
      next: (res) => {
        this.shift.set(res.data || null);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to load shift');
        this.loading.set(false);
      }
    });
  }

  formatTime(time: string): string {
    if (!time) return '--';
    const [h, m] = time.split(':');
    const hour = parseInt(h);
    return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
  }

  formatDays(days: string[] | null): string {
    if (!days || !days.length) return 'None';
    return days.map(d => d.charAt(0).toUpperCase() + d.slice(1, 3)).join(', ');
  }

  isOffDay(day: string): boolean {
    const offDays: string[] = this.shift()?.weekly_off || this.shift()?.weeklyOff || [];
    return offDays.includes(day);
  }
}
