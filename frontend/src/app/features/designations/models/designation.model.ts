export interface Designation {
  id: string;
  designation_code: string;
  title: string;
  department_id: string;
  level: number;
  created_at: string;
  updated_at: string;
  department_name?: string;
}

export interface CreateDesignationRequest {
  title: string;
  departmentId: string;
}

export type UpdateDesignationRequest = Partial<CreateDesignationRequest>;

export interface PaginationData {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface DesignationListResponse {
  success: boolean;
  message: string;
  data: {
    designations: Designation[];
    pagination: PaginationData;
  };
}

export interface DesignationResponse {
  success: boolean;
  message: string;
  data: Designation;
}

export interface DesignationFilters {
  search: string;
  department_id: string;
}

export interface DesignationSortState {
  active: string;
  direction: 'asc' | 'desc' | '';
}

export interface DesignationQueryParams {
  search?: string;
  department_id?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: string;
}
