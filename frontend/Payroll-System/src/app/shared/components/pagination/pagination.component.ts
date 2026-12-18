import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  ChangeDetectionStrategy,
  signal,
  computed,
  effect,
  inject,
  DestroyRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatTooltipModule } from '@angular/material/tooltip';

// ─── Supporting Types ──────────────────────────────────────────────────────────

/**
 * Emitted by both pageChange and pageSizeChange outputs.
 * Contains all information the parent needs to reload or slice data.
 */
export interface PageChangeEvent {
  /** 0-based page index */
  pageIndex: number;
  /** Records per page */
  pageSize: number;
  /** Total records available (passed through for convenience) */
  totalRecords: number;
}

/**
 * Represents a single item in the visible page numbers list.
 * When isEllipsis is true, the item renders as "..." and is non-clickable.
 */
export interface PageNumberItem {
  label: string | number;
  value: number | null;  // null for ellipsis items
  isEllipsis: boolean;
  isActive: boolean;
}

/**
 * PaginationComponent
 *
 * A fully generic, enterprise-grade pagination bar.
 * Works with Angular Material tables, custom data tables,
 * and any paginated list (server-side or client-side).
 *
 * All derived state (total pages, nav disabled states, page number list,
 * record summary label) is computed via Angular Signals.
 * Uses ChangeDetectionStrategy.OnPush for optimal performance.
 *
 * ─── Usage Examples ─────────────────────────────────────────────────────────
 *
 * 1. Angular Material Table (server-side):
 *    <app-pagination
 *      [pageIndex]="currentPage"
 *      [pageSize]="pageSize"
 *      [totalRecords]="totalEmployees"
 *      [loading]="isLoading"
 *      (pageChange)="onPageChange($event)"
 *      (pageSizeChange)="onPageSizeChange($event)" />
 *
 * 2. Custom Data Table (client-side):
 *    <app-pagination
 *      [pageIndex]="pageIndex"
 *      [pageSize]="pageSize"
 *      [totalRecords]="allEmployees.length"
 *      [showFirstLastButtons]="true"
 *      [showPageNumbers]="true"
 *      (pageChange)="paginate($event)" />
 *
 * 3. Compact mode (embedded in a card or sidebar):
 *    <app-pagination
 *      [pageIndex]="page"
 *      [pageSize]="10"
 *      [totalRecords]="total"
 *      [compact]="true"
 *      [showPageSizeSelector]="false"
 *      [showFirstLastButtons]="false"
 *      (pageChange)="loadPage($event)" />
 *
 * 4. Server-side with page numbers and ellipsis:
 *    <app-pagination
 *      [pageIndex]="queryParams.page"
 *      [pageSize]="queryParams.size"
 *      [totalRecords]="totalPayrollRecords"
 *      [showPageNumbers]="true"
 *      [maxVisiblePages]="7"
 *      [pageSizeOptions]="[5, 20, 50]"
 *      (pageChange)="fetchPayroll($event)"
 *      (pageSizeChange)="fetchPayroll($event)" />
 *
 * 5. Auto-hidden when single page:
 *    <app-pagination
 *      [pageIndex]="0"
 *      [pageSize]="100"
 *      [totalRecords]="totalRecords"
 *      [hideWhenSinglePage]="true"
 *      (pageChange)="load($event)" />
 */
@Component({
  selector: 'app-pagination',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatSelectModule,
    MatFormFieldModule,
    MatTooltipModule
  ],
  templateUrl: './pagination.component.html',
  styleUrls: ['./pagination.component.scss']
})
export class PaginationComponent implements OnChanges {

  // ─── Inputs ───────────────────────────────────────────────────────────────

  /** Current page index (0-based). @default 0 */
  @Input() pageIndex: number = 0;

  /** Records per page. @default 10 */
  @Input() pageSize: number = 10;

  /** Total number of records in the full dataset. @default 0 */
  @Input() totalRecords: number = 0;

  /** Options for the page size selector dropdown. @default [10, 25, 50, 100] */
  @Input() pageSizeOptions: number[] = [10, 25, 50, 100];

