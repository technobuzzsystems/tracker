import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';

@Component({
  selector: 'app-tracker-accounts-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, DatePipe, MatIconModule, MatSnackBarModule],
  template: `
    <div class="ta-page">
      <div class="ta-head" style="align-items:center;justify-content:space-between;">
        <div style="flex:1;min-width:240px;">
          <h1>Field Logins, Punch In/Out &amp; Access Control</h1>
          <p>Admin controls all employee logins, approvals, and access rights from one place</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;flex-shrink:0;">
          <a routerLink="/tracker/operations" [queryParams]="{ tab: 'staff' }" style="background:#059669;color:#fff;padding:8px 14px;border-radius:10px;font-weight:700;font-size:0.83rem;text-decoration:none;display:inline-flex;align-items:center;gap:5px;white-space:nowrap;">
            <mat-icon style="font-size:18px;width:18px;height:18px;">person_add</mat-icon> Add Employee / Staff
          </a>
          <button type="button" class="btn-ref" (click)="refreshAll()">
            <mat-icon>refresh</mat-icon> Refresh
          </button>
        </div>
      </div>

      <!-- Clean 3-Tab Switcher -->
      <div class="tab-bar">
        <button type="button" class="tab-btn" [class.active]="activeTab() === 'field'" (click)="activeTab.set('field')">
          <mat-icon>badge</mat-icon>
          <span>Employee Field Logins &amp; In/Out ({{ fieldEmployees().length }})</span>
        </button>
        <button type="button" class="tab-btn" [class.active]="activeTab() === 'grants'" (click)="activeTab.set('grants')">
          <mat-icon>admin_panel_settings</mat-icon>
          <span>Grant Admin Tracking Access ({{ grantedCount() }} Active)</span>
        </button>
        <button type="button" class="tab-btn" [class.active]="activeTab() === 'subadmins'" (click)="activeTab.set('subadmins')">
          <mat-icon>manage_accounts</mat-icon>
          <span>Tracker Admin Sub-Logins ({{ accounts().length }})</span>
        </button>
      </div>

      <!-- ══════════════════════════════════════════════════════════════════ -->
      <!-- TAB 1: EMPLOYEE FIELD LOGINS + LIVE PUNCH IN / OUT STATUS          -->
      <!-- ══════════════════════════════════════════════════════════════════ -->
      @if (activeTab() === 'field') {
        <div class="summary-strip">
          <div class="s-pill s-in">🟢 Punched In: <b>{{ punchedInCount() }}</b></div>
          <div class="s-pill s-out">✅ Punched Out: <b>{{ punchedOutCount() }}</b></div>
          <div class="s-pill s-idle">⚪ Not In Yet: <b>{{ notInCount() }}</b></div>
          <div class="s-pill s-url">🔗 Employee Login URL: <code>/auth/field-login</code></div>
        </div>

        <div class="panel-card">
          <div class="panel-top">
            <h3>Employees — Set Field Tracking Username/Password &amp; View Today's In/Out</h3>
            <div class="flt-row">
              <input type="text" class="search-inp" [ngModel]="empSearch()" (ngModelChange)="empSearch.set($event)" placeholder="Search employee name / code..." />
              <select class="flt-sel" [ngModel]="punchFilter()" (ngModelChange)="punchFilter.set($event)">
                <option value="ALL">All Statuses</option>
                <option value="PUNCHED_IN">Punched In (Active)</option>
                <option value="PUNCHED_OUT">Punched Out</option>
                <option value="NOT_IN">Not Punched In</option>
              </select>
            </div>
          </div>

          <div class="table-wrap">
            <table class="ta-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Today's Punch In / Out</th>
                  <th>Live Tracking</th>
                  <th>Field Tracking Login</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (emp of filteredFieldEmployees(); track emp.employee_id) {
                  <tr>
                    <td>
                      <strong>{{ emp.employee_name }}</strong>
                      <small class="d-block text-muted">
                        {{ emp.employee_code }}
                        @if (emp.branch_name) { • {{ emp.branch_name }} }
                        • {{ emp.assigned_routes_count || 0 }} route(s)
                      </small>
                    </td>
                    <td>
                      @if (emp.punch_state === 'PUNCHED_IN') {
                        <span class="st-chip chip-in">🟢 IN: {{ emp.check_in }}</span>
                      } @else if (emp.punch_state === 'PUNCHED_OUT') {
                        <span class="st-chip chip-out">✅ IN {{ emp.check_in }} → OUT {{ emp.check_out }}</span>
                        <small class="d-block text-muted">{{ emp.work_hours || 0 }} hrs</small>
                      } @else {
                        <span class="st-chip chip-idle">⚪ Not Punched In</span>
                      }
                    </td>
                    <td>
                      @if (emp.live_tracking) {
                        <span class="st-chip" [class.chip-red]="emp.current_zone_status === 'outside'" [class.chip-in]="emp.current_zone_status !== 'outside'">
                          {{ emp.current_zone_status === 'outside' ? '🚨 OUTSIDE ROUTE' : '📍 TRACKING LIVE' }}
                        </span>
                      } @else {
                        <span class="text-muted small">Idle</span>
                      }
                    </td>
                    <td>
                      @if (emp.field_username) {
                        <div class="cred-pill" [class.cred-off]="!emp.cred_active">
                          <code>{{ emp.field_username }}</code>
                          <span class="mini-st">{{ emp.cred_active ? 'ACTIVE' : 'DISABLED' }}</span>
                        </div>
                      } @else {
                        <span class="not-set-txt">Not Set Yet</span>
                      }
                    </td>
                    <td>
                      <div class="act-row">
                        <button type="button" class="btn-sm btn-set-cred" (click)="openCredModal(emp)">
                          <mat-icon>vpn_key</mat-icon>
                          {{ emp.field_username ? 'Edit Login / Password' : 'Set Username & Password' }}
                        </button>
                        @if (emp.field_username) {
                          <button type="button" class="btn-sm" [class.btn-off]="emp.cred_active" [class.btn-on]="!emp.cred_active" (click)="toggleFieldCred(emp)">
                            {{ emp.cred_active ? 'Disable' : 'Enable' }}
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- ══════════════════════════════════════════════════════════════════ -->
      <!-- TAB 2: GRANT ADMIN TRACKING ACCESS (BRANCH / COMPANY ADMIN / EMP)  -->
      <!-- ══════════════════════════════════════════════════════════════════ -->
      @if (activeTab() === 'grants') {
        <div class="panel-card">
          <div class="panel-top">
            <div>
              <h3>Delegate Tracker Admin Access</h3>
              <p class="sub-txt">Select any <b>Company Admin</b>, <b>Branch Admin</b>, or <b>Employee</b> from your company to give them Tracker Admin Portal access (login at <code>/auth/tracker-login</code>)</p>
            </div>
            <div class="flt-row">
              <input type="text" class="search-inp" [ngModel]="candSearch()" (ngModelChange)="candSearch.set($event)" placeholder="Search name / email..." />
              <select class="flt-sel" [ngModel]="roleFilter()" (ngModelChange)="roleFilter.set($event)">
                <option value="ALL">All Roles</option>
                <option value="COMPANY_ADMIN">Company Admin</option>
                <option value="BRANCH_ADMIN">Branch Admin</option>
                <option value="EMPLOYEE">Employee</option>
              </select>
            </div>
          </div>

          <div class="table-wrap">
            <table class="ta-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Role</th>
                  <th>Tracking Scope Branch</th>
                  <th>Access Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                @for (c of filteredCandidates(); track c.user_id) {
                  <tr>
                    <td>
                      <strong>{{ c.full_name }}</strong>
                      <small class="d-block text-muted">
                        {{ c.email }}
                        @if (c.employee_code) { • {{ c.employee_code }} }
                      </small>
                    </td>
                    <td>
                      <span class="role-badge"
                        [class.rb-comp]="c.normalized_role === 'COMPANY_ADMIN'"
                        [class.rb-br]="c.normalized_role === 'BRANCH_ADMIN' || c.normalized_role === 'HR'">
                        {{ c.role_name }}
                      </span>
                    </td>
                    <td>
                      <select class="scope-sel" [(ngModel)]="candidateBranchScope[c.user_id]">
                        <option value="">All Branches of Company</option>
                        @for (b of branches(); track b.id) {
                          <option [value]="b.id">{{ b.branch_name }} Only</option>
                        }
                      </select>
                    </td>
                    <td>
                      @if (c.has_access) {
                        <span class="st-chip chip-in">✅ ACCESS GRANTED</span>
                        <small class="d-block text-muted">{{ c.scope_branch_name || 'All Branches' }}</small>
                      } @else {
                        <span class="st-chip chip-idle">No Tracker Access</span>
                      }
                    </td>
                    <td>
                      <div class="act-row">
                        <button type="button" class="btn-sm btn-grant" (click)="grantAccess(c)">
                          <mat-icon>{{ c.has_access ? 'sync' : 'verified_user' }}</mat-icon>
                          {{ c.has_access ? 'Update Scope' : 'Grant Access' }}
                        </button>
                        @if (c.has_access) {
                          <button type="button" class="btn-sm btn-off" (click)="revokeAccess(c)">
                            Revoke
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- ══════════════════════════════════════════════════════════════════ -->
      <!-- TAB 3: DEDICATED TRACKER ADMIN SUB-LOGINS                          -->
      <!-- ══════════════════════════════════════════════════════════════════ -->
      @if (activeTab() === 'subadmins') {
        <div class="ta-grid">
          <div class="panel-card">
            <h3>Create Tracker Admin Login</h3>
            <div class="fg">
              <label>First Name *</label>
              <input type="text" class="fc" [(ngModel)]="form.firstName" placeholder="e.g. Rahul" />
            </div>
            <div class="fg">
              <label>Last Name</label>
              <input type="text" class="fc" [(ngModel)]="form.lastName" placeholder="e.g. Kulkarni" />
            </div>
            <div class="fg">
              <label>Login Email *</label>
              <input type="email" class="fc" [(ngModel)]="form.email" placeholder="tracker2@company.com" />
            </div>
            <div class="fg">
              <label>Password (min 8 chars) *</label>
              <input type="text" class="fc" [(ngModel)]="form.password" placeholder="Tracker@2026" />
            </div>
            @if (branches().length > 0) {
              <div class="fg">
                <label>Branch Access Scope</label>
                <select class="fc" [(ngModel)]="form.branchId">
                  <option value="">All Branches of My Company</option>
                  @for (b of branches(); track b.id) {
                    <option [value]="b.id">{{ b.branch_name }} Only</option>
                  }
                </select>
              </div>
            }
            <button type="button" class="btn-pri" [disabled]="isSaving()" (click)="createAccount()">
              <mat-icon>person_add</mat-icon> {{ isSaving() ? 'Creating...' : 'Create Tracker Admin Login' }}
            </button>
          </div>

          <div class="panel-card">
            <h3>Active Tracker Admin Accounts ({{ accounts().length }})</h3>
            <div class="table-wrap">
              <table class="ta-table">
                <thead>
                  <tr>
                    <th>Name &amp; Email</th>
                    <th>Assigned Scope</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (acc of accounts(); track acc.id) {
                    <tr>
                      <td>
                        <strong>{{ acc.first_name }} {{ acc.last_name }}</strong>
                        <small class="d-block text-muted">{{ acc.email }}</small>
                      </td>
                      <td>
                        <span class="scope-pill">🏢 {{ acc.company_name || 'Assigned Company' }}</span>
                        <small class="d-block text-muted">{{ acc.branch_name ? ('Branch: ' + acc.branch_name) : 'All Branches' }}</small>
                      </td>
                      <td>
                        <span class="st-chip" [class.chip-in]="acc.is_active" [class.chip-red]="!acc.is_active">
                          {{ acc.is_active ? 'ACTIVE' : 'DISABLED' }}
                        </span>
                      </td>
                      <td>
                        <div class="act-row">
                          <button type="button" class="btn-sm" (click)="resetPwd(acc)">Reset Password</button>
                          <button type="button" class="btn-sm" [class.btn-off]="acc.is_active" [class.btn-on]="!acc.is_active" (click)="toggleStatus(acc)">
                            {{ acc.is_active ? 'Disable' : 'Enable' }}
                          </button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      }

      <!-- Set Employee Field Username & Password Modal -->
      @if (editingEmpCred()) {
        <div class="modal-bg" (click)="editingEmpCred.set(null)">
          <div class="modal-box" (click)="$event.stopPropagation()">
            <div class="modal-head">
              <h3><mat-icon>vpn_key</mat-icon> Set Field Tracking Login</h3>
              <button type="button" class="close-x" (click)="editingEmpCred.set(null)"><mat-icon>close</mat-icon></button>
            </div>
            <div class="modal-body">
              <div class="emp-banner">
                <strong>{{ editingEmpCred().employee_name }}</strong> ({{ editingEmpCred().employee_code }})
                <small class="d-block">Employee will sign in at <code>/auth/field-login</code> using these credentials.</small>
              </div>
              <div class="fg">
                <label>Field Tracking Username *</label>
                <input type="text" class="fc" [(ngModel)]="credForm.username" placeholder="e.g. emp001 or vaishnavi.track" />
              </div>
              <div class="fg">
                <label>Password {{ editingEmpCred().field_username ? '(Leave blank to keep existing)' : '(min 6 chars) *' }}</label>
                <input type="text" class="fc" [(ngModel)]="credForm.password" placeholder="e.g. Field@123" />
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn-cancel" (click)="editingEmpCred.set(null)">Cancel</button>
              <button type="button" class="btn-pri-sm" [disabled]="isSavingCred()" (click)="saveFieldCred()">
                <mat-icon>save</mat-icon> {{ isSavingCred() ? 'Saving...' : 'Save Credentials' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .ta-page { display: flex; flex-direction: column; gap: 16px; }
    .ta-head { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px 22px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
    .ta-head h1 { margin: 0; font-size: 1.25rem; font-weight: 800; color: #0f172a; }
    .ta-head p { margin: 3px 0 0; font-size: 0.82rem; color: #64748b; }
    .btn-ref { border: 1px solid #cbd5e1; background: #f8fafc; padding: 8px 13px; border-radius: 10px; font-weight: 600; font-size: 0.82rem; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

    .tab-bar { display: flex; gap: 8px; flex-wrap: wrap; }
    .tab-btn {
      border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 10px 16px; border-radius: 12px;
      font-weight: 700; font-size: 0.83rem; display: inline-flex; align-items: center; gap: 7px; cursor: pointer;
    }
    .tab-btn mat-icon { font-size: 18px; width: 18px; height: 18px; }
    .tab-btn.active { background: #0f172a; color: #fff; border-color: #0f172a; box-shadow: 0 4px 12px rgba(15,23,42,0.18); }

    .summary-strip { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .s-pill { background: #fff; border: 1px solid #e2e8f0; padding: 8px 14px; border-radius: 12px; font-size: 0.82rem; font-weight: 600; }
    .s-pill.s-in { border-color: #86efac; background: #f0fdf4; color: #166534; }
    .s-pill.s-out { border-color: #93c5fd; background: #eff6ff; color: #1e40af; }
    .s-pill.s-url { border-color: #c7d2fe; background: #eef2ff; color: #3730a3; }

    .panel-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; }
    .panel-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }
    .panel-card h3 { margin: 0; font-size: 1rem; font-weight: 800; color: #0f172a; }
    .sub-txt { margin: 3px 0 0; font-size: 0.8rem; color: #64748b; }
    .flt-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .search-inp, .flt-sel, .scope-sel { padding: 7px 11px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.8rem; background: #fff; }
    .search-inp { min-width: 210px; }

    .table-wrap { overflow-x: auto; }
    .ta-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; }
    .ta-table th { text-align: left; padding: 10px; background: #f8fafc; color: #475569; font-size: 0.72rem; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; }
    .ta-table td { padding: 10px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    .d-block { display: block; }
    .text-muted { color: #64748b; }
    .small { font-size: 0.76rem; }

    .st-chip { padding: 3px 9px; border-radius: 12px; font-size: 0.72rem; font-weight: 800; display: inline-block; }
    .chip-in { background: #dcfce7; color: #166534; }
    .chip-out { background: #dbeafe; color: #1e40af; }
    .chip-idle { background: #f1f5f9; color: #64748b; }
    .chip-red { background: #fee2e2; color: #b91c1c; }

    .cred-pill { display: inline-flex; align-items: center; gap: 6px; background: #eef2ff; border: 1px solid #c7d2fe; padding: 4px 9px; border-radius: 8px; }
    .cred-pill.cred-off { background: #fef2f2; border-color: #fecaca; }
    .cred-pill code { font-weight: 800; color: #1e293b; font-size: 0.8rem; }
    .mini-st { font-size: 0.65rem; font-weight: 800; color: #059669; }
    .cred-pill.cred-off .mini-st { color: #dc2626; }
    .not-set-txt { font-size: 0.78rem; color: #94a3b8; font-style: italic; }

    .role-badge { background: #f1f5f9; color: #334155; padding: 3px 9px; border-radius: 8px; font-size: 0.72rem; font-weight: 800; }
    .role-badge.rb-comp { background: #fef3c7; color: #92400e; }
    .role-badge.rb-br { background: #e0e7ff; color: #3730a3; }

    .act-row { display: flex; gap: 6px; flex-wrap: wrap; }
    .btn-sm { border: 1px solid #cbd5e1; background: #fff; padding: 6px 10px; border-radius: 8px; font-size: 0.75rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; }
    .btn-sm mat-icon { font-size: 15px; width: 15px; height: 15px; }
    .btn-set-cred { border-color: #2563eb; background: #eff6ff; color: #1d4ed8; }
    .btn-grant { border: none; background: #059669; color: #fff; }
    .btn-off { color: #dc2626; border-color: #fecaca; background: #fef2f2; }
    .btn-on { color: #15803d; border-color: #bbf7d0; background: #f0fdf4; }

    .ta-grid { display: grid; grid-template-columns: 380px 1fr; gap: 18px; align-items: start; }
    .fg { display: flex; flex-direction: column; gap: 5px; margin-bottom: 11px; }
    .fg label { font-size: 0.78rem; font-weight: 700; color: #334155; }
    .fc { width: 100%; box-sizing: border-box; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 9px; font-size: 0.84rem; background: #fff; }
    .btn-pri { width: 100%; border: none; background: #059669; color: #fff; padding: 11px; border-radius: 10px; font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
    .scope-pill { display: inline-block; background: #eef2ff; color: #3730a3; border: 1px solid #c7d2fe; padding: 2px 8px; border-radius: 8px; font-size: 0.73rem; font-weight: 700; }

    .modal-bg { position: fixed; inset: 0; background: rgba(15,23,42,0.7); z-index: 9000; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .modal-box { background: #fff; width: 100%; max-width: 440px; border-radius: 16px; overflow: hidden; box-shadow: 0 24px 60px rgba(15,23,42,0.35); }
    .modal-head { padding: 14px 18px; background: #eff6ff; border-bottom: 1px solid #bfdbfe; display: flex; justify-content: space-between; align-items: center; }
    .modal-head h3 { margin: 0; font-size: 1rem; font-weight: 800; color: #1e3a8a; display: flex; align-items: center; gap: 6px; }
    .close-x { border: none; background: #dbeafe; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .modal-body { padding: 16px 18px; }
    .emp-banner { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 14px; font-size: 0.85rem; }
    .modal-foot { padding: 12px 18px; background: #f8fafc; border-top: 1px solid #e2e8f0; display: flex; justify-content: flex-end; gap: 8px; }
    .btn-cancel { border: 1px solid #cbd5e1; background: #fff; padding: 8px 14px; border-radius: 9px; font-weight: 600; cursor: pointer; }
    .btn-pri-sm { border: none; background: #2563eb; color: #fff; padding: 8px 16px; border-radius: 9px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }

    @media (max-width: 960px) { .ta-grid { grid-template-columns: 1fr; } }
  `]
})
export class TrackerAccountsPageComponent implements OnInit {
  private trackingService = inject(WorkAreaTrackingService);
  private snackBar = inject(MatSnackBar);

