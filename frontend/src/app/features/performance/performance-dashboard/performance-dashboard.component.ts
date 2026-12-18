import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChangeDetectorRef, NgZone } from '@angular/core';
import { PerformanceService } from '../performance.service';
import { AuthService } from '../../../core/services/auth.service';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
  selector: 'app-performance-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, PageHeaderComponent],
  templateUrl: './performance-dashboard.component.html',
  styleUrls: ['./performance-dashboard.component.css']
})
export class PerformanceDashboardComponent implements OnInit {
  userRole: string = '';
  dashboardData: any = {};
  cycles: any[] = [];
  kpis: any[] = [];
  myGoals: any = null;
  employees: any[] = [];

  // Form states
  showCreateCycleForm = false;
  newCycle = { name: '', startDate: '', endDate: '' };

  showCreateKPIForm = false;
  newKPI = { name: '', weight: 0, description: '' };

  showAssignKPIForm = false;
  assignData = { employeeId: '', cycleId: '', kpiIds: [] as number[] };

  showSelfReviewForm = false;
  selfReviewData = {
    achievements: '',
    challenges: '',
    learning: '',
    futureGoals: '',
    comments: '',
    cycleId: ''
  };

  constructor(
    private performanceService: PerformanceService,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    // Assuming authService.getCurrentUser() returns a Signal
    const user = this.authService.getCurrentUser()();
    const rawRole = user?.role || 'Employee'; // Default to Employee for demo
    
    // Normalize role to UPPERCASE with underscores to prevent string matching issues (e.g. "COMPANY_ADMIN" vs "Company Admin")
    this.userRole = rawRole.toUpperCase().replace(/ /g, '_');

    if (this.userRole === 'COMPANY_ADMIN' || this.userRole === 'SUPER_ADMIN' || this.userRole === 'ADMIN') {
      this.loadCompanyDashboard();
      this.loadCycles();
      this.loadKPIs();
      this.loadCompanyPendingReviews();
    } else if (this.userRole === 'BRANCH_ADMIN') {
      this.loadBranchDashboard();
      this.loadBranchEmployees();
    } else {
      this.loadMyGoals();
    }
  }

  loadCompanyDashboard() {
    this.performanceService.getCompanyDashboard().subscribe(res => {
      this.zone.run(() => {
        this.dashboardData = res.data;
        this.cdr.detectChanges();
      });
    });
  }

  loadBranchDashboard() {
    this.performanceService.getBranchDashboard().subscribe(res => {
      this.zone.run(() => {
        this.dashboardData = res.data;
        this.cdr.detectChanges();
      });
    });
  }

  loadMyGoals() {
    this.performanceService.getMyGoals().subscribe(res => {
      this.zone.run(() => {
        this.myGoals = res.data.goals;
        this.cdr.detectChanges();
      });
    });
  }

  loadCycles() {
    console.log('[PerformanceDashboard] Loading cycles...');
    this.performanceService.getCycles().subscribe({
      next: (res) => {
        this.zone.run(() => {
          console.log('[PerformanceDashboard] Cycles loaded:', res.data.cycles);
          this.cycles = res.data.cycles;
          this.cdr.detectChanges();
        });
      },
      error: (err) => console.error('[PerformanceDashboard] Error loading cycles:', err)
    });
  }

  loadKPIs() {
    console.log('[PerformanceDashboard] Loading KPIs...');
    this.performanceService.getKPIs().subscribe({
      next: (res) => {
        this.zone.run(() => {
          console.log('[PerformanceDashboard] KPIs loaded:', res.data.kpis);
          this.kpis = res.data.kpis;
          this.cdr.detectChanges();
        });
      },
      error: (err) => console.error('[PerformanceDashboard] Error loading KPIs:', err)
    });
  }

  loadBranchEmployees() {
    this.performanceService.getBranchEmployees().subscribe(res => {
      this.zone.run(() => {
        this.employees = res.data.employees;
        this.cdr.detectChanges();
      });
    });
  }

  // Action methods
  toggleCreateCycle() {
    this.showCreateCycleForm = !this.showCreateCycleForm;
  }

  createCycle() {
    this.performanceService.createCycle(this.newCycle).subscribe({
      next: () => {
        this.showCreateCycleForm = false;
        this.newCycle = { name: '', startDate: '', endDate: '' };
        this.loadCycles();
      },
      error: (err) => console.error(err)
    });
  }

  toggleCreateKPI() {
    this.showCreateKPIForm = !this.showCreateKPIForm;
  }

  createKPI() {
    this.performanceService.createKPI(this.newKPI).subscribe({
      next: () => {
        this.showCreateKPIForm = false;
        this.newKPI = { name: '', weight: 0, description: '' };
        this.loadKPIs();
      },
      error: (err) => console.error(err)
    });
  }

  toggleAssignKPI() {
    this.showAssignKPIForm = !this.showAssignKPIForm;
  }

  assignKPIs() {
    this.performanceService.assignKPIs(this.assignData).subscribe({
      next: () => {
        this.showAssignKPIForm = false;
        this.assignData = { employeeId: '', cycleId: '', kpiIds: [] as number[] };
        alert('KPIs assigned successfully!');
      },
      error: (err) => {
        console.error(err);
        alert('Error assigning KPIs: ' + (err.error?.message || err.message));
      }
    });
  }

