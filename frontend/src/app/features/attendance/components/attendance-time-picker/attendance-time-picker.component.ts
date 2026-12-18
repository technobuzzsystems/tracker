import {
  Component,
  forwardRef,
  inject,
  input,
  output,
  ChangeDetectionStrategy,
  OnInit,
  OnDestroy
} from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule
} from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';

export interface TimePickerValue {
  hour: string;
  minute: string;
  period: 'AM' | 'PM';
}

@Component({
  selector: 'app-attendance-time-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatSelectModule,
    MatIconModule
  ],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AttendanceTimePickerComponent),
      multi: true
    }
  ],
  templateUrl: './attendance-time-picker.component.html',
  styleUrls: ['./attendance-time-picker.component.scss']
})
export class AttendanceTimePickerComponent implements ControlValueAccessor, OnInit, OnDestroy {
  private fb = inject(FormBuilder);

  readonly label = input<string>('Time');
  readonly disabled = input<boolean>(false);
  readonly required = input<boolean>(false);

  readonly valueChange = output<string>();

  form!: FormGroup;

  readonly hours = Array.from({ length: 12 }, (_, i) => 
    String(i + 1).padStart(2, '0')
  );

  readonly minutes = Array.from({ length: 60 }, (_, i) => 
    String(i).padStart(2, '0')
  );

  readonly periods: ('AM' | 'PM')[] = ['AM', 'PM'];

  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  ngOnInit(): void {
    this.buildForm();
    this.setupValueChanges();
  }

  ngOnDestroy(): void {
    // Cleanup if needed
  }

  private buildForm(): void {
    this.form = this.fb.group({
      hour: ['09'],
      minute: ['00'],
      period: ['AM']
    });
  }

  private setupValueChanges(): void {
    this.form.valueChanges.subscribe(() => {
      if (this.form.valid) {
        const value = this.convert12HourTo24Hour(
          this.form.value.hour,
          this.form.value.minute,
          this.form.value.period
        );
        this.onChange(value);
        this.valueChange.emit(value);
      }
    });
  }

  // ─── ControlValueAccessor Implementation ────────────────────────────────

  writeValue(value: string | null): void {
    const normalized = this.normalizeBackendTime(value);
    if (normalized) {
      const { hour, minute, period } = this.convert24HourTo12Hour(normalized);
      this.form.patchValue({ hour, minute, period }, { emitEvent: false });
    } else {
      this.form.patchValue({ hour: '09', minute: '00', period: 'AM' }, { emitEvent: false });
    }
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    if (isDisabled) {
      this.form.disable();
    } else {
      this.form.enable();
    }
  }

  // ─── Time Conversion Helpers ─────────────────────────────────────────────

  /**
   * Normalizes backend time values to canonical HH:mm format.
   * Handles: null, undefined, empty string, HH:mm, HH:mm:ss
   */
  normalizeBackendTime(value: string | null | undefined): string | null {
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

  /**
   * Converts 24-hour HH:mm to 12-hour format with AM/PM.
   * Input: "09:00" -> Output: { hour: "09", minute: "00", period: "AM" }
   * Input: "18:00" -> Output: { hour: "06", minute: "00", period: "PM" }
   * Input: "00:15" -> Output: { hour: "12", minute: "15", period: "AM" }
   * Input: "12:00" -> Output: { hour: "12", minute: "00", period: "PM" }
   */
  convert24HourTo12Hour(value: string): TimePickerValue {
    const [hours24, minutes] = value.split(':').map(Number);
    
    let period: 'AM' | 'PM' = 'AM';
    let hours12: number;

    if (hours24 === 0) {
      hours12 = 12;
      period = 'AM';
    } else if (hours24 < 12) {
      hours12 = hours24;
      period = 'AM';
    } else if (hours24 === 12) {
      hours12 = 12;
      period = 'PM';
    } else {
      hours12 = hours24 - 12;
      period = 'PM';
    }

    return {
      hour: String(hours12).padStart(2, '0'),
      minute: String(minutes).padStart(2, '0'),
      period
    };
  }

  /**
   * Converts 12-hour format to canonical 24-hour HH:mm.
   * Input: hour="09", minute="00", period="AM" -> Output: "09:00"
   * Input: hour="06", minute="00", period="PM" -> Output: "18:00"
   * Input: hour="12", minute="00", period="AM" -> Output: "00:00"
   * Input: hour="12", minute="00", period="PM" -> Output: "12:00"
   */
  convert12HourTo24Hour(hour: string, minute: string, period: 'AM' | 'PM'): string {
    const hours12 = parseInt(hour, 10);
    const minutes = parseInt(minute, 10);

    let hours24: number;

    if (period === 'AM') {
      hours24 = hours12 === 12 ? 0 : hours12;
    } else {
      hours24 = hours12 === 12 ? 12 : hours12 + 12;
    }

    return `${String(hours24).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  onTouchedHandler(): void {
    this.onTouched();
  }

  setPeriod(period: 'AM' | 'PM'): void {
    if (this.form.disabled) return;
    this.form.get('period')?.setValue(period);
    this.form.markAsDirty();
    this.onTouched();
  }
}
