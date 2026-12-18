$file = "src/app/features/comp-off/pages/comp-off-requests/comp-off-requests.html"
$content = Get-Content $file -Raw
$templatesPart = $content.Substring($content.IndexOf("<ng-template #actionDialogTpl"))
$newTopPart = @"
<div class="page-container">
<app-page-header
  title="Comp-Off Requests"
  subtitle="Manage and track employee comp-off requests"
  icon="event_note"
  [breadcrumbs]="[{ label: 'Home', route: '/', icon: 'home' }, { label: 'Attendance', route: '/attendance' }, { label: 'Comp-Off' }]"
  [loading]="isLoading()">
</app-page-header>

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
          <th mat-header-cell *matHeaderCellDef> Worked Date </th>
          <td mat-cell *matCellDef="let row"> <span class="cell-text">{{row.worked_date | date:'MMM d, yyyy'}}</span> </td>
        </ng-container>

        <ng-container matColumnDef="days">
          <th mat-header-cell *matHeaderCellDef> Days Earned </th>
          <td mat-cell *matCellDef="let row"> <span class="cell-text">{{row.days_earned | number:'1.2-2'}}</span> </td>
        </ng-container>

        <ng-container matColumnDef="expires">
          <th mat-header-cell *matHeaderCellDef> Expires At </th>
          <td mat-cell *matCellDef="let row"> <span class="cell-text">{{row.expires_at ? (row.expires_at | date:'MMM d, yyyy') : '-'}}</span> </td>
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
              <p class="mt-2">No Comp-Off requests found.</p>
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
