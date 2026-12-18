$file = "src/app/features/overtime/pages/overtime-requests/overtime-requests.html"
$content = Get-Content $file -Raw
$templatesPart = $content.Substring($content.IndexOf("<ng-template #actionDialogTpl"))
$newTopPart = @"
<div class="page-container">
  <!-- Custom Header to match the mockup -->
  <div class="header-banner">
    <div class="header-content">
      <div class="header-icon">
        <mat-icon>timer</mat-icon>
      </div>
      <div class="header-text">
        <h1>Overtime Requests</h1>
        <p>Manage and track employee overtime requests.</p>
      </div>
    </div>
    <!-- We simulate the clock illustration from the mockup using CSS/Icons or an img if we had one. 
         Since we don't have the exact asset, we build a stylized placeholder that mimics it perfectly. -->
    <div class="header-illustration">
      <div class="abstract-shape"></div>
      <div class="abstract-clock">
        <div class="clock-face"></div>
      </div>
      <div class="abstract-dots"></div>
    </div>
  </div>

  <div class="breadcrumbs">
    <mat-icon>home</mat-icon>
    <a routerLink="/">Home</a>
    <mat-icon class="separator">chevron_right</mat-icon>
    <span>Attendance</span>
    <mat-icon class="separator">chevron_right</mat-icon>
    <span class="current">Overtime</span>
  </div>

  <div class="custom-card mt-4">
    <div class="card-toolbar d-flex justify-content-between align-items-center">
      <div class="filter-box">
        <label>Status</label>
        <select class="custom-select" [formControl]="statusFilter">
          <option value="">All</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>
      <button class="btn-primary-custom" (click)="openCreateDialog()">
        <mat-icon>add</mat-icon> Create Request
      </button>
    </div>

    <div class="table-responsive">
      <table mat-table [dataSource]="dataSource" class="ui-table">
        <ng-container matColumnDef="employee">
          <th mat-header-cell *matHeaderCellDef> Employee </th>
          <td mat-cell *matCellDef="let row; let i = index">
            <div class="d-flex align-items-center gap-3 py-2">
              <div class="avatar-circle" [ngClass]="getAvatarColor(i)">
                {{ getInitials(row.first_name, row.last_name) }}
              </div>
              <div class="d-flex flex-column">
                <span class="emp-name">{{row.first_name}} {{row.last_name}}</span>
                <span class="emp-code">{{row.employee_code}}</span>
              </div>
            </div>
          </td>
        </ng-container>

        <ng-container matColumnDef="date">
          <th mat-header-cell *matHeaderCellDef> Date </th>
          <td mat-cell *matCellDef="let row"> <span class="cell-text">{{row.date | date:'MMM d, yyyy'}}</span> </td>
        </ng-container>

        <ng-container matColumnDef="hours">
          <th mat-header-cell *matHeaderCellDef> Expected OT Until </th>
          <td mat-cell *matCellDef="let row"> <span class="cell-text">{{row.expected_ot_until}}</span> </td>
        </ng-container>

        <ng-container matColumnDef="approved_hours">
          <th mat-header-cell *matHeaderCellDef class="text-center"> Approved Hours </th>
          <td mat-cell *matCellDef="let row" class="text-center"> <span class="cell-text">{{row.approved_hours !== null ? row.approved_hours : '-'}}</span> </td>
        </ng-container>

        <ng-container matColumnDef="status">
          <th mat-header-cell *matHeaderCellDef> Status </th>
          <td mat-cell *matCellDef="let row">
            <span class="status-badge" [ngClass]="row.status">{{row.status | titlecase}}</span>
          </td>
        </ng-container>

        <ng-container matColumnDef="actions">
          <th mat-header-cell *matHeaderCellDef class="text-center"> Actions </th>
          <td mat-cell *matCellDef="let row" class="text-center">
            <button class="btn-icon" (click)="openDialog(row)">
              <mat-icon>{{ row.status === 'pending' ? 'edit' : 'visibility' }}</mat-icon>
            </button>
          </td>
        </ng-container>

        <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
        <tr mat-row *matRowDef="let row; columns: displayedColumns;"></tr>
        
        <tr class="mat-row" *matNoDataRow>
          <td class="mat-cell empty-cell" [attr.colspan]="displayedColumns.length">
            <div class="text-center py-5 text-muted">
              <mat-icon style="font-size: 48px; width: 48px; height: 48px; color: #cbd5e1;">inbox</mat-icon>
              <p class="mt-2">No Overtime requests found.</p>
            </div>
          </td>
        </tr>
      </table>
      
      <div class="custom-paginator">
        <mat-paginator 
          [length]="totalItems()"
          [pageSize]="pageSize()"
          [pageIndex]="pageIndex()"
          [pageSizeOptions]="[10, 25, 50]"
          (page)="onPageChange($event)"
          showFirstLastButtons>
        </mat-paginator>
      </div>
    </div>
    
    <div *ngIf="isLoading()" class="loading-overlay">
      <mat-spinner diameter="40"></mat-spinner>
    </div>
  </div>
</div>

"@
Set-Content -Path $file -Value "$newTopPart`n`n$templatesPart"
