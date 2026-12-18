import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ShiftService } from '../../services/shift.service';
import { Shift } from '../../models/shift.models';
import { environment } from '../../../../../environments/environment';

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  departmentName?: string;
  branchId?: string;
}

@Component({
  selector: 'app-shift-assign',
  standalone: true,
  imports: [CommonModule, RouterModule, ReactiveFormsModule, FormsModule],
  template: `
    <div class="assign-page">
      <!-- Header -->
      <div class="back-header">
        <button class="back-btn" routerLink="/shifts">← Back to Shifts</button>
      </div>

      <div class="assign-layout">
        <!-- Left: Assignment Form -->
        <div class="assign-card">
          <div class="assign-card__header">
            <div class="header-icon">👤</div>
            <div>
              <h1 class="header-title">Assign Shift to Employee</h1>
              <p class="header-subtitle">Select employee(s) and a shift template to assign</p>
            </div>
          </div>

          <div class="assign-card__body">

            <!-- Shift Selector -->
            <div class="form-section">
              <h3 class="section-label">1️⃣ Select Shift Template</h3>
              <div class="shift-cards" *ngIf="shifts().length > 0; else loadingShifts">
                <div
                  *ngFor="let s of shifts()"
                  class="shift-option"
                  [class.shift-option--selected]="selectedShift()?.id === s.id"
                  (click)="selectShift(s)">
                  <div class="shift-option__icon shift-option__icon--{{ s.shiftType }}">{{ getIcon(s.shiftType) }}</div>
                  <div class="shift-option__info">
                    <div class="shift-option__name">{{ s.name }}</div>
                    <div class="shift-option__time">{{ formatTime(s.startTime) }} → {{ formatTime(s.endTime) }}</div>
                  </div>
                  <div class="shift-option__check" *ngIf="selectedShift()?.id === s.id">✓</div>
                </div>
              </div>
              <ng-template #loadingShifts>
                <div class="loading-placeholder">Loading shifts...</div>
              </ng-template>
            </div>

            <!-- Employee Selection Mode -->
            <div class="form-section" *ngIf="selectedShift()">
              <h3 class="section-label">2️⃣ Select Employee(s)</h3>

              <div class="mode-tabs">
                <button class="mode-tab" [class.mode-tab--active]="assignMode === 'single'" (click)="assignMode = 'single'">
                  Single Employee
                </button>
                <button class="mode-tab" [class.mode-tab--active]="assignMode === 'bulk'" (click)="assignMode = 'bulk'">
                  Bulk Assign
                </button>
              </div>

              <!-- Single Employee -->
              <div *ngIf="assignMode === 'single'">
                <div class="search-box">
                  <span>🔍</span>
                  <input type="text" placeholder="Search employee by name or code..." class="search-input"
                    [(ngModel)]="empSearch" (input)="filterEmployees()" [ngModelOptions]="{standalone: true}"/>
                </div>
                <div class="employee-list" *ngIf="filteredEmployees().length > 0">
                  <div *ngFor="let emp of filteredEmployees()"
                    class="employee-item"
                    [class.employee-item--selected]="selectedEmployee()?.id === emp.id"
                    (click)="selectEmployee(emp)">
                    <div class="emp-avatar">{{ emp.firstName.charAt(0) }}{{ emp.lastName.charAt(0) }}</div>
                    <div class="emp-info">
                      <div class="emp-name">{{ emp.firstName }} {{ emp.lastName }}</div>
                      <div class="emp-code">{{ emp.employeeCode }} · {{ emp.departmentName || 'N/A' }}</div>
                    </div>
                    <div class="emp-check" *ngIf="selectedEmployee()?.id === emp.id">✓</div>
                  </div>
                </div>
                <div class="empty-list" *ngIf="filteredEmployees().length === 0 && empSearch">No employees found</div>
              </div>

              <!-- Bulk -->
              <div *ngIf="assignMode === 'bulk'">
                <div class="bulk-info">
                  <span>📋</span>
                  Select employees below to bulk assign the <strong>{{ selectedShift()?.name }}</strong> shift
                </div>
                <div class="bulk-controls">
                  <button type="button" class="btn-link" (click)="selectAll()">Select All</button>
                  <span>·</span>
                  <button type="button" class="btn-link" (click)="clearAll()">Clear All</button>
                  <span>· {{ bulkSelected().length }} selected</span>
                </div>
                <div class="employee-list">
                  <div *ngFor="let emp of employees()"
                    class="employee-item"
                    [class.employee-item--selected]="isBulkSelected(emp.id)"
                    (click)="toggleBulkSelect(emp.id)">
                    <div class="emp-avatar">{{ emp.firstName.charAt(0) }}{{ emp.lastName.charAt(0) }}</div>
                    <div class="emp-info">
                      <div class="emp-name">{{ emp.firstName }} {{ emp.lastName }}</div>
                      <div class="emp-code">{{ emp.employeeCode }} · {{ emp.departmentName || 'N/A' }}</div>
                    </div>
                    <div class="emp-checkbox" [class.emp-checkbox--checked]="isBulkSelected(emp.id)">
                      {{ isBulkSelected(emp.id) ? '✓' : '' }}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Date Range -->
            <div class="form-section" *ngIf="selectedShift()">
              <h3 class="section-label">3️⃣ Effective Date Range</h3>
              <div class="date-row">
                <div class="date-group">
                  <label class="form-label">Effective From <span class="required">*</span></label>
                  <input type="date" class="form-input" [(ngModel)]="effectiveFrom" [ngModelOptions]="{standalone: true}" />
                </div>
                <div class="date-group">
                  <label class="form-label">Effective To <span class="optional">(optional)</span></label>
                  <input type="date" class="form-input" [(ngModel)]="effectiveTo" [ngModelOptions]="{standalone: true}" />
                </div>
              </div>
            </div>

            <!-- Error / Success -->
            <div class="alert alert--error" *ngIf="error()">{{ error() }}</div>
            <div class="alert alert--success" *ngIf="success()">{{ success() }}</div>

            <!-- Submit -->
            <div class="assign-actions" *ngIf="selectedShift()">
              <button class="btn btn--ghost" routerLink="/shifts">Cancel</button>
              <button class="btn btn--primary" (click)="onAssign()" [disabled]="!canSubmit() || submitting()">
                <span class="spinner-sm" *ngIf="submitting()"></span>
                {{ assignMode === 'bulk' ? 'Bulk Assign (' + bulkSelected().length + ')' : 'Assign Shift' }}
              </button>
            </div>

          </div>
        </div>

        <!-- Right: Summary -->
        <div class="summary-card" *ngIf="selectedShift()">
          <h3 class="summary-title">Assignment Summary</h3>

          <div class="summary-shift-card">
            <div class="summary-shift__header summary-shift__header--{{ selectedShift()?.shiftType }}">
              <div class="summary-shift__icon">{{ getIcon(selectedShift()!.shiftType) }}</div>
              <div class="summary-shift__name">{{ selectedShift()?.name }}</div>
            </div>
            <div class="summary-shift__body">
              <div class="summary-row"><span>⏰ Start</span><strong>{{ formatTime(selectedShift()!.startTime) }}</strong></div>
              <div class="summary-row"><span>🔚 End</span><strong>{{ formatTime(selectedShift()!.endTime) }}</strong></div>
              <div class="summary-row"><span>☕ Break</span><strong>{{ selectedShift()?.breakDurationMinutes }} min</strong></div>
              <div class="summary-row"><span>📅 Off Days</span><strong>{{ selectedShift()?.weeklyOff?.join(', ') | titlecase }}</strong></div>
            </div>
          </div>

          <!-- Selected Employee -->
          <div class="summary-emp" *ngIf="assignMode === 'single' && selectedEmployee()">
            <h4 class="summary-sub">Assigning To</h4>
            <div class="emp-chip">
              <div class="emp-avatar emp-avatar--lg">{{ selectedEmployee()!.firstName.charAt(0) }}{{ selectedEmployee()!.lastName.charAt(0) }}</div>
              <div>
                <div class="fw-600">{{ selectedEmployee()?.firstName }} {{ selectedEmployee()?.lastName }}</div>
                <div class="text-muted">{{ selectedEmployee()?.employeeCode }}</div>
              </div>
            </div>
          </div>

          <div class="summary-emp" *ngIf="assignMode === 'bulk' && bulkSelected().length > 0">
            <h4 class="summary-sub">{{ bulkSelected().length }} Employee(s) Selected</h4>
            <div class="emp-chip" *ngFor="let id of bulkSelected().slice(0, 5)">
              <div class="emp-avatar">{{ getEmpInitials(id) }}</div>
              <div class="fw-600">{{ getEmpName(id) }}</div>
            </div>
            <div class="text-muted text-sm" *ngIf="bulkSelected().length > 5">
              + {{ bulkSelected().length - 5 }} more employees
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; font-family: 'Inter', sans-serif; }
    .assign-page { padding: 24px; max-width: 1100px; margin: 0 auto; }
    .back-header { margin-bottom: 20px; }
    .back-btn { background: none; border: none; color: #6366f1; font-size: 14px; font-weight: 600; cursor: pointer; padding: 6px 12px; border-radius: 8px; }
    .back-btn:hover { background: #eef2ff; }

    .assign-layout { display: grid; grid-template-columns: 1fr 320px; gap: 24px; }
    @media (max-width: 900px) { .assign-layout { grid-template-columns: 1fr; } }

    .assign-card { background: #fff; border-radius: 20px; box-shadow: 0 1px 4px rgba(0,0,0,.06), 0 0 0 1px rgba(0,0,0,.04); overflow: hidden; }
    .assign-card__header { background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 24px; display: flex; align-items: center; gap: 16px; }
    .header-icon { font-size: 36px; background: rgba(255,255,255,.2); width: 56px; height: 56px; border-radius: 14px; display: flex; align-items: center; justify-content: center; }
    .header-title { font-size: 20px; font-weight: 700; color: #fff; margin: 0; }
    .header-subtitle { color: rgba(255,255,255,.8); font-size: 13px; margin: 4px 0 0; }
    .assign-card__body { padding: 24px; }

    .form-section { margin-bottom: 28px; padding-bottom: 28px; border-bottom: 1px solid #f1f5f9; }
    .form-section:last-child { border-bottom: none; }
    .section-label { font-size: 15px; font-weight: 600; color: #334155; margin: 0 0 14px; }

    /* Shift cards */
    .shift-cards { display: flex; flex-direction: column; gap: 8px; max-height: 280px; overflow-y: auto; }
    .shift-option { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border: 2px solid #e2e8f0; border-radius: 12px; cursor: pointer; transition: all .2s; }
    .shift-option--selected { border-color: #6366f1; background: #eef2ff; }
    .shift-option__icon { width: 40px; height: 40px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; }
    .shift-option__icon--general { background: #dbeafe; }
    .shift-option__icon--morning { background: #fef9c3; }
    .shift-option__icon--evening { background: #fce7f3; }
    .shift-option__icon--night { background: #ede9fe; }
    .shift-option__icon--custom { background: #f1f5f9; }
    .shift-option__name { font-size: 14px; font-weight: 600; color: #1e293b; }
    .shift-option__time { font-size: 12px; color: #64748b; }
    .shift-option__check { margin-left: auto; background: #6366f1; color: #fff; width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; }

    /* Mode tabs */
    .mode-tabs { display: flex; gap: 4px; background: #f1f5f9; padding: 4px; border-radius: 10px; width: fit-content; margin-bottom: 16px; }
    .mode-tab { padding: 7px 18px; border: none; background: transparent; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 500; color: #64748b; transition: all .2s; }
    .mode-tab--active { background: #fff; color: #6366f1; font-weight: 600; box-shadow: 0 1px 3px rgba(0,0,0,.1); }

    /* Search */
    .search-box { display: flex; align-items: center; gap: 8px; border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 9px 14px; margin-bottom: 12px; }
    .search-input { border: none; outline: none; flex: 1; font-size: 14px; }

    /* Employee list */
    .employee-list { max-height: 300px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
    .employee-item { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border: 1.5px solid #f1f5f9; border-radius: 10px; cursor: pointer; transition: all .15s; }
    .employee-item--selected { border-color: #6366f1; background: #eef2ff; }
    .employee-item:hover { border-color: #c7d2fe; }
    .emp-avatar { width: 36px; height: 36px; background: linear-gradient(135deg, #6366f1, #8b5cf6); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 13px; font-weight: 700; flex-shrink: 0; }
    .emp-avatar--lg { width: 44px; height: 44px; font-size: 16px; }
    .emp-name { font-size: 14px; font-weight: 600; color: #1e293b; }
    .emp-code { font-size: 12px; color: #64748b; }
    .emp-check { margin-left: auto; background: #6366f1; color: #fff; width: 22px; height: 22px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; }
    .emp-checkbox { width: 22px; height: 22px; border: 2px solid #e2e8f0; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 700; margin-left: auto; flex-shrink: 0; }
    .emp-checkbox--checked { background: #6366f1; border-color: #6366f1; color: #fff; }

    /* Bulk */
    .bulk-info { background: #eef2ff; border-radius: 10px; padding: 12px; font-size: 13px; color: #4338ca; margin-bottom: 10px; display: flex; gap: 6px; align-items: center; }
    .bulk-controls { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; font-size: 13px; color: #64748b; }
    .btn-link { background: none; border: none; color: #6366f1; cursor: pointer; font-size: 13px; font-weight: 600; padding: 0; }

    /* Date row */
    .date-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .date-group { display: flex; flex-direction: column; gap: 6px; }
    .form-label { font-size: 13px; font-weight: 600; color: #475569; }
    .required { color: #ef4444; }
    .optional { color: #94a3b8; font-weight: 400; }
    .form-input { border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; font-size: 14px; outline: none; transition: border .2s; width: 100%; box-sizing: border-box; }
    .form-input:focus { border-color: #6366f1; }

    /* Actions */
    .assign-actions { display: flex; justify-content: flex-end; gap: 10px; padding-top: 8px; }
    .btn { padding: 10px 22px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; border: none; display: inline-flex; align-items: center; gap: 8px; transition: all .2s; text-decoration: none; }
    .btn--primary { background: #6366f1; color: #fff; }
    .btn--primary:hover:not(:disabled) { background: #4f46e5; }
    .btn--primary:disabled { opacity: .6; cursor: not-allowed; }
    .btn--ghost { background: #f1f5f9; color: #475569; }

    /* Summary card */
    .summary-card { position: sticky; top: 24px; }
    .summary-title { font-size: 16px; font-weight: 700; color: #1e293b; margin: 0 0 16px; }
    .summary-shift-card { background: #fff; border-radius: 16px; box-shadow: 0 1px 4px rgba(0,0,0,.06), 0 0 0 1px rgba(0,0,0,.04); overflow: hidden; margin-bottom: 16px; }
    .summary-shift__header { padding: 20px; display: flex; flex-direction: column; align-items: center; gap: 6px; }
    .summary-shift__header--general { background: linear-gradient(135deg, #3b82f6, #1d4ed8); }
    .summary-shift__header--morning { background: linear-gradient(135deg, #f59e0b, #d97706); }
    .summary-shift__header--evening { background: linear-gradient(135deg, #ec4899, #be185d); }
    .summary-shift__header--night { background: linear-gradient(135deg, #7c3aed, #4c1d95); }
    .summary-shift__header--custom { background: linear-gradient(135deg, #6366f1, #4f46e5); }
    .summary-shift__icon { font-size: 32px; }
    .summary-shift__name { font-size: 16px; font-weight: 700; color: #fff; }
    .summary-shift__body { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
    .summary-row { display: flex; justify-content: space-between; font-size: 13px; color: #475569; }

    .summary-emp { background: #fff; border-radius: 16px; box-shadow: 0 1px 4px rgba(0,0,0,.06), 0 0 0 1px rgba(0,0,0,.04); padding: 16px; }
    .summary-sub { font-size: 13px; font-weight: 600; color: #475569; margin: 0 0 10px; }
    .emp-chip { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }

    /* Alert */
    .alert { padding: 12px 16px; border-radius: 10px; margin-bottom: 16px; font-size: 14px; }
    .alert--error { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
    .alert--success { background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; }

    /* Spinner */
    .spinner-sm { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,.4); border-top-color: #fff; border-radius: 50%; animation: spin .7s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }

    /* Loading / Empty */
    .loading-placeholder { color: #94a3b8; font-size: 14px; padding: 16px; }
    .empty-list { color: #94a3b8; font-size: 14px; padding: 12px; text-align: center; }

    .fw-600 { font-weight: 600; }
    .text-muted { color: #94a3b8; }
    .text-sm { font-size: 12px; }
  `]
})
export class ShiftAssignComponent implements OnInit {
  private shiftService = inject(ShiftService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  shifts = signal<Shift[]>([]);
  employees = signal<Employee[]>([]);
  filteredEmployees = signal<Employee[]>([]);
  selectedShift = signal<Shift | null>(null);
  selectedEmployee = signal<Employee | null>(null);
  bulkSelected = signal<string[]>([]);
  submitting = signal(false);
  error = signal<string | null>(null);
  success = signal<string | null>(null);

  assignMode: 'single' | 'bulk' = 'single';
  empSearch = '';
  effectiveFrom = new Date().toISOString().split('T')[0];
  effectiveTo = '';

  ngOnInit() {
    this.loadShifts();
    this.loadEmployees();

    // Pre-select shift if passed via query param
    const shiftId = this.route.snapshot.queryParamMap.get('shiftId');
    if (shiftId) {
      this.shiftService.getShift(shiftId).subscribe({
        next: (res) => this.selectedShift.set(res.data.shift),
        error: () => {}
      });
    }
  }

  loadShifts() {
    this.shiftService.getAllShifts({ isActive: true, limit: 100 }).subscribe({
      next: (res) => this.shifts.set(res.data.shifts),
      error: () => {}
    });
  }

  loadEmployees() {
    this.http.get<any>(`${environment.apiBaseUrl}/employees?limit=200&status=active`).subscribe({
      next: (data) => {
        const emps = (data.data?.employees || []).map((e: any) => ({
          id: e.id,
          firstName: e.firstName || e.first_name,
          lastName: e.lastName || e.last_name,
          employeeCode: e.employeeCode || e.employee_code,
          departmentName: e.departmentName || e.department_name,
          branchId: e.branchId || e.branch_id,
        }));
        this.employees.set(emps);
        this.filteredEmployees.set(emps);
      },
      error: () => {}
    });
  }

  selectShift(shift: Shift) { this.selectedShift.set(shift); }
  selectEmployee(emp: Employee) { this.selectedEmployee.set(emp); }

  filterEmployees() {
    const q = this.empSearch.toLowerCase();
    this.filteredEmployees.set(
      this.employees().filter(e =>
        `${e.firstName} ${e.lastName} ${e.employeeCode}`.toLowerCase().includes(q)
      )
    );
  }

  isBulkSelected(id: string) { return this.bulkSelected().includes(id); }
  toggleBulkSelect(id: string) {
    const cur = this.bulkSelected();
    this.bulkSelected.set(cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
  }
  selectAll() { this.bulkSelected.set(this.employees().map(e => e.id)); }
  clearAll() { this.bulkSelected.set([]); }

  canSubmit(): boolean {
    if (!this.selectedShift() || !this.effectiveFrom) return false;
    if (this.assignMode === 'single') return !!this.selectedEmployee();
    return this.bulkSelected().length > 0;
  }

  onAssign() {
    if (!this.canSubmit()) return;
    this.submitting.set(true);
    this.error.set(null);

    const shiftId = this.selectedShift()!.id;
    const effectiveFrom = this.effectiveFrom;
    const effectiveTo = this.effectiveTo || null;

    const obs = this.assignMode === 'bulk'
      ? this.shiftService.bulkAssignShift({ employeeIds: this.bulkSelected(), shiftId, effectiveFrom, effectiveTo })
      : this.shiftService.assignShift({ employeeId: this.selectedEmployee()!.id, shiftId, effectiveFrom, effectiveTo });

    obs.subscribe({
      next: () => {
        this.success.set('Shift assigned successfully!');
        this.submitting.set(false);
        setTimeout(() => this.router.navigate(['/shifts']), 1200);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Failed to assign shift');
        this.submitting.set(false);
      }
    });
  }

  getIcon(type: string): string {
    const map: Record<string, string> = { general: '🏢', morning: '🌅', evening: '🌆', night: '🌙', custom: '⚙️' };
    return map[type] || '⏰';
  }

  formatTime(time: string): string {
    if (!time) return '';
    const [h, m] = time.split(':');
    const hour = parseInt(h);
    return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
  }

  getEmpName(id: string): string {
    const emp = this.employees().find(e => e.id === id);
    return emp ? `${emp.firstName} ${emp.lastName}` : id;
  }

  getEmpInitials(id: string): string {
    const emp = this.employees().find(e => e.id === id);
    return emp ? `${emp.firstName.charAt(0)}${emp.lastName.charAt(0)}` : '?';
  }
}
