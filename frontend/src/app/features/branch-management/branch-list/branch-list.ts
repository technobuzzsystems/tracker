import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BranchService, Branch } from '../../../core/services/branch.service';
import { CompanyService, Company } from '../../../core/services/company.service';
import { AuthService } from '../../../core/services/auth.service';
import { EmployeeService } from '../../employees/services/employee.service';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-branch-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './branch-list.html',
  styleUrl: './branch-list.scss',
})
export class BranchList implements OnInit {
  branches: Branch[] = [];
  companies: Company[] = [];
  loading = false;
  error = '';
  
  // Search & Filters
  searchQuery: string = '';
  
  // Metrics
  totalEmployeesCount: number = 0;
  get totalBranches(): number { return this.branches.length; }
  get activeBranches(): number { return this.branches.filter(b => b.status === 'active').length; }
  get inactiveBranches(): number { return this.branches.filter(b => b.status !== 'active').length; }
  get totalEmployees(): number { return this.totalEmployeesCount; }
  
  // Computed property for filtered branches
  get filteredBranches(): Branch[] {
    if (!this.searchQuery) return this.branches;
    const lowerQuery = this.searchQuery.toLowerCase();
    return this.branches.filter(b => 
      b.branchName?.toLowerCase().includes(lowerQuery) || 
      b.branchCode?.toLowerCase().includes(lowerQuery) ||
      b.phone?.toLowerCase().includes(lowerQuery)
    );
  }
  
  newBranch: Partial<Branch> = { branchName: '', branchCode: '', status: 'active', phone: '', address: '', companyId: '' };
  showModal = false;
  isEditMode = false;
  currentUserRole = '';

  constructor(
    private branchService: BranchService, 
    private companyService: CompanyService,
    private authService: AuthService,
    private employeeService: EmployeeService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.currentUserRole = this.authService.getCurrentUser()()?.role || '';
    this.loadCompanies();
    this.loadBranches();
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

  loadBranches(): void {
    this.loading = true;
    this.cdr.detectChanges();
    this.branchService.getBranches().subscribe({
      next: (res) => {
        this.branches = res.data.branches || [];
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = 'Failed to load branches';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  loadCompanies(): void {
    if (this.currentUserRole !== 'SUPER_ADMIN') {
      // Company admins don't need to load companies for the dropdown
      const user = this.authService.getCurrentUser()();
      if (user && user.company_id) {
        this.newBranch.companyId = user.company_id;
      }
      return;
    }

    this.companyService.getCompanies().subscribe({
      next: (res) => {
        this.companies = res.data?.companies || [];
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  openModal(): void {
    this.isEditMode = false;
    this.showModal = true;
    let defaultCompanyId = '';
    
    if (this.currentUserRole === 'SUPER_ADMIN') {
      defaultCompanyId = this.companies.length > 0 ? this.companies[0].id! : '';
    } else {
      const user = this.authService.getCurrentUser()();
      if (user && user.company_id) {
        defaultCompanyId = user.company_id;
      }
    }
    
    this.newBranch = { branchName: '', branchCode: '', status: 'active', phone: '', address: '', companyId: defaultCompanyId };
    this.cdr.detectChanges();
  }

  editBranch(branch: Branch): void {
    this.isEditMode = true;
    this.showModal = true;
    this.newBranch = { ...branch };
    this.cdr.detectChanges();
  }

  closeModal(): void {
    this.showModal = false;
    this.cdr.detectChanges();
  }

  saveBranch(): void {
    if (!this.newBranch.branchName || !this.newBranch.companyId) return;
    
    const obs$ = this.isEditMode && this.newBranch.id
      ? this.branchService.updateBranch(this.newBranch.id, this.newBranch as Partial<Branch>)
      : this.branchService.createBranch(this.newBranch as Branch);
      
    obs$.subscribe({
      next: () => {
        this.loadBranches();
        this.closeModal();
      },
      error: (err) => {
        this.error = `Failed to ${this.isEditMode ? 'update' : 'create'} branch`;
        this.cdr.detectChanges();
      }
    });
  }

  deleteBranch(id: string): void {
    if(confirm('Are you sure you want to delete this branch?')) {
      this.branchService.deleteBranch(id).subscribe({
        next: () => this.loadBranches(),
        error: () => {
          this.error = 'Failed to delete branch';
          this.cdr.detectChanges();
        }
      });
    }
  }

  getCompanyName(branch: any): string {
    if (!branch) return 'N/A';
    if (typeof branch === 'string') {
      const found = this.companies.find(c => c.id === branch);
      return found ? found.name : 'Default Company';
    }
    if (branch.companyName) return branch.companyName;
    if (branch.company_name) return branch.company_name;
    const cid = branch.companyId || branch.company_id;
    const company = this.companies.find(c => c.id === cid);
    if (company) return company.name;
    return this.companies.length > 0 ? this.companies[0].name : 'Default Company';
  }
  
  // Helper to generate avatars
  getInitials(name: string): string {
    if (!name) return 'B';
    return name.substring(0, 2).toUpperCase();
  }
}
