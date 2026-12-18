import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
  ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDatepicker } from '@angular/material/datepicker';

import { AttendanceTimePickerComponent } from '../attendance-time-picker/attendance-time-picker.component';

import { AttendanceService } from '../../services/attendance.service';
import { EmployeeService } from '../../../employees/services/employee.service';
import { AttendanceRecord, AttendanceStatus, CreateAttendanceRequest, UpdateAttendanceRequest } from '../../models/attendance.model';
import { Employee } from '../../../employees/models/employee.model';

export interface AttendanceFormDialogData {
  attendance?: AttendanceRecord;
}

@Component({
  selector: 'app-attendance-form-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    AttendanceTimePickerComponent
  ],
  templateUrl: './attendance-form-dialog.component.html',
  styleUrls: ['./attendance-form-dialog.component.scss']
})
export class AttendanceFormDialogComponent implements OnInit {
  private fb = inject(FormBuilder);
  readonly dialogRef = inject(MatDialogRef<AttendanceFormDialogComponent>);
  public data: AttendanceFormDialogData = inject(MAT_DIALOG_DATA) || {};
  private attendanceService = inject(AttendanceService);
  private employeeService = inject(EmployeeService);
  private snackBar = inject(MatSnackBar);

  readonly isEditMode = computed(() => !!this.data.attendance);
  readonly isLoading = signal<boolean>(false);
  readonly employees = signal<Employee[]>([]);

  form!: FormGroup;

  @ViewChild('attendanceDatePicker')
  attendanceDatePicker!: MatDatepicker<Date>;

  // Store initial editable values for change detection in Edit mode
  private initialEditableValues: {
    status: string;
    checkIn: string | null;
    checkOut: string | null;
    remarks: string | null;
  } | null = null;

  readonly statuses: { value: AttendanceStatus; label: string }[] = [
    { value: 'present', label: 'Present' },
    { value: 'absent', label: 'Absent' },
    { value: 'half_day', label: 'Half Day' },
    { value: 'on_leave', label: 'On Leave' }
  ];

  ngOnInit(): void {
    this.buildForm();
    this.loadEmployees();

    if (this.isEditMode() && this.data.attendance) {
      this.populateForm(this.data.attendance);
    }
  }

  private buildForm(): void {
    this.form = this.fb.group({
      employeeId: [{ value: '', disabled: this.isEditMode() }, Validators.required],
      date: [{ value: '', disabled: this.isEditMode() }, Validators.required],
      status: ['', Validators.required],
      checkIn: ['09:00'],
      checkOut: ['17:00'],
      remarks: ['']
    });

    // Update validators based on status
    this.form.get('status')?.valueChanges.subscribe(status => {
      const checkInCtrl = this.form.get('checkIn');
      const checkOutCtrl = this.form.get('checkOut');
      if (status === 'present' || status === 'half_day') {
        checkInCtrl?.setValidators([Validators.required, Validators.pattern(/^([01]\d|2[0-3]):([0-5]\d)$/)]);
        checkOutCtrl?.setValidators([Validators.pattern(/^([01]\d|2[0-3]):([0-5]\d)$/)]);
        
        if (!checkInCtrl?.value) checkInCtrl?.setValue('09:00', { emitEvent: false });
        if (!checkOutCtrl?.value && !this.isEditMode()) checkOutCtrl?.setValue('17:00', { emitEvent: false });
      } else {
        checkInCtrl?.clearValidators();
        checkOutCtrl?.clearValidators();
        checkInCtrl?.setValue(null, { emitEvent: false });
        checkOutCtrl?.setValue(null, { emitEvent: false });
      }
      checkInCtrl?.updateValueAndValidity();
      checkOutCtrl?.updateValueAndValidity();
    });
  }

