import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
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
import { CreateEmployeeRequest } from '../../models/employee.model';

@Component({
  selector: 'app-employee-add',
  standalone: true,
  imports: [CommonModule, PageHeaderComponent, EmployeeFormComponent],
  templateUrl: './employee-add.component.html',
  styleUrls: ['./employee-add.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmployeeAddComponent implements OnInit {
  private fb = inject(FormBuilder);
  private employeeService = inject(EmployeeService);
  private orgService = inject(OrganizationService);
  private companyService = inject(CompanyService);
  private branchService = inject(BranchService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  form!: FormGroup;
  departments = signal<Department[]>([]);
  designations = signal<Designation[]>([]);
  roles = signal<Role[]>([]);
  companies = signal<Company[]>([]);
  branches = signal<Branch[]>([]);
  isLoading = signal<boolean>(false);
  isSubmitting = signal<boolean>(false);

  currentUserRole = this.authService.getCurrentUser()()?.role || '';

  ngOnInit(): void {
    this.buildForm();
    this.loadLookups();
  }

  private buildForm(): void {
    this.form = this.fb.group({
      firstName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      lastName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      email: ['', [Validators.required, Validators.email]],
      employeeCode: [{ value: '', disabled: true }], // Auto-generated
      companyId: [''],
      branchId: [''],
      departmentId: ['', Validators.required],
      designationId: ['', Validators.required],
      roleId: ['', Validators.required],
      reportingManagerId: [null], // Optional
      contactNumber: ['', [Validators.pattern(/^[0-9]{10}$/)]],
      dateOfBirth: [''],
      hireDate: ['', Validators.required],
      joiningDate: ['', Validators.required],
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

  private loadLookups(): void {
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
      roles: this.orgService.getRoles().pipe(catchError(() => of({ data: [] }))),
      departments: this.orgService.getDepartments().pipe(catchError(() => of({ data: [] }))),
      designations: this.orgService.getDesignations().pipe(catchError(() => of({ data: [] }))),
      nextCode: this.employeeService.getNextEmployeeCode().pipe(catchError(() => of({ data: { nextCode: '' } }))),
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
        this.form.patchValue({ employeeCode: results.nextCode.data.nextCode });
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Failed to load lookups', err);
        this.isLoading.set(false);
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
    const payload: CreateEmployeeRequest = {
      ...rawValue,
      baseSalary: 1 // Provided internally to satisfy backend API requirements
    };
    
    // Clean up empty optional selects and fields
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

    // Format dates before sending, remove if empty to avoid backend validation errors
    if (payload.dateOfBirth) payload.dateOfBirth = new Date(payload.dateOfBirth).toISOString();
    else delete payload.dateOfBirth;

    if (payload.hireDate) payload.hireDate = new Date(payload.hireDate).toISOString();
    else delete payload.hireDate;

    if (payload.joiningDate) payload.joiningDate = new Date(payload.joiningDate).toISOString();
    else delete payload.joiningDate;

    this.employeeService.create(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.router.navigate(['/employees']);
        },
        error: (err) => {
          console.error('Failed to create employee', err);
          this.isSubmitting.set(false);
        }
      });
  }

  onCancel(): void {
    this.router.navigate(['/employees']);
  }
}
