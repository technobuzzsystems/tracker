export const EMPLOYEES_CONSTANTS = {
  PAGE_SIZE_OPTIONS: [10, 25, 50, 100],
  DEFAULT_PAGE_SIZE: 10,

  EMPLOYEE_STATUS_OPTIONS: [
    { value: 'active',     label: 'Active' },
    { value: 'terminated', label: 'Terminated' },
    { value: 'on_leave',   label: 'On Leave' }
  ],

  EMPLOYMENT_TYPE_OPTIONS: [
    { value: 'full_time', label: 'Full Time' },
    { value: 'part_time', label: 'Part Time' },
    { value: 'contract',  label: 'Contract' },
    { value: 'intern',    label: 'Intern' }
  ],

  SALARY_TYPE_OPTIONS: [
    { value: 'monthly', label: 'Monthly' },
    { value: 'hourly',  label: 'Hourly' },
    { value: 'daily',   label: 'Daily' }
  ],

  GENDER_OPTIONS: [
    { value: 'male',              label: 'Male' },
    { value: 'female',            label: 'Female' },
    { value: 'other',             label: 'Other' },
    { value: 'prefer_not_to_say', label: 'Prefer Not to Say' }
  ],

  DELETE_DIALOG_CONFIG: {
    title: 'Delete Employee',
    icon: 'delete_forever',
    type: 'danger',
    confirmButtonLabel: 'Yes, Delete',
    confirmButtonColor: 'warn',
    dialogSize: 'medium'
  }
};