  /**
   * Normalizes backend time values from HH:mm:ss to HH:mm format.
   */
  private normalizeBackendTime(value: string | null | undefined): string | null {
    if (!value || value.trim() === '') {
      return null;
    }
    // If already HH:mm format
    if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(value)) {
      return value;
    }
    // If HH:mm:ss format, strip seconds
    if (/^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/.test(value)) {
      return value.substring(0, 5);
    }
    return null;
  }

  private populateForm(record: AttendanceRecord): void {
    // Convert YYYY-MM-DD string to Date object for MatDatepicker
    let dateObj = null;
    if (record.date) {
      const dateStr = record.date.split('T')[0];
      const [y, m, d] = dateStr.split('-');
      dateObj = new Date(Number(y), Number(m) - 1, Number(d));
    }

    // Normalize time values from HH:mm:ss to HH:mm
    const normalizedCheckIn = this.normalizeBackendTime(record.check_in);
    const normalizedCheckOut = this.normalizeBackendTime(record.check_out);

    this.form.patchValue({
      employeeId: record.employee_id,
      date: dateObj,
      status: record.status,
      checkIn: normalizedCheckIn,
      checkOut: normalizedCheckOut,
      remarks: record.remarks
    }, { emitEvent: false });

    // Store initial editable values for change detection
    this.initialEditableValues = {
      status: record.status,
      checkIn: normalizedCheckIn,
      checkOut: normalizedCheckOut,
      remarks: record.remarks || null
    };

    // Apply status-based validators after patching
    const statusCtrl = this.form.get('status');
    if (statusCtrl) {
      const checkInCtrl = this.form.get('checkIn');
      const checkOutCtrl = this.form.get('checkOut');
      if (record.status === 'present' || record.status === 'half_day') {
        checkInCtrl?.setValidators([Validators.required, Validators.pattern(/^([01]\d|2[0-3]):([0-5]\d)$/)]);
        checkOutCtrl?.setValidators([Validators.pattern(/^([01]\d|2[0-3]):([0-5]\d)$/)]);
        
        if (!checkInCtrl?.value) checkInCtrl?.setValue('09:00', { emitEvent: false });
        if (!checkOutCtrl?.value) checkOutCtrl?.setValue('17:00', { emitEvent: false });
      } else {
        checkInCtrl?.clearValidators();
        checkOutCtrl?.clearValidators();
      }
      checkInCtrl?.updateValueAndValidity();
      checkOutCtrl?.updateValueAndValidity();
    }

    // Mark form as pristine after initialization
    this.form.markAsPristine();
  }

  private loadEmployees(): void {
    this.employeeService.getAll({ status: 'active', limit: 1000 }).subscribe({
      next: (res) => {
        if (res.success) {
          this.employees.set(res.data.employees || []);
        }
      },
      error: () => {
        this.snackBar.open('Failed to load active employees.', 'OK', { duration: 3000 });
      }
    });
  }

  private formatYMD(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /**
   * Opens the attendance date picker programmatically.
   * Only opens in Create mode; date is immutable in Edit mode.
   */
  openAttendanceDatePicker(): void {
    if (!this.isEditMode() && this.attendanceDatePicker) {
      this.attendanceDatePicker.open();
    }
  }

  /**
   * Checks if editable fields have changed in Edit mode.
   * Compares current values against the initial snapshot.
   */
  hasEditableChanges(): boolean {
    if (!this.isEditMode() || !this.initialEditableValues) {
      return true;
    }

    const currentValues = {
      status: this.form.get('status')?.value,
      checkIn: this.form.get('checkIn')?.value,
      checkOut: this.form.get('checkOut')?.value,
      remarks: this.form.get('remarks')?.value || null
    };

    return (
      currentValues.status !== this.initialEditableValues.status ||
      currentValues.checkIn !== this.initialEditableValues.checkIn ||
      currentValues.checkOut !== this.initialEditableValues.checkOut ||
      currentValues.remarks !== this.initialEditableValues.remarks
    );
  }

  onSubmit(): void {
    // Clear any stale custom errors before checking
    if (this.form.get('checkOut')?.hasError('invalidTimeRange')) {
      this.form.get('checkOut')?.setErrors(null);
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const val = this.form.getRawValue();

    // Allow saving whenever user clicks Save Changes (even if they adjusted Check Out from null -> 17:00)
    if (val.checkIn && val.checkOut && (val.status === 'present' || val.status === 'half_day')) {
      if (val.checkOut <= val.checkIn) {
        this.snackBar.open('Check Out time must be after Check In time (check AM / PM selection).', 'OK', {
          duration: 4500,
          panelClass: ['snack-error']
        });
        return;
      }
    }

    this.isLoading.set(true);

    if (this.isEditMode() && this.data.attendance) {
      const payload: UpdateAttendanceRequest = {
        status: val.status,
        checkIn: val.checkIn || null,
        checkOut: val.checkOut || null,
        remarks: val.remarks || null
      };

      this.attendanceService.updateAttendance(this.data.attendance.id, payload).subscribe({
        next: () => {
          this.snackBar.open('Attendance record updated successfully.', 'OK', { duration: 3000, panelClass: ['snack-success'] });
          this.dialogRef.close({ action: 'updated', changed: true });
        },
        error: (err) => {
          this.isLoading.set(false);
          // Only show error if not handled by interceptor, but usually snackbars from dialog are good for 409 etc.
          if (err.status === 409) {
             this.snackBar.open('Attendance record already exists.', 'OK', { duration: 5000, panelClass: ['snack-error'] });
          }
        }
      });
    } else {
      const payload: CreateAttendanceRequest = {
        employeeId: val.employeeId,
        date: this.formatYMD(val.date),
        status: val.status,
        checkIn: val.checkIn || null,
        checkOut: val.checkOut || null,
        remarks: val.remarks || null
      };

      this.attendanceService.createAttendance(payload).subscribe({
        next: () => {
          this.snackBar.open('Attendance record created successfully.', 'OK', { duration: 3000, panelClass: ['snack-success'] });
          this.dialogRef.close({ action: 'created', changed: true });
        },
        error: (err) => {
          this.isLoading.set(false);
          if (err.status === 409) {
             this.snackBar.open('Attendance record already exists for this employee on this date.', 'OK', { duration: 5000, panelClass: ['snack-error'] });
          }
        }
      });
    }
  }
}
