import { Component, Input, Output, EventEmitter, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';

@Component({
  selector: 'app-monthly-attendance-report-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, MatSnackBarModule],
  template: `
    <div class="mr-backdrop" (click)="close.emit()">
      <div class="mr-modal" (click)="$event.stopPropagation()">
        <!-- Header -->
        <div class="mr-head">
          <div>
            <h2>Monthly Attendance &amp; Route-Hours Report</h2>
            <small>
              {{ report()?.monthLabel || month }} •
              {{ scope() === 'SINGLE' && employeeName ? employeeName : 'All Assigned Employees' }}
              • Exact hours worked <b>inside</b> assigned tracking route
            </small>
          </div>
          <button type="button" class="mr-close" (click)="close.emit()"><mat-icon>close</mat-icon></button>
        </div>

        <!-- Controls -->
        <div class="mr-toolbar">
          <div class="mr-controls">
            <div class="mr-month-nav">
              <button type="button" class="mr-nav-btn" (click)="shiftMonth(-1)" title="Previous Month">◀</button>
              <select class="mr-select" [(ngModel)]="selectedMonth" (ngModelChange)="onMonthYearChange()" aria-label="Select month">
                @for (m of months; track m.value) {
                  <option [value]="m.value">{{ m.label }}</option>
                }
              </select>
              <select class="mr-select" [(ngModel)]="selectedYear" (ngModelChange)="onMonthYearChange()" aria-label="Select year">
                @for (y of years; track y) {
                  <option [value]="y">{{ y }}</option>
                }
              </select>
              <button type="button" class="mr-nav-btn" (click)="shiftMonth(1)" title="Next Month">▶</button>
              <button type="button" class="mr-nav-btn mr-today-btn" (click)="goThisMonth()">This Month</button>
            </div>

            @if (initialEmployeeId) {
              <div class="mr-toggle">
                <button type="button" [class.active]="scope() === 'SINGLE'" (click)="setScope('SINGLE')">
                  {{ employeeName || 'This Employee' }}
                </button>
                <button type="button" [class.active]="scope() === 'ALL'" (click)="setScope('ALL')">
                  All My Employees
                </button>
              </div>
            }
          </div>

          <div class="mr-actions">
            <button type="button" class="mr-btn mr-btn-green" [disabled]="downloading() || !report()?.employees?.length" (click)="download('xlsx')">
              <mat-icon>table_view</mat-icon> Excel (.xlsx)
            </button>
            <button type="button" class="mr-btn mr-btn-blue" [disabled]="downloading() || !report()?.employees?.length" (click)="download('csv')">
              <mat-icon>download</mat-icon> CSV
            </button>
            <button type="button" class="mr-btn mr-btn-slate" [disabled]="!report()?.employees?.length" (click)="printReport()">
              <mat-icon>print</mat-icon> Print / PDF
            </button>
          </div>
        </div>

        <!-- KPI Strip -->
        @if (report(); as r) {
          <div class="mr-kpi-strip">
            <div class="mr-kpi">
              <span>Employees</span>
              <strong>{{ r.summary.totalEmployees }}</strong>
            </div>
            <div class="mr-kpi kpi-blue">
              <span>Total Assigned Hours</span>
              <strong>{{ r.summary.totalAssignedFormatted }}</strong>
              <small>{{ r.summary.totalAssignedHours }} hrs</small>
            </div>
            <div class="mr-kpi kpi-green">
              <span>Inside Tracking Route</span>
              <strong>{{ r.summary.totalInsideRouteFormatted }}</strong>
              <small>{{ r.summary.totalInsideRouteHours }} hrs</small>
            </div>
            <div class="mr-kpi kpi-red">
              <span>Outside Route</span>
              <strong>{{ r.summary.totalOutsideRouteFormatted }}</strong>
              <small>{{ r.summary.totalOutsideRouteHours }} hrs</small>
            </div>
          </div>
        }

        <!-- Matrix Table -->
        <div class="mr-body">
          @if (loading()) {
            <div class="mr-empty">Loading monthly attendance &amp; GPS route hours...</div>
          } @else if (report(); as r) {
            @if (r.employees.length === 0) {
              <div class="mr-empty">No employees found for this month.</div>
            } @else {
              <div class="mr-table-wrap">
                <table class="mr-table">
                  <thead>
                    <tr>
                      <th class="col-sticky-name">Employee Name</th>
                      @for (dh of r.dayHeaders; track dh.date) {
                        <th class="col-day" [class.col-weekend]="dh.weekday === 0">{{ dh.day }}</th>
                      }
                      <th class="col-sum">P</th>
                      <th class="col-sum col-assigned">Assigned Hrs</th>
                      <th class="col-sum col-inside">Inside Route Hrs</th>
                      <th class="col-sum col-outside">Outside Hrs</th>
                      <th class="col-sum">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (emp of r.employees; track emp.employee_id) {
                      <tr>
                        <td class="col-sticky-name">
                          <div class="emp-n">{{ emp.employee_name }}</div>
                          <div class="emp-c">{{ emp.employee_code }} • Sup: {{ emp.supervisor_name }}</div>
                          @if (emp.joined_date) {
                            <div class="emp-j">Joined: {{ emp.joined_date }}</div>
                          }
                        </td>
                        @for (d of emp.days; track d.date) {
                          <td class="col-day"
                              [title]="dayTooltip(emp.employee_name, d)"
                              [class.st-p]="d.code === 'P'"
                              [class.st-hd]="d.code === 'HD'"
                              [class.st-l]="d.code === 'L'"
                              [class.st-a]="d.code === 'A'"
                              [class.st-wo]="d.code === 'WO'"
                              [class.st-nj]="d.code === '—'">
                            <div class="cell-code">{{ d.code }}</div>
                            @if (d.inside_hours > 0) {
                              <div class="cell-hrs">{{ d.inside_hours.toFixed(1) }}h</div>
                            }
                          </td>
                        }
                        <td class="col-sum"><b>{{ emp.present_days }}</b></td>
                        <td class="col-sum col-assigned">
                          <b>{{ emp.assigned_hours_formatted }}</b>
                          <div class="sum-sub">{{ emp.assigned_hours_total }}h</div>
                        </td>
                        <td class="col-sum col-inside">
                          <b>{{ emp.inside_route_hours_formatted }}</b>
                          <div class="sum-sub">{{ emp.inside_route_hours_total }}h</div>
                        </td>
                        <td class="col-sum col-outside">
                          <b>{{ emp.outside_route_hours_formatted }}</b>
                          <div class="sum-sub">{{ emp.outside_route_hours_total }}h</div>
                        </td>
                        <td class="col-sum">
                          <span class="pct-pill"
                                [class.good]="emp.compliance_pct >= 75"
                                [class.warn]="emp.compliance_pct >= 40 && emp.compliance_pct < 75"
                                [class.low]="emp.compliance_pct < 40">
                            {{ emp.compliance_pct }}%
                          </span>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="mr-legend">
                <span><i class="lg lg-p"></i> <b>P</b> Present</span>
                <span><i class="lg lg-hd"></i> <b>HD</b> Half Day</span>
                <span><i class="lg lg-l"></i> <b>L</b> Leave</span>
                <span><i class="lg lg-a"></i> <b>A</b> Absent</span>
                <span><i class="lg lg-wo"></i> <b>WO</b> Weekly Off</span>
                <span><i class="lg lg-nj"></i> <b>—</b> Not Joined / Future</span>
                <span style="margin-left:auto;color:#64748b;">Hover any date cell for exact Check-In, Check-Out &amp; route hours</span>
              </div>
            }
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    .mr-backdrop {
      position: fixed; inset: 0; background: rgba(15, 23, 42, 0.72);
      z-index: 12000; display: flex; align-items: center; justify-content: center; padding: 14px;
    }
    .mr-modal {
      background: #fff; width: 100%; max-width: 1400px; max-height: 92vh;
      border-radius: 16px; display: flex; flex-direction: column; overflow: hidden;
      box-shadow: 0 25px 60px rgba(15, 23, 42, 0.45);
    }
    .mr-head {
      background: #0f172a; color: #fff; padding: 14px 20px;
      display: flex; justify-content: space-between; align-items: center; gap: 12px;
    }
    .mr-head h2 { margin: 0; font-size: 1.08rem; font-weight: 800; }
    .mr-head small { color: #cbd5e1; font-size: 0.78rem; }
    .mr-close {
      border: none; background: rgba(255,255,255,0.16); color: #fff;
      width: 34px; height: 34px; border-radius: 50%; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
    }
    .mr-toolbar {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap;
      gap: 10px; padding: 12px 18px; background: #f8fafc; border-bottom: 1px solid #e2e8f0;
    }
    .mr-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
    .mr-month-nav { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .mr-select {
      border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px 10px; font-size: 0.84rem;
      background: #fff; color: #0f172a; font-weight: 700; cursor: pointer;
    }
    .mr-nav-btn {
      border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px;
      padding: 6px 10px; font-size: 0.8rem; font-weight: 800; cursor: pointer;
    }
    .mr-nav-btn:hover { background: #e2e8f0; }
    .mr-today-btn { background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; }
    .emp-j { font-size: 0.65rem; color: #0f766e; font-weight: 700; margin-top: 1px; }
    .st-nj { background: #f8fafc; color: #94a3b8; }
    .lg-nj { background: #f8fafc; border: 1px solid #cbd5e1; }
    .mr-field { display: flex; align-items: center; gap: 7px; font-size: 0.82rem; font-weight: 700; color: #334155; }
    .mr-field input {
      border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px 10px; font-size: 0.84rem;
      background: #fff; color: #0f172a; font-weight: 600;
    }
    .mr-toggle { display: inline-flex; border: 1px solid #cbd5e1; border-radius: 9px; overflow: hidden; }
    .mr-toggle button {
      border: none; background: #fff; color: #334155; padding: 6px 12px;
      font-size: 0.78rem; font-weight: 700; cursor: pointer;
    }
    .mr-toggle button.active { background: #0f172a; color: #fff; }
    .mr-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .mr-btn {
      border: none; border-radius: 8px; padding: 7px 12px; font-size: 0.8rem; font-weight: 700;
      display: inline-flex; align-items: center; gap: 5px; cursor: pointer; color: #fff;
    }
    .mr-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .mr-btn mat-icon { font-size: 16px; width: 16px; height: 16px; }
    .mr-btn-green { background: #15803d; }
    .mr-btn-blue { background: #2563eb; }
    .mr-btn-slate { background: #475569; }
    .mr-kpi-strip {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 10px; padding: 12px 18px; background: #fff; border-bottom: 1px solid #e2e8f0;
    }
    .mr-kpi {
      border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 12px; background: #f8fafc;
      display: flex; flex-direction: column; gap: 2px;
    }
    .mr-kpi span { font-size: 0.72rem; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .mr-kpi strong { font-size: 1.08rem; font-weight: 800; color: #0f172a; }
    .mr-kpi small { font-size: 0.71rem; color: #64748b; font-weight: 600; }
    .mr-kpi.kpi-blue { background: #eff6ff; border-color: #bfdbfe; }
    .mr-kpi.kpi-blue strong { color: #1d4ed8; }
    .mr-kpi.kpi-green { background: #f0fdf4; border-color: #bbf7d0; }
    .mr-kpi.kpi-green strong { color: #15803d; }
    .mr-kpi.kpi-red { background: #fef2f2; border-color: #fecaca; }
    .mr-kpi.kpi-red strong { color: #b91c1c; }
    .mr-body { flex: 1; overflow: auto; padding: 14px 18px; }
    .mr-empty { padding: 40px; text-align: center; color: #64748b; font-weight: 600; }
    .mr-table-wrap { overflow-x: auto; border: 1px solid #cbd5e1; border-radius: 10px; }
    .mr-table { border-collapse: separate; border-spacing: 0; width: 100%; font-size: 0.76rem; }
    .mr-table th, .mr-table td {
      border-right: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0;
      padding: 6px 5px; text-align: center; white-space: nowrap;
    }
    .mr-table thead th {
      position: sticky; top: 0; background: #1e293b; color: #f8fafc;
      font-weight: 800; font-size: 0.73rem; z-index: 2; padding: 8px 6px;
    }
    .col-sticky-name {
      position: sticky; left: 0; background: #fff; text-align: left !important;
      min-width: 195px; max-width: 230px; z-index: 1; padding: 7px 10px !important;
      box-shadow: 2px 0 6px rgba(15, 23, 42, 0.06);
    }
    .mr-table thead th.col-sticky-name { z-index: 3; background: #0f172a; }
    .emp-n { font-weight: 800; color: #0f172a; font-size: 0.8rem; }
    .emp-c { font-size: 0.68rem; color: #64748b; margin-top: 1px; }
    .col-day { min-width: 40px; }
    .col-weekend { background: #334155 !important; }
    .cell-code { font-weight: 800; font-size: 0.72rem; }
    .cell-hrs { font-size: 0.64rem; color: #0f172a; font-weight: 600; margin-top: 1px; }
    .st-p { background: #dcfce7; color: #166534; }
    .st-hd { background: #fef3c7; color: #92400e; }
    .st-l { background: #e0e7ff; color: #3730a3; }
    .st-a { background: #fee2e2; color: #991b1b; }
    .st-wo { background: #f1f5f9; color: #64748b; }
    .col-sum { min-width: 68px; background: #f8fafc; }
    .col-assigned { background: #eff6ff !important; color: #1e40af; }
    .mr-table thead th.col-assigned { background: #1d4ed8 !important; color: #fff; }
    .col-inside { background: #f0fdf4 !important; color: #166534; }
    .mr-table thead th.col-inside { background: #15803d !important; color: #fff; }
    .col-outside { background: #fef2f2 !important; color: #991b1b; }
    .mr-table thead th.col-outside { background: #b91c1c !important; color: #fff; }
    .sum-sub { font-size: 0.66rem; color: #64748b; font-weight: 600; }
    .pct-pill {
      display: inline-block; padding: 2px 7px; border-radius: 999px; font-weight: 800; font-size: 0.71rem;
    }
    .pct-pill.good { background: #dcfce7; color: #15803d; }
    .pct-pill.warn { background: #fef3c7; color: #b45309; }
    .pct-pill.low { background: #fee2e2; color: #b91c1c; }
    .mr-legend {
      display: flex; align-items: center; flex-wrap: wrap; gap: 14px;
      margin-top: 10px; font-size: 0.74rem; color: #334155;
    }
    .lg { display: inline-block; width: 11px; height: 11px; border-radius: 3px; vertical-align: middle; margin-right: 3px; }
    .lg-p { background: #dcfce7; border: 1px solid #86efac; }
    .lg-hd { background: #fef3c7; border: 1px solid #fcd34d; }
    .lg-l { background: #e0e7ff; border: 1px solid #a5b4fc; }
    .lg-a { background: #fee2e2; border: 1px solid #fca5a5; }
    .lg-wo { background: #f1f5f9; border: 1px solid #cbd5e1; }
    @media print {
      .mr-backdrop { position: static; background: #fff; padding: 0; }
      .mr-toolbar, .mr-close { display: none !important; }
      .mr-modal { max-height: none; box-shadow: none; }
      .mr-body { overflow: visible; }
    }
  `]
})
export class MonthlyAttendanceReportModalComponent implements OnInit {
  @Input() initialEmployeeId: string | null = null;
  @Input() employeeName: string | null = null;
  @Output() close = new EventEmitter<void>();