  activeTab = signal<'field' | 'grants' | 'subadmins'>('field');

  // Tab 1: Employee Field Logins + Punch In/Out
  fieldEmployees = signal<any[]>([]);
  empSearch = signal('');
  punchFilter = signal('ALL');
  editingEmpCred = signal<any>(null);
  isSavingCred = signal(false);
  credForm = { username: '', password: '' };

  // Tab 2: Delegated Tracker Admin Access
  candidates = signal<any[]>([]);
  candSearch = signal('');
  roleFilter = signal('ALL');
  candidateBranchScope: Record<string, string> = {};

  // Tab 3: Standalone Tracker Admin Sub-Logins
  accounts = signal<any[]>([]);
  branches = signal<any[]>([]);
  isSaving = signal(false);
  form = { firstName: '', lastName: '', email: '', password: '', branchId: '' };

  punchedInCount = computed(() => this.fieldEmployees().filter((e) => e.punch_state === 'PUNCHED_IN').length);
  punchedOutCount = computed(() => this.fieldEmployees().filter((e) => e.punch_state === 'PUNCHED_OUT').length);
  notInCount = computed(() => this.fieldEmployees().filter((e) => e.punch_state === 'NOT_IN').length);
  grantedCount = computed(() => this.candidates().filter((c) => c.has_access).length);