  toggleSelfReview() {
    this.showSelfReviewForm = !this.showSelfReviewForm;
    if (this.showSelfReviewForm && this.myGoals?.performance) {
      this.selfReviewData.cycleId = this.myGoals.performance.cycle_id;
    }
  }

  getFeedbackList() {
    if (!this.myGoals || !this.myGoals.kpis) return [];
    return this.myGoals.kpis.filter((kpi: any) => kpi.branch_admin_comments && kpi.branch_admin_comments.trim() !== '');
  }

  submitSelfReview() {
    this.performanceService.submitSelfReview(this.selfReviewData).subscribe({
      next: () => {
        this.showSelfReviewForm = false;
        alert('Self-review submitted successfully!');
        this.loadMyGoals(); // refresh state
      },
      error: (err) => {
        console.error(err);
        alert('Error submitting review: ' + (err.error?.message || err.message));
      }
    });
  }

  selectedEmployeePerformance: any = null;
  selectedEmployeeName: string = '';
  branchReviewData: any = {
    performanceId: '',
    branchRating: 0,
    kpiRatings: []
  };

  evaluateEmployee(emp: any) {
    if (!emp.performance_id) {
      alert('No performance record found for this employee cycle.');
      return;
    }
    this.selectedEmployeeName = `${emp.first_name} ${emp.last_name}`;
    
    this.performanceService.getEmployeePerformance(emp.performance_id).subscribe({
      next: (res) => {
        this.zone.run(() => {
          this.selectedEmployeePerformance = res.data;
          this.branchReviewData.performanceId = emp.performance_id;
          this.branchReviewData.branchRating = 0;
          this.branchReviewData.kpiRatings = res.data.kpis.map((kpi: any) => ({
            kpiId: kpi.kpi_id,
            rating: 0,
            comments: ''
          }));
          this.cdr.detectChanges();
        });
      },
      error: (err) => console.error(err)
    });
  }
  
  cancelEvaluation() {
    this.selectedEmployeePerformance = null;
  }

  submitBranchReview() {
    this.performanceService.submitBranchReview(this.branchReviewData).subscribe({
      next: () => {
        alert('Branch review submitted successfully!');
        this.selectedEmployeePerformance = null;
        this.loadBranchEmployees();
        this.loadBranchDashboard();
      },
      error: (err) => {
        console.error(err);
        alert('Error submitting review: ' + (err.error?.message || err.message));
      }
    });
  }

  viewEmployee(emp: any) {
    alert(`Performance details view for ${emp.first_name} ${emp.last_name} is under construction.`);
  }

  // Company Admin Final Review Logic
  pendingCompanyReviews: any[] = [];
  selectedFinalReviewEmployee: any = null;
  finalReviewData = {
    performanceId: '',
    finalRating: 0,
    status: 'APPROVED',
    increment: 0,
    bonus: 0,
    promotion: ''
  };

  loadCompanyPendingReviews() {
    this.performanceService.getCompanyPendingReviews().subscribe(res => {
      this.zone.run(() => {
        this.pendingCompanyReviews = res.data.reviews;
        this.cdr.detectChanges();
      });
    });
  }

  openFinalReviewModal(emp: any) {
    this.selectedFinalReviewEmployee = emp;
    this.finalReviewData = {
      performanceId: emp.performance_id,
      finalRating: Math.round(Number(emp.branch_rating) || 0),
      status: 'APPROVED',
      increment: 0,
      bonus: 0,
      promotion: ''
    };
  }

  closeFinalReviewModal() {
    this.selectedFinalReviewEmployee = null;
  }

  submitFinalReview() {
    this.performanceService.submitFinalReview(this.finalReviewData).subscribe({
      next: () => {
        alert('Final review and payroll recommendations saved successfully!');
        this.selectedFinalReviewEmployee = null;
        this.loadCompanyPendingReviews();
        this.loadCompanyDashboard();
      },
      error: (err) => {
        console.error(err);
        alert('Error saving final review: ' + (err.error?.message || err.message));
      }
    });
  }

  // Helper methods for employee dashboard
  getStatusClass(status: string): string {
    const statusMap: { [key: string]: string } = {
      'APPROVED': 'status-success',
      'PENDING_SELF_REVIEW': 'status-warning',
      'PENDING_BRANCH_REVIEW': 'status-info',
      'REJECTED': 'status-danger'
    };
    return statusMap[status] || 'status-default';
  }

  getStatusIcon(status: string): string {
    const iconMap: { [key: string]: string } = {
      'APPROVED': 'bi-check-circle-fill',
      'PENDING_SELF_REVIEW': 'bi-pencil-fill',
      'PENDING_BRANCH_REVIEW': 'bi-hourglass-split',
      'REJECTED': 'bi-x-circle-fill'
    };
    return iconMap[status] || 'bi-question-circle';
  }

  formatStatus(status: string): string {
    const statusMap: { [key: string]: string } = {
      'APPROVED': 'Review Finalized',
      'PENDING_SELF_REVIEW': 'Self Review Pending',
      'PENDING_BRANCH_REVIEW': 'Manager Review Pending',
      'REJECTED': 'Review Returned'
    };
    return statusMap[status] || status;
  }
}
