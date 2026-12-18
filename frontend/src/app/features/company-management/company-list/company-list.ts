import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CompanyService, Company } from '../../../core/services/company.service';
import { EmployeeService } from '../../employees/services/employee.service';
import { WorkAreaTrackingService } from '../../attendance/services/work-area-tracking.service';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-company-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './company-list.html',
  styleUrl: './company-list.scss',
})
export class CompanyList implements OnInit {
  companies: Company[] = [];
  loading = false;
  error = '';
  
  // Search & Filters
  searchQuery: string = '';
  
  // Metrics
  totalEmployeesCount: number = 0;
  get totalCompanies(): number { return this.companies.length; }
  get activeCompanies(): number { return this.companies.filter(c => c.status === 'active').length; }
  get inactiveCompanies(): number { return this.companies.filter(c => c.status !== 'active').length; }
  get totalEmployees(): number { return this.totalEmployeesCount; }
  
  // Computed property for filtered companies
  get filteredCompanies(): Company[] {
    if (!this.searchQuery) return this.companies;
    const lowerQuery = this.searchQuery.toLowerCase();
    return this.companies.filter(c => 
      c.name?.toLowerCase().includes(lowerQuery) || 
      c.email?.toLowerCase().includes(lowerQuery) ||
      c.phone?.toLowerCase().includes(lowerQuery)
    );
  }
  
  newCompany: Partial<Company> = { name: '', email: '', status: 'active', phone: '', address: '' };
  showModal = false;
  isEditMode = false;

  // Onboard New Customer Modal (Company + Branch + Admin User)
  showOnboardModal = false;
  onboardSaving = false;
  onboardError = '';
  onboardSuccess = '';
  onboardForm = {
    company_name: '',
    company_code: '',
    branch_name: 'Head Office',
    admin_email: '',
    admin_password: '',
  };

  // Per-Company Tracker Admin Login Assignment Modal
  showTrackerModal = false;
  trackerCompany: Company | null = null;
  companyTrackers: any[] = [];
  companyBranches: any[] = [];
  trackerLoading = false;
  trackerSaving = false;
  trackerMsg = '';
  trackerErr = '';
  trackerForm = { firstName: '', lastName: '', email: '', password: '', branchId: '' };

  constructor(
    private companyService: CompanyService,
    private employeeService: EmployeeService,
    private trackingService: WorkAreaTrackingService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadCompanies();
    this.loadEmployeesCount();
  }

