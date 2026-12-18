export interface Role {
  id: string;
  name: string;
}

export interface Department {
  id: string;
  name: string;
  department_code?: string;
}

export interface Designation {
  id: string;
  title: string;
  department_id?: string;
}

export interface OrganizationLookupsResponse<T> {
  success: boolean;
  message: string;
  data: T[];
}
