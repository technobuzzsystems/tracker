export type EmployeeStatus = 'active' | 'terminated' | 'on_leave';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern';
export type SalaryType = 'monthly' | 'hourly' | 'daily';
export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export interface Employee {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  department_id: string;
  department_name: string;
  designation_id: string;
  designation_name: string;
  role_id: string;
  role_name: string;
  email: string;
  contactNumber?: string;
  dateOfBirth?: string;
  gender?: Gender;
  hireDate?: string;
  joiningDate?: string;
  reportingManagerId?: string | null;
  employmentType: EmploymentType;
  salaryType: SalaryType;
  baseSalary?: number;
  status: EmployeeStatus;
  address?: string;
  bank_account_number?: string;
  bank_ifsc?: string;
  bank_name?: string;
  pan_number?: string;
  aadhaar_number?: string;
  pf_number?: string;
  esi_number?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateEmployeeRequest {
  firstName: string;
  lastName: string;
  email: string;
  employeeCode?: string;
  departmentId: string;
  designationId: string;
  roleId: string;
  companyId?: string;
  branchId?: string;
  reportingManagerId?: string | null;
  contactNumber?: string;
  dateOfBirth?: string;
  hireDate?: string;
  joiningDate?: string;
  gender?: Gender;
  employmentType: EmploymentType;
  salaryType: SalaryType;
  baseSalary: number;
  status: EmployeeStatus;
  address?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankName?: string;
  panNumber?: string;
  aadhaarNumber?: string;
  pfNumber?: string;
  esiNumber?: string;
}

export type UpdateEmployeeRequest = Partial<CreateEmployeeRequest>;

export interface PaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EmployeeListResponse {
  success: boolean;
  message: string;
  data: {
    employees: Employee[];
    pagination: PaginationData;
  };
}

export interface EmployeeResponse {
  success: boolean;
  message: string;
  data: Employee;
}

export interface EmployeeFilters {
  search: string;
  departmentId: string;
  status: EmployeeStatus | '';
  employmentType: EmploymentType | '';
}

export interface EmployeeSortState {
  active: string;
  direction: 'asc' | 'desc' | '';
}

export interface EmployeeQueryParams {
  search?: string;
  departmentId?: string;
  status?: string;
  employmentType?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: string;
}