  filteredFieldEmployees = computed(() => {
    const q = this.empSearch().trim().toLowerCase();
    const pf = this.punchFilter();
    return this.fieldEmployees().filter((e) => {
      if (pf !== 'ALL' && e.punch_state !== pf) return false;
      if (q && !`${e.employee_name} ${e.employee_code} ${e.field_username || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  filteredCandidates = computed(() => {
    const q = this.candSearch().trim().toLowerCase();
    const rf = this.roleFilter();
    return this.candidates().filter((c) => {
      if (rf === 'COMPANY_ADMIN' && c.normalized_role !== 'COMPANY_ADMIN') return false;
      if (rf === 'BRANCH_ADMIN' && c.normalized_role !== 'BRANCH_ADMIN' && c.normalized_role !== 'HR') return false;
      if (rf === 'EMPLOYEE' && (c.normalized_role === 'COMPANY_ADMIN' || c.normalized_role === 'BRANCH_ADMIN' || c.normalized_role === 'HR')) return false;
      if (q && !`${c.full_name} ${c.email} ${c.employee_code || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  ngOnInit(): void {
    this.refreshAll();
  }

  refreshAll(): void {
    this.loadFieldLogins();
    this.loadAccessCandidates();
    this.loadAccounts();
    this.loadBranches();
  }

  loadBranches(): void {
    this.trackingService.listCompanyBranches().subscribe({
      next: (res) => { if (res?.success) this.branches.set(res.data?.branches || []); },
      error: () => {}
    });
  }

  loadFieldLogins(): void {
    this.trackingService.listEmployeeFieldLogins().subscribe({
      next: (res) => { if (res?.success) this.fieldEmployees.set(res.data?.employees || []); },
      error: () => {}
    });
  }

  loadAccessCandidates(): void {
    this.trackingService.listAccessCandidates().subscribe({
      next: (res) => {
        if (res?.success) {
          const list = res.data?.candidates || [];
          this.candidates.set(list);
          for (const c of list) {
            if (this.candidateBranchScope[c.user_id] === undefined) {
              this.candidateBranchScope[c.user_id] = c.scope_branch_id || '';
            }
          }
        }
      },
      error: () => {}
    });
  }

  loadAccounts(): void {
    this.trackingService.listTrackerAdmins().subscribe({
      next: (res) => { if (res?.success) this.accounts.set(res.data?.accounts || []); },
      error: () => {}
    });
  }

  // ── Tab 1 Actions ──
  openCredModal(emp: any): void {
    this.editingEmpCred.set(emp);
    const suggested = emp.field_username || String(emp.employee_code || '').toLowerCase().replace(/[^a-z0-9._-]/g, '');
    this.credForm = { username: suggested, password: '' };
  }

  saveFieldCred(): void {
    const emp = this.editingEmpCred();
    if (!emp) return;
    if (!this.credForm.username.trim()) {
      this.snackBar.open('Please enter a Field Tracking Username.', 'OK', { duration: 3000 });
      return;
    }
    if (!emp.field_username && this.credForm.password.length < 6) {
      this.snackBar.open('Password must be at least 6 characters.', 'OK', { duration: 3000 });
      return;
    }
    this.isSavingCred.set(true);
    this.trackingService
      .upsertEmployeeFieldLogin(emp.employee_id, {
        username: this.credForm.username.trim(),
        password: this.credForm.password || undefined
      })
      .subscribe({
        next: (res) => {
          this.isSavingCred.set(false);
          this.editingEmpCred.set(null);
          this.snackBar.open(res?.message || 'Field credentials saved!', 'OK', { duration: 3000 });
          this.loadFieldLogins();
        },
        error: (err) => {
          this.isSavingCred.set(false);
          this.snackBar.open(err?.error?.message || 'Failed to save credentials.', 'OK', { duration: 3500 });
        }
      });
  }

  toggleFieldCred(emp: any): void {
    this.trackingService.toggleEmployeeFieldLoginStatus(emp.employee_id, !emp.cred_active).subscribe({
      next: (res) => {
        this.snackBar.open(res?.message || 'Updated!', 'OK', { duration: 2500 });
        this.loadFieldLogins();
      },
      error: () => {}
    });
  }

  // ── Tab 2 Actions ──
  grantAccess(c: any): void {
    this.trackingService
      .grantTrackerAccess({
        userId: c.user_id,
        scopeBranchId: this.candidateBranchScope[c.user_id] || null
      })
      .subscribe({
        next: (res) => {
          this.snackBar.open(res?.message || `Tracker Admin access granted to ${c.full_name}!`, 'OK', { duration: 3000 });
          this.loadAccessCandidates();
        },
        error: (err) => {
          this.snackBar.open(err?.error?.message || 'Failed to grant access.', 'OK', { duration: 3500 });
        }
      });
  }

  revokeAccess(c: any): void {
    if (!confirm(`Revoke Tracker Admin Portal access from ${c.full_name}?`)) return;
    this.trackingService.revokeTrackerAccess(c.user_id).subscribe({
      next: () => {
        this.snackBar.open(`Tracker Admin access revoked from ${c.full_name}.`, 'OK', { duration: 2500 });
        this.loadAccessCandidates();
      },
      error: () => {}
    });
  }

  // ── Tab 3 Actions ──
  createAccount(): void {
    if (!this.form.firstName.trim() || !this.form.email.trim() || this.form.password.length < 8) {
      this.snackBar.open('Enter First Name, Email, and Password (min 8 characters).', 'OK', { duration: 3500 });
      return;
    }
    this.isSaving.set(true);
    this.trackingService
      .createTrackerAdmin({
        firstName: this.form.firstName.trim(),
        lastName: this.form.lastName.trim(),
        email: this.form.email.trim(),
        password: this.form.password,
        branchId: this.form.branchId || null
      })
      .subscribe({
        next: (res) => {
          this.isSaving.set(false);
          this.snackBar.open(res?.message || 'Tracker Admin created!', 'OK', { duration: 3500 });
          this.form = { firstName: '', lastName: '', email: '', password: '', branchId: '' };
          this.loadAccounts();
        },
        error: (err) => {
          this.isSaving.set(false);
          this.snackBar.open(err?.error?.message || 'Failed to create account.', 'OK', { duration: 3500 });
        }
      });
  }

  toggleStatus(acc: any): void {
    this.trackingService.toggleTrackerAdminStatus(acc.id, !acc.is_active).subscribe({
      next: (res) => {
        this.snackBar.open(res?.message || 'Updated!', 'OK', { duration: 2500 });
        this.loadAccounts();
      },
      error: (err) => this.snackBar.open(err?.error?.message || 'Action failed', 'OK', { duration: 3000 })
    });
  }

  resetPwd(acc: any): void {
    const np = prompt(`Enter new password (min 8 chars) for ${acc.email}:`);
    if (!np || np.length < 8) return;
    this.trackingService.resetTrackerAdminPassword(acc.id, np).subscribe({
      next: () => this.snackBar.open('Password updated!', 'OK', { duration: 2500 }),
      error: (err) => this.snackBar.open(err?.error?.message || 'Reset failed', 'OK', { duration: 3000 })
    });
  }
}
