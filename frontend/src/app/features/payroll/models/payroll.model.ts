export type PayrollRunStatus = 'draft' | 'processing' | 'processed' | 'finalized' | 'failed';

export interface PayrollRun {
  id: string;
  payMonth?: number;
  pay_month?: number;
  payYear?: number;
  pay_year?: number;
  status: PayrollRunStatus;
  totalEmployees?: number;
  total_employees?: number;
  totalGross?: number;
  total_gross?: number;
  totalDeductions?: number;
  total_deductions?: number;
  totalNet?: number;
  total_net?: number;
  createdAt?: string;
  created_at?: string;
  updatedAt?: string;
  updated_at?: string;
}

export interface CreatePayrollRunRequest {
  payMonth: number;
  payYear: number;
}

export type UpdatePayrollRunRequest = Partial<CreatePayrollRunRequest>;

export interface PayrollRunResponse {
  success: boolean;
  message: string;
  data: PayrollRun;
}

export interface PayrollRunListResponse {
  success: boolean;
  message: string;
  data: {
    payroll_runs: PayrollRun[];
    pagination: any;
  };
}

export interface SkippedEmployee {
  employeeId?: string;
  employeeCode?: string;
  employeeName?: string;
  reason: string;
}

export interface ProcessPayrollResponseData {
  payrollRun: PayrollRun;
  processedEmployees: number;
  skippedEmployees: SkippedEmployee[];
}

export interface ProcessPayrollResponse {
  success: boolean;
  message: string;
  data: ProcessPayrollResponseData;
}

export interface Payslip {
  payslipId: string;
  payrollRunId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  firstName?: string;
  lastName?: string;
  department: string | null;
  designation: string | null;
  salaryType?: string;
  workingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  lopDays: number;
  payableDays: number;
  basic: number;
  fixedGross: number;
  earnedBasic: number;
  earnedHra: number;
  earnedAllowances: number;
  earnedMedical: number;
  earnedTravel: number;
  overtimeHours: number;
  overtimePay: number;
  grossSalary: number;
  pf: number;
  esi: number;
  professionalTax: number;
  lopDeduction: number;
  totalDeductions: number;
  netSalary: number;
  status: string;
  generatedAt?: string;
  createdAt?: string;
}

export interface PayrollResultsResponse {
  success: boolean;
  message: string;
  data: {
    run: PayrollRun;
    payslips: Payslip[];
  };
}

export interface PayslipDetailsResponse {
  company: {
    name: string | null;
    address?: string | null;
    email: string | null;
    phone: string | null;
    currency: string;
    payrollCycle: string | null;
  };
  employee: {
    employeeId: string;
    employeeCode: string;
    firstName: string;
    lastName: string;
    fullName: string;
    department: string | null;
    designation: string | null;
    salaryType: string;
  };
  period: {
    payMonth: number;
    payYear: number;
    periodStart: string;
    periodEnd: string;
    payrollRunId: string;
    payrollRunStatus: string;
  };
  attendance: {
    workingDays: number;
    presentDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    halfDays?: number;
    lopDays: number;
    payableDays: number;
    overtimeHours: number;
  };
  earnings: {
    basic: number;
    fixedHra?: number | null;
    fixedAllowances?: number | null;
    fixedMedical?: number;
    fixedTravel?: number;
    hra: number | null;
    allowances: number | null;
    fixedGross: number | null;
    earnedBasic: number | null;
    earnedHra: number | null;
    earnedAllowances: number | null;
    earnedMedical: number;
    earnedTravel: number;
    overtimeHours: number;
    overtimeRate: number;
    overtimePay: number;
    grossSalary: number;
    dynamicEarnings?: Record<string, number>;
    dynamicEarningsResolved?: {id: string, name: string, amount: number}[];
  };
  deductions: {
    pf: number | null;
    esi: number | null;
    professionalTax: number | null;
    tds?: number | null;
    lopDeduction: number;
    totalDeductions: number;
    dynamicDeductions?: Record<string, number>;
    dynamicDeductionsResolved?: {id: string, name: string, amount: number}[];
  };
  netSalary: number;
  amountInWords?: string;
  payslip: {
    payslipId: string;
    status: string;
    generatedAt: string;
    createdAt: string;
  };
}
