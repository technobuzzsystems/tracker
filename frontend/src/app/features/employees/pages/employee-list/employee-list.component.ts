import { Component, OnInit, OnDestroy, inject, signal, computed, effect, DestroyRef, ChangeDetectionStrategy, ViewChild, TemplateRef, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Sort } from '@angular/material/sort';
import { interval, Subscription } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatOptionModule } from '@angular/material/core';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { PaginationComponent, PageChangeEvent } from '../../../../shared/components/pagination/pagination.component';
import { EmployeeStatusBadgeComponent } from '../../components/employee-status-badge/employee-status-badge.component';
import { ConfirmationDialogComponent } from '../../../../shared/components/confirmation-dialog/confirmation-dialog.component';
import { EmployeeAttendanceDialogComponent, EmployeeAttendanceDialogData } from '../../components/employee-attendance-dialog/employee-attendance-dialog.component';

import { EmployeeService } from '../../services/employee.service';
import { OrganizationService } from '../../services/organization.service';
import { SalaryStructureService } from '../../services/salary-structure.service';
import { FaceRecognitionService } from '../../../../core/services/face-recognition.service';
import { Employee, EmployeeFilters, EmployeeQueryParams, EmployeeSortState } from '../../models/employee.model';
import { Department } from '../../models/organization.model';
import { SalaryStructureDialogComponent, SalaryStructureDialogData } from '../../components/salary-structure-dialog/salary-structure-dialog.component';
import { EMPLOYEES_CONSTANTS } from '../../employees.constants';