  private tracking = inject(WorkAreaTrackingService);
  private snack = inject(MatSnackBar);

  months = [
    { value: '01', label: 'January' }, { value: '02', label: 'February' }, { value: '03', label: 'March' },
    { value: '04', label: 'April' }, { value: '05', label: 'May' }, { value: '06', label: 'June' },
    { value: '07', label: 'July' }, { value: '08', label: 'August' }, { value: '09', label: 'September' },
    { value: '10', label: 'October' }, { value: '11', label: 'November' }, { value: '12', label: 'December' }
  ];
  years = [2024, 2025, 2026, 2027, 2028];
  month = this.currentIstMonth();
  selectedYear = Number(this.month.slice(0, 4));
  selectedMonth = this.month.slice(5, 7);
  scope = signal<'SINGLE' | 'ALL'>('ALL');
  loading = signal(false);
  downloading = signal(false);
  report = signal<any>(null);

  onMonthYearChange(): void {
    this.month = `${this.selectedYear}-${this.selectedMonth}`;
    this.load();
  }

  shiftMonth(delta: number): void {
    let m = Number(this.selectedMonth) + delta;
    let y = Number(this.selectedYear);
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    if (!this.years.includes(y)) this.years.push(y);
    this.years.sort((a, b) => a - b);
    this.selectedYear = y;
    this.selectedMonth = String(m).padStart(2, '0');
    this.onMonthYearChange();
  }

