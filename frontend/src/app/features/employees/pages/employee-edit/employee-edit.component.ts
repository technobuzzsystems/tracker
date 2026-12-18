import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { EmployeeFormComponent } from '../../components/employee-form/employee-form.component';
import { EmployeeService } from '../../services/employee.service';
import { OrganizationService } from '../../services/organization.service';
import { CompanyService, Company } from '../../../../core/services/company.service';
import { BranchService, Branch } from '../../../../core/services/branch.service';
import { AuthService } from '../../../../core/services/auth.service';
import { Department, Designation, Role } from '../../models/organization.model';
import { UpdateEmployeeRequest } from '../../models/employee.model';

@Component({
  selector: 'app-employee-edit',
  standalone: true,
  imports: [CommonModule, PageHeaderComponent, EmployeeFormComponent],
  templateUrl: './employee-edit.component.html',
  styleUrls: ['./employee-edit.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmployeeEditComponent implements OnInit {
  private fb = inject(FormBuilder);
  private employeeService = inject(EmployeeService);
  private orgService = inject(OrganizationService);
  private companyService = inject(CompanyService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  form!: FormGroup;
  departments = signal<Department[]>([]);
  designations = signal<Designation[]>([]);
  roles = signal<Role[]>([]);
  companies = signal<Company[]>([]);
  branches = signal<Branch[]>([]);
  isLoading = signal<boolean>(true);
  isSubmitting = signal<boolean>(false);
  employeeId = signal<string>('');

  currentUserRole = this.authService.getCurrentUser()()?.role || '';

  ngOnInit(): void {
    this.buildForm();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.employeeId.set(id);
      this.loadData(id);
    } else {
      this.router.navigate(['/employees']);
    }
  }

  private buildForm(): void {
    this.form = this.fb.group({
      firstName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      lastName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      email: ['', [Validators.required, Validators.email]],
      employeeCode: ['', [Validators.required, Validators.pattern(/^[A-Z0-9\-]+$/i)]],
      companyId: [''],
      branchId: [''],
      departmentId: ['', Validators.required],
      designationId: ['', Validators.required],
      roleId: ['', Validators.required],
      reportingManagerId: [null],
      contactNumber: ['', [Validators.pattern(/^[0-9]{10}$/)]],
      dateOfBirth: [''],
      hireDate: [''],
      joiningDate: [''],
      gender: [''],
      employmentType: ['', Validators.required],
      salaryType: ['', Validators.required],
      status: ['active', Validators.required],
      address: [''],
      bankAccountNumber: [''],
      bankIfsc: [''],
      bankName: [''],
      panNumber: ['', [Validators.pattern(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i)]],
      aadhaarNumber: ['', [Validators.pattern(/^\d{12}$/)]],
      pfNumber: [''],
      esiNumber: ['']
    });
  }

  private loadData(id: string): void {
    this.isLoading.set(true);

    // Only load companies if Super Admin
    const companies$ = this.currentUserRole === 'SUPER_ADMIN' 
      ? this.companyService.getCompanies().pipe(catchError(() => of({ data: [] })))
      : of({ data: [] });

    // Load branches if Super Admin or Company Admin
    const branches$ = (this.currentUserRole === 'SUPER_ADMIN' || this.currentUserRole === 'COMPANY_ADMIN')
      ? this.branchService.getBranches().pipe(catchError(() => of({ data: [] })))
      : of({ data: [] });

    forkJoin({
      employee: this.employeeService.getById(id),
      roles: this.orgService.getRoles(),
      departments: this.orgService.getDepartments(),
      designations: this.orgService.getDesignations(),
      companies: companies$,
      branches: branches$
    })
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe({
      next: (results: any) => {
        this.roles.set(results.roles.data);
        this.departments.set(results.departments.data);
        this.designations.set(results.designations.data);
        this.companies.set(results.companies?.data?.companies || []);
        this.branches.set(results.branches?.data?.branches || []);
        
        const emp = results.employee.data;
        
        // Wait, the backend doesn't return company_id and branch_id in getById directly unless we check employee.model.ts 
        // We'll patch them if they exist in the response
        this.form.patchValue({
          firstName: emp.firstName || emp.first_name || '',
          lastName: emp.lastName || emp.last_name || '',
          email: emp.email || '',
          employeeCode: emp.employeeCode || emp.employee_code || '',
          companyId: emp.companyId || emp.company_id || '',
          branchId: emp.branchId || emp.branch_id || '',
          departmentId: emp.departmentId || emp.department_id || '',
          designationId: emp.designationId || emp.designation_id || '',
          roleId: emp.roleId || emp.role_id || '',
          reportingManagerId: emp.reportingManagerId || emp.reporting_manager_id || null,
          contactNumber: emp.contactNumber || emp.contact_number || '',
          dateOfBirth: emp.dateOfBirth || emp.date_of_birth || '',
          hireDate: emp.hireDate || emp.hire_date || '',
          joiningDate: emp.joiningDate || emp.joining_date || '',
          gender: emp.gender || '',
          employmentType: emp.employmentType || emp.employment_type || 'full_time',
          salaryType: emp.salaryType || emp.salary_type || 'monthly',
          status: emp.status || 'active',
          address: emp.address || '',
          bankAccountNumber: emp.bankAccountNumber || emp.bank_account_number || '',
          bankIfsc: emp.bankIfsc || emp.bank_ifsc || '',
          bankName: emp.bankName || emp.bank_name || '',
          panNumber: emp.panNumber || emp.pan_number || '',
          aadhaarNumber: emp.aadhaarNumber || emp.aadhaar_number || '',
          pfNumber: emp.pfNumber || emp.pf_number || '',
          esiNumber: emp.esiNumber || emp.esi_number || ''
        });
        
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to load data', err);
        this.isLoading.set(false);
        this.router.navigate(['/employees']);
      }
    });
  }

  onFormSubmit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    this.isSubmitting.set(true);
    const rawValue = this.form.value;
    const payload: UpdateEmployeeRequest = {
      ...rawValue
    };

    if (!payload.companyId) delete payload.companyId;
    if (!payload.branchId) delete payload.branchId;
    if (!payload.reportingManagerId) delete payload.reportingManagerId;
    if (!payload.contactNumber) delete payload.contactNumber;
    if (!payload.gender) delete payload.gender;
    if (!payload.address) delete payload.address;
    if (!payload.bankAccountNumber) delete payload.bankAccountNumber;
    if (!payload.bankIfsc) delete payload.bankIfsc;
    if (!payload.bankName) delete payload.bankName;
    if (!payload.panNumber) delete payload.panNumber;
    if (!payload.aadhaarNumber) delete payload.aadhaarNumber;
    if (!payload.pfNumber) delete payload.pfNumber;
    if (!payload.esiNumber) delete payload.esiNumber;

    if (payload.dateOfBirth) payload.dateOfBirth = new Date(payload.dateOfBirth).toISOString();
    else delete payload.dateOfBirth;

    if (payload.hireDate) payload.hireDate = new Date(payload.hireDate).toISOString();
    else delete payload.hireDate;

    if (payload.joiningDate) payload.joiningDate = new Date(payload.joiningDate).toISOString();
    else delete payload.joiningDate;

    this.employeeService.update(this.employeeId(), payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.router.navigate(['/employees']);
        },
        error: (err) => {
          console.error('Failed to update employee', err);
          this.isSubmitting.set(false);
        }
      });
  }

  onCancel(): void {
    this.router.navigate(['/employees']);
  }
}
