import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  ChangeDetectionStrategy,
  ViewChild,
  TemplateRef,
  AfterViewInit,
  signal,
  computed,
  effect
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatTableModule, MatTableDataSource } from '@angular/material/table';
import { MatSortModule, MatSort, Sort } from '@angular/material/sort';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatRadioModule } from '@angular/material/radio';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SelectionModel } from '@angular/cdk/collections';
import { animate, state, style, transition, trigger } from '@angular/animations';

import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { LoadingSpinnerComponent } from '../loading-spinner/loading-spinner.component';

// ─── Interfaces ─────────────────────────────────────────────────────────────

export interface DataTableColumn<T> {
  key: string;                            // Object property, nested path (e.g. 'dept.name'), or custom key
  label: string;                          // Column header text
  type?: 'text' | 'number' | 'date' | 'currency' | 'boolean' | 'custom';
  sortable?: boolean;                     // Default false
  align?: 'left' | 'center' | 'right';    // Default left
  width?: string;                         // e.g., '150px'
  hidden?: boolean;                       // Dynamically hide column
  sticky?: boolean;                       // Sticky column
  template?: TemplateRef<any>;            // Custom cell rendering
  valueGetter?: (row: T) => any;          // Custom value resolution
}

export interface DataTableRowAction<T> {
  id: string;
  icon: string;
  label: string;
  color?: 'primary' | 'accent' | 'warn';
  disabled?: (row: T) => boolean;
  visible?: (row: T) => boolean;
}

export interface DataTableSelectionChangeEvent<T> {
  selectedRows: T[];
  selectedIds: any[];
}

export interface DataTableActionEvent<T> {
  actionId: string;
  row: T;
}

/**
 * DataTableComponent<T>
 *
 * An enterprise-grade, highly generic data table wrapper around Angular Material Table.
 * Supports client/server side data, selection (single/multi), actions, row expansion,
 * nested property paths, and responsive mobile cards.
 *
 * ─── Usage Examples ─────────────────────────────────────────────────────────
 *
 * 1. Employee List (Multi-Select, Actions, Sort)
 *    <app-data-table
 *      [data]="employees"
 *      [columns]="empColumns"
 *      [actions]="empActions"
 *      selectionMode="multiple"
 *      rowIdKey="id"
 *      (selectionChange)="onSelection($event)"
 *      (actionClick)="onAction($event)" />
 *
 * 2. Department List (Simple, Client Sort)
 *    <app-data-table
 *      [data]="departments"
 *      [columns]="deptColumns"
 *      [clientSideSorting]="true" />
 *
 * 3. Attendance (Row Expansion, Nested Paths)
 *    <app-data-table
 *      [data]="attendanceLogs"
 *      [columns]="[
 *        { key: 'date', label: 'Date', type: 'date' },
 *        { key: 'employee.name', label: 'Name' } // Nested path
 *      ]"
 *      [expandableTemplate]="detailsTemplate" />
 *
 * 4. Payroll (Single Select, Sticky Action Column)
 *    <app-data-table
 *      [data]="payrollRecords"
 *      [columns]="payColumns"
 *      selectionMode="single"
 *      [stickyActions]="true" />
 *
 * 5. Reports (Custom TemplateRef Cell)
 *    <app-data-table [data]="reports" [columns]="repColumns">
 *      <ng-template #statusTemplate let-row>
 *        <span class="badge">{{ row.status }}</span>
 *      </ng-template>
 *    </app-data-table>
 */
@Component({
  selector: 'app-data-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatTableModule,
    MatSortModule,
    MatCheckboxModule,
    MatRadioModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    EmptyStateComponent,
    LoadingSpinnerComponent
  ],
  templateUrl: './data-table.component.html',
  styleUrls: ['./data-table.component.scss'],
  animations: [
    trigger('detailExpand', [
      state('collapsed, void', style({ height: '0px', minHeight: '0' })),
      state('expanded', style({ height: '*' })),
      transition('expanded <=> collapsed', animate('225ms cubic-bezier(0.4, 0.0, 0.2, 1)')),
    ]),
  ]
})
export class DataTableComponent<T> implements OnChanges, AfterViewInit {

  // ─── Inputs ─────────────────────────────────────────────────────────────

  @Input() data: T[] = [];
  @Input() columns: DataTableColumn<T>[] = [];
  @Input() actions: DataTableRowAction<T>[] = [];

  /** Unique identifier key for rows (required for persisting selection) @default 'id' */
  @Input() rowIdKey: Extract<keyof T, string> | string = 'id';

  @Input() loading: boolean = false;
  @Input() selectionMode: 'none' | 'single' | 'multiple' = 'none';
  @Input() showIndex: boolean = false;
  @Input() stickyHeader: boolean = true;
  @Input() stickyActions: boolean = false;
  @Input() responsive: boolean = true;
  @Input() clientSideSorting: boolean = false;

  /** Default sort configuration */
  @Input() defaultSort?: { active: string; direction: 'asc' | 'desc' };

  /** Optional callback to highlight a row dynamically */
  @Input() rowHighlightFn?: (row: T) => boolean;

  /** If true, collapses actions into a MatMenu instead of inline buttons */
  @Input() useActionsMenu: boolean = false;

  /** TemplateRef for expandable rows */
  @Input() expandableTemplate?: TemplateRef<{ $implicit: T }>;

  // ─── Outputs ────────────────────────────────────────────────────────────

  @Output() rowClick = new EventEmitter<T>();
  @Output() selectionChange = new EventEmitter<DataTableSelectionChangeEvent<T>>();
  @Output() sortChange = new EventEmitter<Sort>();
  @Output() actionClick = new EventEmitter<DataTableActionEvent<T>>();

