import { Component, OnInit, inject, signal, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import { PageHeaderComponent, HeaderActionButton } from '../../../../shared/components/page-header/page-header.component';
import { DesignationService } from '../../services/designation.service';
import { Designation } from '../../models/designation.model';
import { LoadingSpinnerComponent } from '../../../../shared/components/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-designation-view',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatDividerModule,
    MatButtonModule,
    MatIconModule,
    PageHeaderComponent,
    LoadingSpinnerComponent,
    DatePipe
  ],
  templateUrl: './designation-view.component.html',
  styleUrls: ['./designation-view.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DesignationViewComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private designationService = inject(DesignationService);
  private destroyRef = inject(DestroyRef);

  designation = signal<Designation | null>(null);
  isLoading = signal<boolean>(true);
  error = signal<string | null>(null);

  readonly actionButtons: HeaderActionButton[] = [
    { id: 'edit', label: 'Edit Designation', icon: 'edit', color: 'primary', variant: 'flat' }
  ];

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadDesignation(id);
    } else {
      this.router.navigate(['/designations']);
    }
  }

  private loadDesignation(id: string): void {
    this.isLoading.set(true);
    this.designationService.getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.designation.set(res.data);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.error.set(err.message || 'Failed to load designation details.');
          this.isLoading.set(false);
        }
      });
  }

  get designationTitle(): string {
    const des = this.designation();
    if (!des) return '';
    return `${des.title} (${des.designation_code})`;
  }

  onAction(actionId: string): void {
    if (actionId === 'edit') {
      const des = this.designation();
      if (des) {
        this.router.navigate(['/designations', des.id, 'edit']);
      }
    }
  }

  onBack(): void {
    this.router.navigate(['/designations']);
  }
}