@Component({
  selector: 'app-employee-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    MatIconModule,
    MatButtonModule,
    MatSelectModule,
    MatOptionModule,
    MatMenuModule,
    MatDividerModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    PaginationComponent,
    EmployeeStatusBadgeComponent
  ],
  templateUrl: './employee-list.component.html',
  styleUrls: ['./employee-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmployeeListComponent implements OnInit, OnDestroy {
  private employeeService = inject(EmployeeService);
  private orgService = inject(OrganizationService);
  private salaryService = inject(SalaryStructureService);
  private faceService = inject(FaceRecognitionService);
  private snackBar = inject(MatSnackBar);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private destroyRef = inject(DestroyRef);

  @ViewChild('empFaceVideo') empFaceVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('empFaceCanvas') empFaceCanvasRef?: ElementRef<HTMLCanvasElement>;

  showFaceModal = signal<boolean>(false);
  selectedFaceEmployee = signal<Employee | null>(null);
  faceCameraMode = signal<'user' | 'environment'>('user');
  faceStatusText = signal<string>('Initializing Camera...');
  isSavingFace = signal<boolean>(false);
  private faceStream: MediaStream | null = null;

  employees = signal<Employee[]>([]);
  totalRecords = signal<number>(0);
  isLoading = signal<boolean>(false);
  error = signal<string | null>(null);

  departments = signal<Department[]>([]);

  filters = signal<EmployeeFilters>({ search: '', departmentId: '', status: '', employmentType: '' });
  sortState = signal<EmployeeSortState>({ active: '', direction: '' });
  pageIndex = signal<number>(0);
  pageSize = signal<number>(EMPLOYEES_CONSTANTS.DEFAULT_PAGE_SIZE);
  
  statusOptions = EMPLOYEES_CONSTANTS.EMPLOYEE_STATUS_OPTIONS;

  private refreshSubscription?: Subscription;

  queryParams = computed<EmployeeQueryParams>(() => ({
    search: this.filters().search || undefined,
    departmentId: this.filters().departmentId || undefined,
    status: this.filters().status || undefined,
    employmentType: this.filters().employmentType || undefined,
    page: this.pageIndex() + 1,
    limit: this.pageSize(),
    sortBy: this.sortState().active || undefined,
    sortOrder: this.sortState().direction || undefined
  }));

  constructor() {
    effect(() => {
      this.loadEmployees(this.queryParams());
    });
  }

  ngOnInit(): void {
    this.loadDepartments();
    
    // Auto-refresh every 30 seconds
    this.refreshSubscription = interval(30000).subscribe(() => {
      if (this.dialog.openDialogs.length === 0 && !this.showFaceModal()) {
        this.loadEmployees(this.queryParams(), false);
      }
    });
  }
  
  ngOnDestroy(): void {
    if (this.refreshSubscription) {
      this.refreshSubscription.unsubscribe();
    }
    this.closeRegisterFaceModal();
  }

  private loadDepartments(): void {
    this.orgService.getDepartments()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.departments.set(res.data),
        error: (err) => console.error('Failed to load departments', err)
      });
  }

  private loadEmployees(params: EmployeeQueryParams, showSpinner = true): void {
    if (showSpinner) {
      this.isLoading.set(true);
    }
    this.error.set(null);

    this.employeeService.getAll(params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.employees.set(res.data.employees);
          this.totalRecords.set(res.data.pagination.total);
          if (showSpinner) {
            this.isLoading.set(false);
          }
        },
        error: (err) => {
          this.error.set(err.message || 'An error occurred while fetching employees.');
          if (showSpinner) {
            this.isLoading.set(false);
          }
        }
      });
  }

  // UI Handlers
  onSearchChange(searchTerm: string): void {
    this.filters.update(f => ({ ...f, search: searchTerm }));
    this.pageIndex.set(0);
  }

  onDepartmentChange(departmentId: string): void {
    this.filters.update(f => ({ ...f, departmentId }));
    this.pageIndex.set(0);
  }

  onStatusChange(status: any): void {
    this.filters.update(f => ({ ...f, status }));
    this.pageIndex.set(0);
  }

  onSortChange(column: string): void {
    const current = this.sortState();
    if (current.active === column) {
      this.sortState.set({
        active: current.direction === 'desc' ? '' : column,
        direction: current.direction === 'asc' ? 'desc' : (current.direction === 'desc' ? '' : 'asc')
      });
    } else {
      this.sortState.set({ active: column, direction: 'asc' });
    }
  }

  onPageChange(event: PageChangeEvent): void {
    this.pageIndex.set(event.pageIndex);
  }

  onPageSizeChange(event: PageChangeEvent): void {
    this.pageSize.set(event.pageSize);
    this.pageIndex.set(0);
  }

  onRefresh(): void {
    this.loadEmployees(this.queryParams());
  }

  addEmployee(): void {
    this.router.navigate(['/employees/add']);
  }

  viewEmployee(emp: Employee): void {
    this.router.navigate(['/employees', emp.id]);
  }

  editEmployee(emp: Employee): void {
    this.router.navigate(['/employees', emp.id, 'edit']);
  }

  manageSalary(emp: Employee): void {
    this.isLoading.set(true);
    this.salaryService.get(emp.id).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.openSalaryDialog(emp, res.data);
      },
      error: (err) => {
        this.isLoading.set(false);
        if (err.status === 404) {
          this.openSalaryDialog(emp, null);
        } else {
          console.error('Failed to fetch salary structure', err);
          this.error.set('Failed to fetch salary structure.');
        }
      }
    });
  }

  private openSalaryDialog(emp: Employee, salaryStructure: any): void {
    const dialogRef = this.dialog.open(SalaryStructureDialogComponent, {
      width: '95%',
      maxWidth: '700px',
      maxHeight: '90vh',
      disableClose: true,
      data: {
        employeeId: emp.id,
        salaryStructure: salaryStructure
      } as SalaryStructureDialogData
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result?.changed) {
        // Optionally show a toast or refresh something
      }
    });
  }

  deleteEmployee(employee: Employee): void {
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        ...EMPLOYEES_CONSTANTS.DELETE_DIALOG_CONFIG,
        message: `Are you sure you want to delete ${employee.first_name} ${employee.last_name}?`,
      }
    });

    dialogRef.afterClosed().subscribe((confirmed: boolean) => {
      if (confirmed) {
        this.isLoading.set(true);
        this.employeeService.delete(employee.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.loadEmployees(this.queryParams());
            },
            error: (err) => {
              console.error('Failed to delete employee', err);
              this.error.set(err.message || 'Failed to delete employee.');
              this.isLoading.set(false);
            }
          });
      }
    });
  }

  viewAttendance(emp: Employee): void {
    const dialogRef = this.dialog.open(EmployeeAttendanceDialogComponent, {
      width: '95%',
      maxWidth: '1200px',
      maxHeight: '90vh',
      disableClose: false,
      data: {
        employeeId: emp.id,
        employeeName: `${emp.first_name} ${emp.last_name}`,
        employeeCode: emp.employee_code || '--'
      } as EmployeeAttendanceDialogData
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result?.changed) {
        this.loadEmployees(this.queryParams());
      }
    });
  }

  // ─── Direct Employee Face Registration ────────────────────────────────────

  openRegisterFaceModal(emp: Employee): void {
    this.selectedFaceEmployee.set(emp);
    this.showFaceModal.set(true);
    this.faceStatusText.set(`Starting camera for ${emp.first_name}...`);
    setTimeout(() => this.startFaceRegCamera(), 150);
  }

  async startFaceRegCamera(): Promise<void> {
    this.faceService.stopCamera(this.faceStream, this.empFaceVideoRef?.nativeElement);
    const videoEl = this.empFaceVideoRef?.nativeElement;
    if (!videoEl) return;

    try {
      await this.faceService.ensureModelsLoaded();
      this.faceStream = await this.faceService.startCamera(videoEl, this.faceCameraMode());
      this.faceStatusText.set('Camera Ready — Position face clearly in frame');
    } catch {
      if (this.faceCameraMode() === 'environment') {
        this.faceCameraMode.set('user');
        await this.startFaceRegCamera();
        return;
      }
      this.faceStatusText.set('Camera access denied or unavailable.');
    }
  }

  async toggleFaceCameraMode(): Promise<void> {
    this.faceCameraMode.set(this.faceCameraMode() === 'user' ? 'environment' : 'user');
    await this.startFaceRegCamera();
  }

  closeRegisterFaceModal(): void {
    this.faceService.stopCamera(this.faceStream, this.empFaceVideoRef?.nativeElement);
    this.faceStream = null;
    this.showFaceModal.set(false);
  }

  async captureAndSaveEmployeeFace(): Promise<void> {
    const emp = this.selectedFaceEmployee();
    const videoEl = this.empFaceVideoRef?.nativeElement;
    const canvasEl = this.empFaceCanvasRef?.nativeElement;
    if (!emp || !videoEl) return;

    this.isSavingFace.set(true);
    this.faceStatusText.set('Look straight ahead');

    try {
      const extraction = await this.faceService.scanLive(videoEl, 'enroll', text => this.faceStatusText.set(text));
      if (!extraction) {
        this.faceStatusText.set('No face detected! Look directly into the camera.');
        this.isSavingFace.set(false);
        return;
      }

      this.faceService.enrolEmployeeFace(emp.id, extraction.descriptor, extraction.photoDataUrl, extraction.proof).subscribe({
        next: (res) => {
          this.isSavingFace.set(false);
          this.faceService.playSuccessBeep();
          this.snackBar.open(res.message || `Face ID registered for ${emp.first_name} ${emp.last_name}! ✅`, 'Close', { duration: 4000 });
          this.closeRegisterFaceModal();
        },
        error: (err) => {
          this.isSavingFace.set(false);
          this.faceStatusText.set(err.error?.message || 'Failed to register Face ID');
          this.snackBar.open(err.error?.message || 'Failed to register Face ID', 'Close', { duration: 4000 });
        }
      });
    } catch (err: any) {
      this.isSavingFace.set(false);
      this.faceStatusText.set(err.message || 'Face scan error');
    }
  }

  isPendingApproval(emp: Employee): boolean {
    return (emp.status as string) === 'pending_approval';
  }

  canApprove(): boolean {
    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      const role = (user?.role || '').toUpperCase().replace(/[\s-]+/g, '_');
      return ['COMPANY_ADMIN', 'ADMIN', 'HR', 'SUPER_ADMIN', 'SUPERADMIN'].includes(role);
    } catch {
      return false;
    }
  }

  approveEmployee(emp: Employee): void {
    this.employeeService.approve(emp.id).subscribe({
      next: () => {
        this.snackBar.open(`${emp.first_name} ${emp.last_name} approved!`, 'Close', { duration: 3000 });
        this.loadEmployees(this.queryParams());
      },
      error: (err) => {
        this.snackBar.open(err?.error?.message || 'Failed to approve employee', 'Close', { duration: 3500 });
      }
    });
  }

  rejectEmployee(emp: Employee): void {
    this.employeeService.reject(emp.id).subscribe({
      next: () => {
        this.snackBar.open(`${emp.first_name} ${emp.last_name} rejected.`, 'Close', { duration: 3000 });
        this.loadEmployees(this.queryParams());
      },
      error: (err) => {
        this.snackBar.open(err?.error?.message || 'Failed to reject employee', 'Close', { duration: 3500 });
      }
    });
  }
}