  /** Shows the "Rows per page" dropdown selector. @default true */
  @Input() showPageSizeSelector: boolean = true;

  /** Shows the "Showing X–Y of Z records" label. @default true */
  @Input() showRecordCount: boolean = true;

  /** Shows ⏮ First and ⏭ Last navigation buttons. @default true */
  @Input() showFirstLastButtons: boolean = true;

  /**
   * Shows clickable page number buttons (1, 2, 3, ...).
   * Recommended for datasets with fewer pages. @default false
   */
  @Input() showPageNumbers: boolean = false;

  /**
   * Maximum number of page number buttons to show before collapsing to ellipsis.
   * Only relevant when showPageNumbers is true. @default 5
   */
  @Input() maxVisiblePages: number = 5;

  /**
   * Compact layout: reduces padding, hides record count label,
   * suitable for embedded tables or card footers. @default false
   */
  @Input() compact: boolean = false;

  /**
   * When true, the entire component is invisible when there is only one page.
   * Prevents rendering an unnecessary pagination bar. @default false
   */
  @Input() hideWhenSinglePage: boolean = false;

  /** Disables all controls. @default false */
  @Input() disabled: boolean = false;

  /** Disables all controls while data is being fetched. @default false */
  @Input() loading: boolean = false;

  // ─── Outputs ──────────────────────────────────────────────────────────────

  /**
   * Emitted when the user navigates to a different page.
   * Contains: { pageIndex, pageSize, totalRecords }
   */
  @Output() pageChange = new EventEmitter<PageChangeEvent>();

  /**
   * Emitted when the user changes the page size.
   * The component auto-resets pageIndex to 0 on page size change.
   * Contains: { pageIndex: 0, pageSize, totalRecords }
   */
  @Output() pageSizeChange = new EventEmitter<PageChangeEvent>();

  // ─── Core Signals (sourced from @Inputs via ngOnChanges) ──────────────────

  readonly _pageIndex    = signal<number>(0);
  readonly _pageSize     = signal<number>(10);
  readonly _totalRecords = signal<number>(0);

  // ─── Derived Computed Signals ─────────────────────────────────────────────

  /** Total number of pages */
  readonly totalPages = computed(() =>
    this._totalRecords() <= 0 ? 0 : Math.ceil(this._totalRecords() / this._pageSize())
  );

  /** True if currently on the first page */
  readonly isFirstPage = computed(() => this._pageIndex() === 0);

  /** True if currently on the last page */
  readonly isLastPage = computed(() =>
    this.totalPages() === 0 || this._pageIndex() >= this.totalPages() - 1
  );

  /** True when all controls should be inactive */
  readonly isDisabled = computed(() => this.disabled || this.loading);

  /** Whether to hide the entire component */
  readonly shouldHide = computed(() =>
    this.hideWhenSinglePage && this.totalPages() <= 1
  );

  /** 1-based record start number for the label */
  readonly recordStart = computed(() => {
    if (this._totalRecords() === 0) return 0;
    return this._pageIndex() * this._pageSize() + 1;
  });

  /** 1-based record end number for the label */
  readonly recordEnd = computed(() =>
    Math.min((this._pageIndex() + 1) * this._pageSize(), this._totalRecords())
  );

  /** Human-readable record count label */
  readonly recordSummaryLabel = computed(() => {
    if (this._totalRecords() === 0) return 'No records';
    return `Showing ${this.recordStart()}–${this.recordEnd()} of ${this._totalRecords()} records`;
  });

  /** "Page X of Y" label */
  readonly pageIndicatorLabel = computed(() => {
    if (this.totalPages() === 0) return 'Page 0 of 0';
    return `Page ${this._pageIndex() + 1} of ${this.totalPages()}`;
  });

