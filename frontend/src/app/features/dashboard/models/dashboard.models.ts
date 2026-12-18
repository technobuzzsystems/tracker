export interface DashboardInfo {
  payrollMonth: string;
  lastUpdated: string;
}

export interface DashboardKpis {
  totalEmployees: number;
  presentToday: number;
  employeesOnLeave: number;
  payrollRuns: number;
  payslipsGenerated: number;
  totalPayrollCost: number;
}

export interface DashboardAlerts {
  missingSalaryStructure: number;
  pendingLeaveRequests: number;
  pendingAttendanceVerifications: number;
}

export interface DashboardAttendanceSummary {
  present: number;
  absent: number;
  leave: number;
  halfDay: number;
  percentage: number;
}

export interface DashboardPayrollSummary {
  processed: number;
  gross: number;
  deductions: number;
  net: number;
}

export interface DashboardWorkflow {
  employeeRecords: 'completed' | 'pending' | 'not_started' | 'current';
  attendanceImport: 'completed' | 'pending' | 'not_started' | 'current';
  attendanceVerification: 'completed' | 'pending' | 'not_started' | 'current';
  leaveApproval: 'completed' | 'pending' | 'not_started' | 'current';
  salaryStructure: 'completed' | 'pending' | 'not_started' | 'current';
  payrollProcessing: 'completed' | 'pending' | 'not_started' | 'current';
  payrollResults: 'completed' | 'pending' | 'not_started' | 'current';
  payslipGeneration: 'completed' | 'pending' | 'not_started' | 'current';
}

export interface DashboardSummaryData {
  info: DashboardInfo;
  kpis: DashboardKpis;
  alerts: DashboardAlerts;
  attendanceSummary: DashboardAttendanceSummary;
  payrollSummary: DashboardPayrollSummary;
  workflow: DashboardWorkflow;
}

export interface DashboardSummaryResponse {
  success: boolean;
  message: string;
  data: DashboardSummaryData;
}

export interface DashboardActivity {
  id: number;
  title: string;
  description: string;
  timestamp: string;
  icon: string;
  color: string;
}

export interface DashboardActivityResponse {
  success: boolean;
  message: string;
  data: DashboardActivity[];
}

export interface DashboardChartsData {
  attendance: {
    labels: string[];
    data: number[];
  };
  payrollCost: {
    labels: string[];
    gross: number[];
    net: number[];
  };
  departmentDistribution: {
    labels: string[];
    data: number[];
  }
}

export interface DashboardChartsResponse {
  success: boolean;
  message: string;
  data: DashboardChartsData;
}
