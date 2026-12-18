export interface NavigationItem {
  id: string;
  label: string;
  icon?: string;
  route?: string;
  children?: NavigationItem[];
  allowedRoles?: string[];
  badge?: {
    text: string;
    color: 'primary' | 'accent' | 'warn';
  };
  visible?: boolean | (() => boolean);
  disabled?: boolean | (() => boolean);
  /**
   * Tracks whether a submenu group is expanded.
   * Owned by the sidebar's UI state — independent of the
   * sidebar collapsed/expanded state. Persisted per session.
   */
  isExpanded?: boolean;
}