  // ─── Internal State ─────────────────────────────────────────────────────

  @ViewChild(MatSort) matSort!: MatSort;

  readonly dataSource = new MatTableDataSource<T>([]);
  readonly selection = new SelectionModel<T>(true, []);

  readonly expandedElement = signal<T | null>(null);
  readonly internalData = signal<T[]>([]);
  readonly internalColumns = signal<DataTableColumn<T>[]>([]);

  // ─── Computed Signals ───────────────────────────────────────────────────

  readonly visibleColumns = computed(() =>
    this.internalColumns().filter(col => !col.hidden)
  );

  readonly displayedColumnKeys = computed(() => {
    const keys: string[] = [];
    if (this.selectionMode !== 'none') keys.push('select');
    if (this.showIndex) keys.push('index');
    keys.push(...this.visibleColumns().map(c => c.key));
    if (this.actions && this.actions.length > 0) keys.push('actions');
    return keys;
  });

  readonly hasData = computed(() => this.internalData().length > 0);

  constructor() {
    // Sync selection changes to Output
    this.selection.changed.subscribe(() => {
      const selectedRows = this.selection.selected;
      const selectedIds = selectedRows.map(r => this.getNestedValue(r, this.rowIdKey));
      this.selectionChange.emit({ selectedRows, selectedIds });
    });
  }

  // ─── Lifecycle ──────────────────────────────────────────────────────────

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['data']) {
      this.internalData.set(this.data || []);
      this.dataSource.data = this.internalData();
      this.restoreSelection(); // Maintain selection across data updates
    }
    if (changes['columns']) {
      this.internalColumns.set(this.columns || []);
    }
  }

  ngAfterViewInit(): void {
    if (this.clientSideSorting) {
      this.dataSource.sort = this.matSort;
      // Setup custom sorting for nested paths
      this.dataSource.sortingDataAccessor = (item: T, property: string) => {
        const col = this.internalColumns().find(c => c.key === property);
        if (col && col.valueGetter) return col.valueGetter(item);
        return this.getNestedValue(item, property);
      };
    }
  }

  // ─── Public API (Export Readiness) ──────────────────────────────────────

  /**
   * Returns the dataset currently displayed in the table (after client-side sort/filter).
   * Useful for exporting exactly what the user sees to CSV/Excel.
   */
  getDisplayedData(): T[] {
    return this.dataSource.filteredData;
  }

  // ─── Helpers ────────────────────────────────────────────────────────────

  resolveCellValue(row: T, col: DataTableColumn<T>): any {
    if (col.valueGetter) {
      return col.valueGetter(row);
    }
    return this.getNestedValue(row, col.key);
  }

  /** Safely resolves nested object paths (e.g., 'department.manager.name') */
  getNestedValue(obj: any, path: string): any {
    if (!obj || !path) return undefined;
    const parts = path.split('.');
    let result = obj;
    for (const part of parts) {
      if (result === null || result === undefined) return undefined;
      result = result[part];
    }
    return result;
  }

  // ─── Actions & Events ───────────────────────────────────────────────────

  onRowClick(row: T): void {
    this.rowClick.emit(row);
  }

  onAction(event: MouseEvent, actionId: string, row: T): void {
    event.stopPropagation();
    this.actionClick.emit({ actionId, row });
  }

  onSortChange(sort: Sort): void {
    if (!this.clientSideSorting) {
      this.sortChange.emit(sort);
    }
  }

  toggleRowExpansion(row: T, event: MouseEvent): void {
    if (this.expandableTemplate) {
      event.stopPropagation();
      this.expandedElement.set(this.expandedElement() === row ? null : row);
    }
  }

  // ─── Selection Logic ────────────────────────────────────────────────────

  isAllSelected(): boolean {
    const numSelected = this.selection.selected.length;
    const numRows = this.dataSource.data.length;
    return numSelected === numRows && numRows > 0;
  }

  masterToggle(): void {
    if (this.isAllSelected()) {
      this.selection.clear();
      return;
    }
    this.selection.select(...this.dataSource.data);
  }

  toggleSelection(row: T): void {
    if (this.selectionMode === 'single') {
      this.selection.clear();
    }
    this.selection.toggle(row);
  }

  private restoreSelection(): void {
    if (this.selection.isEmpty() || !this.rowIdKey) return;
    
    // Find previously selected IDs
    const selectedIds = new Set(
      this.selection.selected.map(r => this.getNestedValue(r, this.rowIdKey as string))
    );
    
    // Find matching rows in new dataset
    const newSelection = this.dataSource.data.filter(r => 
      selectedIds.has(this.getNestedValue(r, this.rowIdKey as string))
    );
    
    this.selection.clear();
    if (newSelection.length > 0) {
      this.selection.select(...newSelection);
    }
  }

  // ─── Template Utilities ─────────────────────────────────────────────────

  getRowTrackByFn() {
    return (index: number, item: T) => {
      if (this.rowIdKey) {
        const id = this.getNestedValue(item, this.rowIdKey as string);
        if (id !== undefined) return id;
      }
      return index;
    };
  }

  getColTrackByFn() {
    return (index: number, col: DataTableColumn<T>) => {
      return col.key;
    };
  }

  isActionVisible(action: DataTableRowAction<T>, row: T): boolean {
    return action.visible ? action.visible(row) : true;
  }

  isActionDisabled(action: DataTableRowAction<T>, row: T): boolean {
    return action.disabled ? action.disabled(row) : false;
  }
}