  loadEmployeesCount(): void {
    this.employeeService.getAll({ page: 1, limit: 1 }).subscribe({
      next: (res) => {
        this.totalEmployeesCount = res.data.pagination.total;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Failed to load employee count')
    });
  }

  loadCompanies(): void {
    this.loading = true;
    this.cdr.detectChanges();
    this.companyService.getCompanies().subscribe({
      next: (res) => {
        this.companies = res.data.companies || [];
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = 'Failed to load companies';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  openModal(): void {
    this.isEditMode = false;
    this.showModal = true;
    this.newCompany = { name: '', email: '', status: 'active', phone: '', address: '' };
    this.cdr.detectChanges();
  }
  
  editCompany(company: Company): void {
    this.isEditMode = true;
    this.showModal = true;
    this.newCompany = { ...company };
    this.cdr.detectChanges();
  }

  closeModal(): void {
    this.showModal = false;
    this.cdr.detectChanges();
  }

  saveCompany(): void {
    if (!this.newCompany.name || !this.newCompany.email) return;
    
    const obs$ = this.isEditMode && this.newCompany.id 
      ? this.companyService.updateCompany(this.newCompany.id, this.newCompany as Partial<Company>)
      : this.companyService.createCompany(this.newCompany as Company);
      
    obs$.subscribe({
      next: () => {
        this.loadCompanies();
        this.closeModal();
      },
      error: (err) => {
        this.error = `Failed to ${this.isEditMode ? 'update' : 'create'} company`;
        this.cdr.detectChanges();
      }
    });
  }

  deleteCompany(id: string): void {
    if(confirm('Are you sure you want to delete this company?')) {
      this.companyService.deleteCompany(id).subscribe({
        next: () => this.loadCompanies(),
        error: () => {
          this.error = 'Failed to delete company';
          this.cdr.detectChanges();
        }
      });
    }
  }

  // ─── Assign Separate Tracker Admin Login Per Company ───────────────────────

  openTrackerModal(company: Company): void {
    this.trackerCompany = company;
    this.showTrackerModal = true;
    this.trackerMsg = '';
    this.trackerErr = '';
    this.trackerForm = { firstName: '', lastName: '', email: '', password: '', branchId: '' };
    this.loadCompanyTrackers();
    this.cdr.detectChanges();
  }

  closeTrackerModal(): void {
    this.showTrackerModal = false;
    this.trackerCompany = null;
    this.cdr.detectChanges();
  }

  loadCompanyTrackers(): void {
    if (!this.trackerCompany?.id) return;
    this.trackerLoading = true;
    this.trackingService.listTrackerAdmins(this.trackerCompany.id).subscribe({
      next: (res) => {
        this.companyTrackers = res?.data?.accounts || [];
        this.trackerLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.trackerLoading = false;
        this.cdr.detectChanges();
      }
    });
    this.trackingService.listCompanyBranches(this.trackerCompany.id).subscribe({
      next: (res) => {
        this.companyBranches = res?.data?.branches || [];
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  createCompanyTracker(): void {
    if (!this.trackerCompany?.id) return;
    if (!this.trackerForm.firstName.trim() || !this.trackerForm.email.trim() || this.trackerForm.password.length < 8) {
      this.trackerErr = 'Please enter Name, Email, and Password (min 8 characters).';
      this.cdr.detectChanges();
      return;
    }
    this.trackerSaving = true;
    this.trackerErr = '';
    this.trackerMsg = '';

    this.trackingService.createTrackerAdmin({
      firstName: this.trackerForm.firstName.trim(),
      lastName: this.trackerForm.lastName.trim(),
      email: this.trackerForm.email.trim(),
      password: this.trackerForm.password,
      companyId: this.trackerCompany.id,
      branchId: this.trackerForm.branchId || null
    }).subscribe({
      next: (res) => {
        this.trackerSaving = false;
        this.trackerMsg = res?.message || 'Tracker Admin login created for this company!';
        this.trackerForm = { firstName: '', lastName: '', email: '', password: '', branchId: '' };
        this.loadCompanyTrackers();
      },
      error: (err) => {
        this.trackerSaving = false;
        this.trackerErr = err?.error?.message || 'Failed to create Tracker Admin login.';
        this.cdr.detectChanges();
      }
    });
  }

  toggleCompanyTracker(acc: any): void {
    this.trackingService.toggleTrackerAdminStatus(acc.id, !acc.is_active).subscribe({
      next: () => this.loadCompanyTrackers(),
      error: () => {}
    });
  }

  resetCompanyTrackerPwd(acc: any): void {
    const pwd = prompt(`New password for ${acc.email} (min 8 chars):`);
    if (!pwd || pwd.length < 8) return;
    this.trackingService.resetTrackerAdminPassword(acc.id, pwd).subscribe({
      next: () => {
        this.trackerMsg = `Password updated for ${acc.email}!`;
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }
  
  // Helper to generate avatars
  getInitials(name: string): string {
    if (!name) return 'C';
    return name.substring(0, 2).toUpperCase();
  }

  openOnboardModal() {
    this.onboardForm = {
      company_name: '',
      company_code: '',
      branch_name: 'Head Office',
      admin_email: '',
      admin_password: '',
    };
    this.onboardError = '';
    this.onboardSuccess = '';
    this.showOnboardModal = true;
  }

  closeOnboardModal() {
    this.showOnboardModal = false;
  }

  submitOnboard() {
    this.onboardError = '';
    this.onboardSuccess = '';
    if (!this.onboardForm.company_name || !this.onboardForm.company_code || !this.onboardForm.admin_email || !this.onboardForm.admin_password) {
      this.onboardError = 'Please fill all required fields.';
      return;
    }
    this.onboardSaving = true;
    this.companyService.onboardCustomer(this.onboardForm).subscribe({
      next: () => {
        this.onboardSaving = false;
        this.onboardSuccess = 'Customer onboarded successfully! They can now log in with their Admin Email & Password.';
        this.loadCompanies();
        this.cdr.detectChanges();
        setTimeout(() => {
          this.showOnboardModal = false;
          this.cdr.detectChanges();
        }, 1200);
      },
      error: (err) => {
        this.onboardSaving = false;
        this.onboardError = err?.error?.message || 'Failed to onboard customer.';
        this.cdr.detectChanges();
      }
    });
  }
}
