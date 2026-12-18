/**
 * shift.models.ts
 * All TypeScript interfaces for Shift Management
 */

export type ShiftType = 'general' | 'morning' | 'evening' | 'night' | 'custom';

export type WeekDay =
  | 'monday' | 'tuesday' | 'wednesday' | 'thursday'
  | 'friday' | 'saturday' | 'sunday';

export interface Shift {
  id: string;
  companyId: string;
  branchId?: string | null;
  name: string;
  shiftType: ShiftType;
  startTime: string;          // HH:mm
  endTime: string;            // HH:mm
  breakDurationMinutes: number;
  weeklyOff: WeekDay[];
  graceTimeMinutes: number;
  overtimeEnabled: boolean;
  overtimeAfterMinutes: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  branchName?: string | null;
  companyName?: string | null;
}

export interface CreateShiftRequest {
  name: string;
  shiftType?: ShiftType;
  startTime: string;
  endTime: string;
  breakDurationMinutes?: number;
  weeklyOff?: WeekDay[];
  graceTimeMinutes?: number;
  overtimeEnabled?: boolean;
  overtimeAfterMinutes?: number;
  branchId?: string | null;
  companyId?: string;
  isActive?: boolean;
}

export interface UpdateShiftRequest extends Partial<CreateShiftRequest> {}

export interface ShiftAssignment {
  id: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  shiftId: string;
  shiftName?: string;
  startTime?: string;
  endTime?: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
  assignedBy?: string;
  createdAt?: string;
}

export interface AssignShiftRequest {
  employeeId: string;
  shiftId: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

export interface BulkAssignShiftRequest {
  employeeIds: string[];
  shiftId: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

export interface ShiftListResponse {
  success: boolean;
  message: string;
  data: {
    shifts: Shift[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface ShiftAssignmentListResponse {
  success: boolean;
  message: string;
  data: {
    assignments: ShiftAssignment[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

export interface SingleShiftResponse {
  success: boolean;
  message: string;
  data: { shift: Shift };
}

export interface SingleAssignmentResponse {
  success: boolean;
  message: string;
  data: { assignment: ShiftAssignment | null };
}
