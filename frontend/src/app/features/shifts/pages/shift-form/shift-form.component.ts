import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { ShiftService } from '../../services/shift.service';
import { ShiftType, WeekDay } from '../../models/shift.models';

const WEEK_DAYS: { value: WeekDay; label: string }[] = [
  { value: 'monday', label: 'Mon' },
  { value: 'tuesday', label: 'Tue' },
  { value: 'wednesday', label: 'Wed' },
  { value: 'thursday', label: 'Thu' },
  { value: 'friday', label: 'Fri' },
  { value: 'saturday', label: 'Sat' },
  { value: 'sunday', label: 'Sun' },
];

@Component({
  selector: 'app-shift-form',
  standalone: true,
  imports: [CommonModule, RouterModule, ReactiveFormsModule],
  template: `
    <div class="form-page">
      <!-- Back header -->
      <div class="back-header">
        <button class="back-btn" routerLink="/shifts">
          ← Back to Shifts
        </button>
      </div>

      <div class="form-container">
        <!-- Left: Form -->
        <div class="form-card">
          <div class="form-card__header">
            <div class="form-icon">⏰</div>
            <div>
              <h1 class="form-title">{{ isEdit ? 'Edit Shift' : 'Create Shift' }}</h1>
              <p class="form-subtitle">{{ isEdit ? 'Update shift template details' : 'Define a new shift template for your organization' }}</p>
            </div>
          </div>

          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="shift-form">

            <!-- Shift Name -->
            <div class="form-section">
              <h3 class="section-title">📋 Basic Information</h3>
              <div class="form-row">
                <div class="form-group form-group--full">
                  <label class="form-label">Shift Name <span class="required">*</span></label>
                  <input type="text" class="form-input" formControlName="name" placeholder="e.g. General Shift, Morning Shift" />
                  <div class="form-error" *ngIf="form.get('name')?.invalid && form.get('name')?.touched">Shift name is required</div>
                </div>
              </div>

              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">Shift Type <span class="required">*</span></label>
                  <div class="type-selector">
                    <button type="button" *ngFor="let t of shiftTypes"
                      class="type-option"
                      [class.type-option--selected]="form.get('shiftType')?.value === t.value"
                      (click)="form.get('shiftType')?.setValue(t.value)">
                      <span class="type-option__icon">{{ t.icon }}</span>
                      <span class="type-option__label">{{ t.label }}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Timing -->
            <div class="form-section">
              <h3 class="section-title">🕐 Shift Timing</h3>
              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">Start Time <span class="required">*</span></label>
                  <input type="time" class="form-input" formControlName="startTime" />
                  <div class="form-error" *ngIf="form.get('startTime')?.invalid && form.get('startTime')?.touched">Start time is required</div>
                </div>
                <div class="form-group">
                  <label class="form-label">End Time <span class="required">*</span></label>
                  <input type="time" class="form-input" formControlName="endTime" />
                  <div class="form-error" *ngIf="form.get('endTime')?.invalid && form.get('endTime')?.touched">End time is required</div>
                </div>
                <div class="form-group">
                  <label class="form-label">Break Duration (minutes)</label>
                  <input type="number" class="form-input" formControlName="breakDurationMinutes" min="0" max="120" />
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">Grace Time (minutes)</label>
                  <input type="number" class="form-input" formControlName="graceTimeMinutes" min="0" max="60" />
                  <div class="form-hint">Allowance for late arrivals</div>
                </div>
              </div>
            </div>

            <!-- Weekly Off -->
            <div class="form-section">
              <h3 class="section-title">📅 Weekly Off Days</h3>
              <div class="day-selector">
                <button type="button"
                  *ngFor="let day of weekDays"
                  class="day-btn"
                  [class.day-btn--selected]="isWeeklyOffSelected(day.value)"
                  (click)="toggleWeeklyOff(day.value)">
                  {{ day.label }}
                </button>
              </div>
              <div class="form-hint">Selected: {{ getSelectedDaysLabel() }}</div>
            </div>

            <!-- Overtime -->
            <div class="form-section">
              <h3 class="section-title">⚡ Overtime Settings</h3>
              <div class="form-row">
                <div class="form-group">
                  <div class="toggle-row">
                    <div>
                      <div class="form-label">Enable Overtime</div>
                      <div class="form-hint">Track hours beyond shift time</div>
                    </div>
                    <label class="toggle">
                      <input type="checkbox" formControlName="overtimeEnabled" />
                      <span class="toggle__slider"></span>
                    </label>
                  </div>
                </div>
                <div class="form-group" *ngIf="form.get('overtimeEnabled')?.value">
                  <label class="form-label">Overtime After (minutes)</label>
                  <input type="number" class="form-input" formControlName="overtimeAfterMinutes" min="0" />
                  <div class="form-hint">Minutes after shift end to start counting OT</div>
                </div>
              </div>
            </div>

            <!-- Status -->
            <div class="form-section">
              <div class="toggle-row">
                <div>
                  <div class="form-label">Active Status</div>
                  <div class="form-hint">Inactive shifts cannot be assigned</div>
                </div>
                <label class="toggle">
                  <input type="checkbox" formControlName="isActive" />
                  <span class="toggle__slider"></span>
                </label>
              </div>
            </div>

            <!-- Error -->
            <div class="alert alert--error" *ngIf="error()">{{ error() }}</div>
            <div class="alert alert--success" *ngIf="success()">{{ success() }}</div>

            <!-- Actions -->
            <div class="form-actions">
              <button type="button" class="btn btn--ghost" routerLink="/shifts">Cancel</button>
              <button type="submit" class="btn btn--primary" [disabled]="submitting() || form.invalid">
                <span class="spinner-sm" *ngIf="submitting()"></span>
                {{ isEdit ? 'Update Shift' : 'Create Shift' }}
              </button>
            </div>
          </form>
        </div>

        <!-- Right: Preview Card -->
        <div class="preview-card">
          <h3 class="preview-title">Live Preview</h3>
          <div class="shift-preview">
            <div class="shift-preview__header" [ngClass]="'shift-preview__header--' + (form.get('shiftType')?.value || 'general')">
              <div class="shift-preview__icon">{{ getTypeIcon(form.get('shiftType')?.value) }}</div>
              <div class="shift-preview__name">{{ form.get('name')?.value || 'Shift Name' }}</div>
            </div>
            <div class="shift-preview__body">
              <div class="preview-row">
                <span class="preview-label">🕐 Timing</span>
                <span class="preview-value">
                  {{ formatTime(form.get('startTime')?.value) || '--:--' }}
                  →
                  {{ formatTime(form.get('endTime')?.value) || '--:--' }}
                </span>
              </div>
              <div class="preview-row">
                <span class="preview-label">☕ Break</span>
                <span class="preview-value">{{ form.get('breakDurationMinutes')?.value || 0 }} min</span>
              </div>
              <div class="preview-row">
                <span class="preview-label">📅 Weekly Off</span>
                <span class="preview-value">{{ getSelectedDaysLabel() || 'None' }}</span>
              </div>
              <div class="preview-row">
                <span class="preview-label">⏱ Grace</span>
                <span class="preview-value">{{ form.get('graceTimeMinutes')?.value || 0 }} min</span>
              </div>
              <div class="preview-row">
                <span class="preview-label">⚡ Overtime</span>
                <span class="preview-value">{{ form.get('overtimeEnabled')?.value ? 'Enabled' : 'Disabled' }}</span>
              </div>
              <div class="preview-row">
                <span class="preview-label">✅ Status</span>
                <span class="status-pill" [class.status-pill--active]="form.get('isActive')?.value">
                  {{ form.get('isActive')?.value ? 'Active' : 'Inactive' }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; font-family: 'Inter', sans-serif; }
    .form-page { padding: 24px; max-width: 1200px; margin: 0 auto; }
    .back-header { margin-bottom: 20px; }
    .back-btn { background: none; border: none; color: #6366f1; font-size: 14px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 8px; transition: background .15s; }
    .back-btn:hover { background: #eef2ff; }

    .form-container { display: grid; grid-template-columns: 1fr 340px; gap: 24px; }
    @media (max-width: 900px) { .form-container { grid-template-columns: 1fr; } }

    .form-card { background: #fff; border-radius: 20px; box-shadow: 0 1px 4px rgba(0,0,0,.06), 0 0 0 1px rgba(0,0,0,.04); overflow: hidden; }
    .form-card__header { background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 28px; display: flex; align-items: center; gap: 16px; }
    .form-icon { font-size: 40px; width: 60px; height: 60px; background: rgba(255,255,255,.2); border-radius: 16px; display: flex; align-items: center; justify-content: center; }
    .form-title { font-size: 22px; font-weight: 700; color: #fff; margin: 0; }
    .form-subtitle { color: rgba(255,255,255,.8); margin: 4px 0 0; font-size: 14px; }

    .shift-form { padding: 28px; }
    .form-section { margin-bottom: 28px; padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; }
    .form-section:last-of-type { border-bottom: none; margin-bottom: 16px; }
    .section-title { font-size: 15px; font-weight: 600; color: #334155; margin: 0 0 16px; }

    .form-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; }
    .form-group { display: flex; flex-direction: column; gap: 6px; }
    .form-group--full { grid-column: 1 / -1; }
    .form-label { font-size: 13px; font-weight: 600; color: #475569; }
    .required { color: #ef4444; }
    .form-input { border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; font-size: 14px; outline: none; transition: border .2s; width: 100%; box-sizing: border-box; }
    .form-input:focus { border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99,102,241,.1); }
    .form-hint { font-size: 12px; color: #94a3b8; }
    .form-error { font-size: 12px; color: #ef4444; }

    /* Type selector */
    .type-selector { display: flex; gap: 8px; flex-wrap: wrap; }
    .type-option { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 12px; cursor: pointer; background: #fff; transition: all .2s; min-width: 70px; }
    .type-option--selected { border-color: #6366f1; background: #eef2ff; }
    .type-option__icon { font-size: 20px; }
    .type-option__label { font-size: 11px; font-weight: 600; color: #475569; }

    /* Day selector */
    .day-selector { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; }
    .day-btn { width: 44px; height: 44px; border-radius: 50%; border: 2px solid #e2e8f0; background: #fff; cursor: pointer; font-size: 12px; font-weight: 600; color: #64748b; transition: all .2s; }
    .day-btn--selected { border-color: #6366f1; background: #6366f1; color: #fff; }

    /* Toggle */
    .toggle-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
    .toggle { position: relative; display: inline-block; width: 48px; height: 26px; flex-shrink: 0; }
    .toggle input { opacity: 0; width: 0; height: 0; }
    .toggle__slider { position: absolute; cursor: pointer; inset: 0; background: #e2e8f0; border-radius: 26px; transition: .3s; }
    .toggle__slider::before { content: ''; position: absolute; width: 20px; height: 20px; left: 3px; bottom: 3px; background: #fff; border-radius: 50%; transition: .3s; box-shadow: 0 1px 3px rgba(0,0,0,.2); }
    .toggle input:checked + .toggle__slider { background: #6366f1; }
    .toggle input:checked + .toggle__slider::before { transform: translateX(22px); }

    /* Actions */
    .form-actions { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; }
    .btn { padding: 10px 22px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; border: none; display: inline-flex; align-items: center; gap: 8px; transition: all .2s; text-decoration: none; }
    .btn--primary { background: #6366f1; color: #fff; }
    .btn--primary:hover:not(:disabled) { background: #4f46e5; }
    .btn--primary:disabled { opacity: .6; cursor: not-allowed; }
    .btn--ghost { background: #f1f5f9; color: #475569; }
    .btn--ghost:hover { background: #e2e8f0; }

    /* Alerts */
    .alert { padding: 12px 16px; border-radius: 10px; margin-bottom: 16px; font-size: 14px; }
    .alert--error { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
    .alert--success { background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; }

    /* Spinner */
    .spinner-sm { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,.4); border-top-color: #fff; border-radius: 50%; animation: spin .7s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }

    /* Preview Card */
    .preview-card { position: sticky; top: 24px; }
    .preview-title { font-size: 16px; font-weight: 700; color: #1e293b; margin: 0 0 16px; }
    .shift-preview { background: #fff; border-radius: 20px; box-shadow: 0 1px 4px rgba(0,0,0,.06), 0 0 0 1px rgba(0,0,0,.04); overflow: hidden; }
    .shift-preview__header { padding: 24px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .shift-preview__header--general { background: linear-gradient(135deg, #3b82f6, #1d4ed8); }
    .shift-preview__header--morning { background: linear-gradient(135deg, #f59e0b, #d97706); }
    .shift-preview__header--evening { background: linear-gradient(135deg, #ec4899, #be185d); }
    .shift-preview__header--night { background: linear-gradient(135deg, #7c3aed, #4c1d95); }
    .shift-preview__header--custom { background: linear-gradient(135deg, #6366f1, #4f46e5); }
    .shift-preview__icon { font-size: 40px; }
    .shift-preview__name { font-size: 18px; font-weight: 700; color: #fff; text-align: center; }
    .shift-preview__body { padding: 20px; display: flex; flex-direction: column; gap: 12px; }
    .preview-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .preview-label { font-size: 13px; color: #64748b; }
    .preview-value { font-size: 14px; font-weight: 600; color: #334155; text-align: right; }
    .status-pill { padding: 3px 10px; border-radius: 20px; font-size: 12px; font-weight: 600; background: #fef2f2; color: #dc2626; }
    .status-pill--active { background: #dcfce7; color: #15803d; }
  `]
})
export class ShiftFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private shiftService = inject(ShiftService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  isEdit = false;
  shiftId: string | null = null;
  submitting = signal(false);
  error = signal<string | null>(null);
  success = signal<string | null>(null);

  weekDays = WEEK_DAYS;
  shiftTypes = [
    { value: 'general', label: 'General', icon: '🏢' },
    { value: 'morning', label: 'Morning', icon: '🌅' },
    { value: 'evening', label: 'Evening', icon: '🌆' },
    { value: 'night', label: 'Night', icon: '🌙' },
    { value: 'custom', label: 'Custom', icon: '⚙️' },
  ];

  form: FormGroup = this.fb.group({
    name: ['', [Validators.required]],
    shiftType: ['general', [Validators.required]],
    startTime: ['09:00', [Validators.required]],
    endTime: ['18:00', [Validators.required]],
    breakDurationMinutes: [60],
    graceTimeMinutes: [15],
    weeklyOff: [['sunday']],
    overtimeEnabled: [false],
    overtimeAfterMinutes: [0],
    isActive: [true],
  });

  ngOnInit() {
    this.shiftId = this.route.snapshot.paramMap.get('id');
    this.isEdit = !!this.shiftId;

    if (this.isEdit && this.shiftId) {
      this.shiftService.getShift(this.shiftId).subscribe({
        next: (res) => {
          const s = res.data.shift;
          this.form.patchValue({
            name: s.name,
            shiftType: s.shiftType,
            startTime: s.startTime?.substring(0, 5),
            endTime: s.endTime?.substring(0, 5),
            breakDurationMinutes: s.breakDurationMinutes,
            graceTimeMinutes: s.graceTimeMinutes,
            weeklyOff: s.weeklyOff || ['sunday'],
            overtimeEnabled: s.overtimeEnabled,
            overtimeAfterMinutes: s.overtimeAfterMinutes,
            isActive: s.isActive,
          });
        },
        error: () => this.error.set('Failed to load shift data')
      });
    }
  }

  isWeeklyOffSelected(day: WeekDay): boolean {
    return (this.form.get('weeklyOff')?.value || []).includes(day);
  }

  toggleWeeklyOff(day: WeekDay) {
    const current: WeekDay[] = this.form.get('weeklyOff')?.value || [];
    const updated = current.includes(day) ? current.filter(d => d !== day) : [...current, day];
    this.form.get('weeklyOff')?.setValue(updated);
  }

  getSelectedDaysLabel(): string {
    const selected: WeekDay[] = this.form.get('weeklyOff')?.value || [];
    if (!selected.length) return 'None';
    return selected.map(d => d.charAt(0).toUpperCase() + d.slice(1, 3)).join(', ');
  }

  getTypeIcon(type: string): string {
    const map: Record<string, string> = {
      general: '🏢', morning: '🌅', evening: '🌆', night: '🌙', custom: '⚙️'
    };
    return map[type] || '⏰';
  }

  formatTime(time: string): string {
    if (!time) return '';
    const [h, m] = time.split(':');
    const hour = parseInt(h);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${hour12}:${m} ${ampm}`;
  }

  onSubmit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.submitting.set(true);
    this.error.set(null);
    this.success.set(null);

    const payload = this.form.value;

    const obs = this.isEdit && this.shiftId
      ? this.shiftService.updateShift(this.shiftId, payload)
      : this.shiftService.createShift(payload);

    obs.subscribe({
      next: () => {
        this.success.set(this.isEdit ? 'Shift updated successfully!' : 'Shift created successfully!');
        this.submitting.set(false);
        setTimeout(() => this.router.navigate(['/shifts']), 1200);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to save shift');
        this.submitting.set(false);
      }
    });
  }
}