  /**
   * Computed array of page number items for the page number buttons.
   * Handles ellipsis when totalPages > maxVisiblePages.
   *
   * Example (maxVisiblePages=5, current=5, total=12):
   *   [1] [...] [4] [5] [6] [...] [12]
   */
  readonly pageNumberItems = computed((): PageNumberItem[] => {
    const total   = this.totalPages();
    const current = this._pageIndex();
    const max     = this.maxVisiblePages;

    if (total <= 0) return [];

    // No ellipsis needed — show all pages
    if (total <= max) {
      return Array.from({ length: total }, (_, i) => ({
        label: i + 1,
        value: i,
        isEllipsis: false,
        isActive: i === current
      }));
    }

    const items: PageNumberItem[] = [];
    const halfWindow = Math.floor((max - 2) / 2); // pages around current (excluding first/last)

    let rangeStart = Math.max(1, current - halfWindow);
    let rangeEnd   = Math.min(total - 2, current + halfWindow);

    // Adjust window to always show maxVisiblePages - 2 items (excluding first and last)
    const windowSize = max - 2;
    if (rangeEnd - rangeStart + 1 < windowSize) {
      if (rangeStart === 1) {
        rangeEnd = Math.min(total - 2, rangeStart + windowSize - 1);
      } else {
        rangeStart = Math.max(1, rangeEnd - windowSize + 1);
      }
    }

    // First page always shown
    items.push({ label: 1, value: 0, isEllipsis: false, isActive: current === 0 });

    // Left ellipsis
    if (rangeStart > 1) {
      items.push({ label: '...', value: null, isEllipsis: true, isActive: false });
    }

    // Middle range
    for (let i = rangeStart; i <= rangeEnd; i++) {
      items.push({ label: i + 1, value: i, isEllipsis: false, isActive: i === current });
    }

    // Right ellipsis
    if (rangeEnd < total - 2) {
      items.push({ label: '...', value: null, isEllipsis: true, isActive: false });
    }

    // Last page always shown
    items.push({
      label: total,
      value: total - 1,
      isEllipsis: false,
      isActive: current === total - 1
    });

    return items;
  });

  // ─── Auto-correction Effect ───────────────────────────────────────────────

  constructor() {
    // Auto-correct pageIndex when totalRecords shrinks (e.g., after filter)
    effect(() => {
      const total   = this.totalPages();
      const current = this._pageIndex();
      if (total > 0 && current >= total) {
        this.goToPage(total - 1, true);
      }
    });
  }

  // ─── ngOnChanges — sync @Inputs → signals ────────────────────────────────

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['pageIndex'])    this._pageIndex.set(this.pageIndex ?? 0);
    if (changes['pageSize'])     this._pageSize.set(this.pageSize ?? 10);
    if (changes['totalRecords']) this._totalRecords.set(this.totalRecords ?? 0);
  }

  // ─── Navigation Actions ───────────────────────────────────────────────────

  goToFirst(): void {
    if (this.isFirstPage() || this.isDisabled()) return;
    this.goToPage(0);
  }

  goToPrevious(): void {
    if (this.isFirstPage() || this.isDisabled()) return;
    this.goToPage(this._pageIndex() - 1);
  }

  goToNext(): void {
    if (this.isLastPage() || this.isDisabled()) return;
    this.goToPage(this._pageIndex() + 1);
  }

  goToLast(): void {
    if (this.isLastPage() || this.isDisabled()) return;
    this.goToPage(this.totalPages() - 1);
  }

  goToPageNumber(item: PageNumberItem): void {
    if (item.isEllipsis || item.value === null || this.isDisabled()) return;
    if (item.value === this._pageIndex()) return;
    this.goToPage(item.value);
  }

  onPageSizeChange(newSize: number): void {
    if (this.isDisabled()) return;
    this._pageSize.set(newSize);
    this._pageIndex.set(0); // reset to first page on size change
    this.pageSizeChange.emit(this.buildEvent());
  }

  // ─── Private Helpers ─────────────────────────────────────────────────────

  private goToPage(index: number, silent: boolean = false): void {
    this._pageIndex.set(index);
    if (!silent) {
      this.pageChange.emit(this.buildEvent());
    }
  }

  private buildEvent(): PageChangeEvent {
    return {
      pageIndex:    this._pageIndex(),
      pageSize:     this._pageSize(),
      totalRecords: this._totalRecords()
    };
  }
}