  goThisMonth(): void {
    const cur = this.currentIstMonth();
    this.selectedYear = Number(cur.slice(0, 4));
    this.selectedMonth = cur.slice(5, 7);
    this.onMonthYearChange();
  }

  ngOnInit(): void {
    this.scope.set(this.initialEmployeeId ? 'SINGLE' : 'ALL');
    this.load();
  }

  private currentIstMonth(): string {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      if (y && m) return `${y}-${m}`;
    } catch {}
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  setScope(next: 'SINGLE' | 'ALL'): void {
    this.scope.set(next);
    this.load();
  }

  load(): void {
    if (!this.month) return;
    this.loading.set(true);
    const empId = this.scope() === 'SINGLE' ? this.initialEmployeeId : null;
    this.tracking.getMonthlyAttendanceReport(this.month, empId).subscribe({
      next: (r) => {
        this.loading.set(false);
        this.report.set(r?.data || null);
      },
      error: (e) => {
        this.loading.set(false);
        this.snack.open(e?.error?.message || 'Failed to load monthly attendance report.', 'OK', { duration: 3500 });
      }
    });
  }

  download(format: 'xlsx' | 'csv'): void {
    if (this.downloading()) return;
    this.downloading.set(true);
    const empId = this.scope() === 'SINGLE' ? this.initialEmployeeId : null;
    this.tracking.downloadMonthlyAttendanceReport(this.month, format, empId).subscribe({
      next: (blob) => {
        this.downloading.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `attendance-route-hours-${this.month}${empId ? '-employee' : ''}.${format}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
      error: () => {
        this.downloading.set(false);
        this.snack.open('Failed to download report.', 'OK', { duration: 3000 });
      }
    });
  }

  printReport(): void {
    window.print();
  }

  dayTooltip(empName: string, d: any): string {
    if (d.before_join) {
      return `${empName} • ${d.date}\nEmployee had not joined yet (Not counted as Absent or Assigned Hours).`;
    }
    return `${empName} • ${d.date}\nStatus: ${d.code}${d.check_in ? ` | In: ${d.check_in}` : ''}${d.check_out ? ` | Out: ${d.check_out}` : ''}\nAssigned: ${d.assigned_hours}h | Inside Route: ${d.inside_hours}h | Outside: ${d.outside_hours}h`;
  }
}
