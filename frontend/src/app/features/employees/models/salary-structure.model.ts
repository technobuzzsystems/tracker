export interface SalaryStructure {
  id: string;
  employee_id: string;
  basic: number;
  hra: number;
  allowances: number;
  medicalAllowance: number;
  travelAllowance: number;
  earnings?: Record<string, number>;
  deductions?: Record<string, number>;
  fixed_gross: number;
  created_at: string;
  updated_at: string;
}

export interface AssignSalaryStructureRequest {
  basic: number;
  hra?: number;
  allowances?: number;
  medicalAllowance?: number;
  travelAllowance?: number;
  earnings?: Record<string, number>;
  deductions?: Record<string, number>;
}

export type UpdateSalaryStructureRequest = Partial<AssignSalaryStructureRequest>;

export interface SalaryStructureResponse {
  success: boolean;
  message: string;
  data: SalaryStructure;
}
