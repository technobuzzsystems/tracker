export interface Department {
  id: string;
  department_code: string;
  name: string;
  description?: string;
  manager_id?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateDepartmentRequest {
  name: string;
  description?: string | null;
  companyId?: string | null;
}

export interface UpdateDepartmentRequest {
  name?: string;
  description?: string | null;
}

export interface PaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DepartmentListResponse {
  success: boolean;
  message: string;
  data: {
    departments: Department[];
    pagination: PaginationData;
  };
}

export interface DepartmentResponse {
  success: boolean;
  message: string;
  data: Department;
}

export interface DepartmentFilters {
  search: string;
}

export interface DepartmentSortState {
  active: string;
  direction: 'asc' | 'desc' | '';
}

export interface DepartmentQueryParams {
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: string;
}
