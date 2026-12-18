import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { DmsService } from '../../../core/services/dms.service';
import { AuthService } from '../../../core/services/auth.service';
import { normalizeRole } from '../../../core/enums/roles.enum';

@Component({
  selector: 'app-dms-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, MatIconModule, MatButtonModule, MatMenuModule],
  templateUrl: './dms-dashboard.html',
  styleUrl: './dms-dashboard.scss',
})
export class DmsDashboard implements OnInit {
  stats: any = {
    pendingVerifications: 0,
    missingDocs: 0,
    expiringDocs: 0,
    verifiedDocs: 0,
    todaysGenerated: 0,
    pendingRelease: 0,
    released: 0,
    downloaded: 0,
    recentActivity: []
  };

  private authService = inject(AuthService);
  private router = inject(Router);
  userRole = '';

  get totalGenerated(): number {
    return (this.stats.todaysGenerated || 0) + 
           (this.stats.pendingRelease || 0) + 
           (this.stats.released || 0) + 
           (this.stats.downloaded || 0);
  }

  constructor(private dmsService: DmsService) {}

  get isEmployee(): boolean {
    return normalizeRole(this.userRole) === 'EMPLOYEE';
  }

  get isHrOrAdmin(): boolean {
    return !this.isEmployee;
  }

  ngOnInit() {
    const user = this.authService.getCurrentUser()();
    if (user) {
      this.userRole = user.role;
    }

    if (this.isEmployee) {
      this.router.navigate(['/dms/my-documents']);
      return;
    }

    this.dmsService.getDashboardStats().subscribe({
      next: (res: any) => {
        if (res.success) {
          this.stats = {
            ...this.stats,
            ...res.data,
            recentActivity: res.data.recentActivity || []
          };
        }
      },
      error: (err: any) => console.error(err)
    });
  }
}
