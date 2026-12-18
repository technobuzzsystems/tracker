export const LEAVE_CONSTANTS = {
  PAGE_SIZE_OPTIONS: [10, 20, 50, 100],
  DEFAULT_PAGE_SIZE: 10,

  LEAVE_STATUS_OPTIONS: [
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'cancelled', label: 'Cancelled' }
  ],

  LEAVE_STATUS_COLORS: {
    pending: 'warn',    // Orange
    approved: 'success', // Green
    rejected: 'danger',  // Red
    cancelled: 'disabled' // Gray
  },

  LEAVE_STATUS_ICONS: {
    pending: 'schedule',
    approved: 'check_circle',
    rejected: 'cancel',
    cancelled: 'block'
  },

  DELETE_DIALOG_CONFIG: {
    title: 'Delete Leave Request',
    icon: 'delete_forever',
    type: 'danger',
    confirmButtonLabel: 'Yes, Delete',
    confirmButtonColor: 'warn',
    dialogSize: 'medium'
  },

  FORM_VALIDATION: {
    MIN_REASON_LENGTH: 10,
    MAX_REASON_LENGTH: 500,
    MIN_DAYS: 0.5,
    MAX_DAYS: 365
  }
};
