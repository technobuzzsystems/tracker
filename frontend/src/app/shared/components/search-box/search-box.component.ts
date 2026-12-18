import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnInit,
  OnChanges,
  SimpleChanges,
  ViewChild,
  ElementRef,
  AfterViewInit,
  ChangeDetectionStrategy,
  inject,
  DestroyRef,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, map } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

export type SearchBoxSize = 'small' | 'medium' | 'large';
export type SearchBoxAppearance = 'outline' | 'fill';

/**
 * SearchBoxComponent
 *
 * A production-grade, debounced, accessible search input.
 * Handles all search UX internally (debounce, dedup, trim, Enter, Escape, clear).
 * The parent only responds to clean, pre-processed events.
 *
 * Uses ChangeDetectionStrategy.OnPush for optimal performance.
 * All RxJS subscriptions are cleaned up automatically via takeUntilDestroyed().
 *
 * ─── Usage Examples ─────────────────────────────────────────────────────────
 *
 * 1. Standalone event-based (Employee List):
 *    <app-search-box
 *      placeholder="Search employees by name or ID..."
 *      [debounceMs]="400"
 *      [loading]="isSearching"
 *      (search)="filterEmployees($event)" />
 *
 * 2. With min search length (Payroll):
 *    <app-search-box
 *      placeholder="Search payroll records..."
 *      [minSearchLength]="3"
 *      [loading]="isProcessing"
 *      (search)="filterPayroll($event)"
 *      (clear)="resetPayroll()" />
 *
 * 3. With search button (Reports):
 *    <app-search-box
 *      placeholder="Search reports..."
 *      [showSearchButton]="true"
 *      [autoFocus]="true"
 *      (search)="filterReports($event)" />
 *
 * 4. No debounce mode (instant search):
 *    <app-search-box
 *      placeholder="Filter by department..."
 *      [debounceMs]="0"
 *      size="small"
 *      appearance="fill"
 *      (search)="filterDepartments($event)" />
 *
 * 5. Reactive Forms integration (valueChange for two-way binding):
 *    <app-search-box
 *      [value]="searchControl.value"
 *      (valueChange)="searchControl.setValue($event)"
 *      (search)="onSearch($event)" />
 *
 * 6. Template-driven form:
 *    <app-search-box
 *      [(value)]="searchTerm"
 *      (search)="onSearch($event)" />
 *
 * 7. Programmatic focus from parent:
 *    @ViewChild(SearchBoxComponent) searchBox!: SearchBoxComponent;
 *    ngAfterViewInit() { this.searchBox.focus(); }
 *
 * 8. With projected prefix/suffix content:
 *    <app-search-box placeholder="Search attendance...">
 *      <mat-select search-prefix>...</mat-select>
 *      <button mat-icon-button search-suffix>...</button>
 *    </app-search-box>
 */
@Component({
  selector: 'app-search-box',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatTooltipModule
  ],
  templateUrl: './search-box.component.html',
  styleUrls: ['./search-box.component.scss']
})
export class SearchBoxComponent implements OnInit, OnChanges, AfterViewInit {

  private readonly destroyRef = inject(DestroyRef);

  // ─── Template Ref ─────────────────────────────────────────────────────
  @ViewChild('searchInput') searchInputRef!: ElementRef<HTMLInputElement>;

  // ─── Inputs ───────────────────────────────────────────────────────────

  /** Placeholder text for the search input */
  @Input() placeholder: string = 'Search...';

  /**
   * Initial or controlled value of the search box.
   * Changes to this input update the internal value signal.
   */
  @Input() value: string = '';

  /**
   * Debounce delay in milliseconds.
   * Set to 0 for instant (no debounce) search emission.
   * @default 300
   */
  @Input() debounceMs: number = 300;

  /**
   * Minimum number of characters required before a search is emitted.
   * When 0, all input (including empty) triggers a search.
   * @default 0
   */
  @Input() minSearchLength: number = 0;

  /** Shows the 🔍 icon on the left of the input */
  @Input() showSearchIcon: boolean = true;

  /** Shows the ✕ clear button when the input has a value */
  @Input() showClearButton: boolean = true;

  /** Shows an explicit "Search" button to the right of the input */
  @Input() showSearchButton: boolean = false;

  /** Disables the entire search box */
  @Input() disabled: boolean = false;

  /**
   * When true, shows a loading spinner in the suffix slot.
   * Hides the clear button while active.
   */
  @Input() loading: boolean = false;

  /** Controls the visual size of the form field */
  @Input() size: SearchBoxSize = 'medium';

  /** Angular Material MatFormField appearance */
  @Input() appearance: SearchBoxAppearance = 'outline';

  /** Auto-focuses the input when the component mounts */
  @Input() autoFocus: boolean = false;

  /**
   * Accessible label for the search input (read by screen readers).
   * @default 'Search'
   */
  @Input() ariaLabel: string = 'Search';

  // ─── Outputs ──────────────────────────────────────────────────────────

  /**
   * Emitted when a search should be triggered.
   * Value is already trimmed and deduplicated.
   * Respects debounceMs and minSearchLength.
   */
  @Output() search = new EventEmitter<string>();

  /**
   * Emitted when the search box is cleared (clear button or Escape).
   */
  @Output() clear = new EventEmitter<void>();

  /**
   * Emitted on every keystroke — useful for reactive/template-driven form binding.
   * Not debounced.
   */
  @Output() valueChange = new EventEmitter<string>();

  // ─── Internal State ───────────────────────────────────────────────────

  /** Internal reactive value tracked via Signal */
  readonly internalValue = signal<string>('');

  /** Tracks the last emitted search value to prevent duplicate emissions */
  private lastEmittedValue: string = '';

  /** RxJS Subject feeding the debounce pipeline */
  private readonly searchSubject$ = new Subject<string>();

  // ─── Lifecycle ────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.internalValue.set(this.value ?? '');
    this.setupSearchPipeline();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Keep internal value in sync if parent updates [value] input
    if (changes['value'] && !changes['value'].firstChange) {
      this.internalValue.set(changes['value'].currentValue ?? '');
    }
  }

  ngAfterViewInit(): void {
    if (this.autoFocus) {
      // Small timeout to allow Material form field to fully render
      setTimeout(() => this.focus(), 50);
    }
  }

  // ─── Public API ───────────────────────────────────────────────────────

  /**
   * Programmatically focuses the search input.
   * Callable from the parent via @ViewChild:
   *   this.searchBoxRef.focus();
   */
  focus(): void {
    this.searchInputRef?.nativeElement?.focus();
  }

  // ─── Handlers (called from template) ─────────────────────────────────

  onInput(value: string): void {
    this.internalValue.set(value);
    this.valueChange.emit(value);
    this.searchSubject$.next(value);
  }

  /** Enter key — immediately emit without waiting for debounce */
  onEnter(): void {
    const trimmed = this.internalValue().trim();
    if (trimmed.length >= this.minSearchLength) {
      this.emitSearch(trimmed);
    }
  }

  /** Escape key — clear the search box immediately */
  onEscape(): void {
    this.clearSearch();
  }

  /** Clear button click */
  onClear(): void {
    this.clearSearch();
  }

  /** Search button click */
  onSearchButtonClick(): void {
    const trimmed = this.internalValue().trim();
    if (trimmed.length >= this.minSearchLength) {
      this.emitSearch(trimmed);
    }
  }

  // ─── Template Helpers ─────────────────────────────────────────────────

  get hasValue(): boolean {
    return this.internalValue().length > 0;
  }

  get spinnerDiameter(): number {
    const map: Record<SearchBoxSize, number> = { small: 16, medium: 18, large: 20 };
    return map[this.size];
  }

  // ─── Private Helpers ──────────────────────────────────────────────────

  private setupSearchPipeline(): void {
    const debounce$ = this.debounceMs > 0
      ? this.searchSubject$.pipe(debounceTime(this.debounceMs))
      : this.searchSubject$.asObservable();

    debounce$.pipe(
      map(v => v.trim()),
      distinctUntilChanged(),
      filter(v => v.length >= this.minSearchLength),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(trimmed => {
      this.emitSearch(trimmed);
    });
  }

  private emitSearch(value: string): void {
    // Prevent emitting the same value twice
    if (value === this.lastEmittedValue) return;
    this.lastEmittedValue = value;
    this.search.emit(value);
  }

  private clearSearch(): void {
    this.internalValue.set('');
    this.lastEmittedValue = '';
    this.valueChange.emit('');
    this.search.emit('');
    this.clear.emit();
    // Return focus to input after clearing
    setTimeout(() => this.focus(), 0);
  }
}
