/**
 * auth.models.ts
 *
 * All authentication-related interfaces for the Payroll Management System.
 *
 * Design principles:
 *  - Request models are separate from response models.
 *  - AuthenticatedUser is the canonical user type across the entire app.
 *  - Backend raw responses are mapped before being stored/emitted.
 *  - Sensitive fields (passwords) are never stored beyond the request lifetime.
 *
 * Future-readiness:
 *  - MfaChallenge / MfaVerifyRequest stubs are ready for MFA integration.
 *  - SocialProvider enum supports Google, Microsoft, SSO.
 *  - PasswordChangeRequest is ready for the Change Password feature.
 */

// ─── Request Models ──────────────────────────────────────────────────────────

export interface LoginRequest {
  email: string;
  password: string;    // Never logged, never stored after request completes
  rememberMe?: boolean;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
  confirmPassword: string;
}

export interface PasswordChangeRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

// ─── Response / Domain Models ─────────────────────────────────────────────────

/**
 * The canonical authenticated user shape used across the entire application.
 * Extends (and replaces) the minimal User model in core/models/user.model.ts.
 */
export interface AuthenticatedUser {
  id: string | number;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  avatar?: string;
  employee_id?: string;
  company_id?: string;
  /** Display convenience — derived from firstName + lastName */
  get fullName(): string;
}

export type UserRole = 'admin' | 'hr' | 'manager' | 'employee' | 'Employee' | 'SUPER_ADMIN' | 'COMPANY_ADMIN' | 'BRANCH_ADMIN' | string;

export interface LoginResponse {
  success: boolean;
  message: string;
  data: {
    token: string;
    user: Omit<AuthenticatedUser, 'fullName'>;
  };
}

export interface UserProfileResponse {
  success: boolean;
  message: string;
  data: Omit<AuthenticatedUser, 'fullName'>;
}

// ─── Error Models ─────────────────────────────────────────────────────────────

/**
 * Separates raw backend error messages from UI-friendly messages.
 * AuthService maps HttpErrorResponse → AuthError before surfacing to components.
 */
export interface AuthError {
  /** Technical error for future logging (never displayed in UI) */
  technical: string;
  /** Human-readable message safe to display in the UI */
  userFriendly: string;
  /** HTTP status code (for conditional UI behavior) */
  statusCode: number;
}

// ─── Future MFA Stubs (Phase N) ───────────────────────────────────────────────

/** Placeholder — backend sends this when MFA is required after login */
export interface MfaChallenge {
  sessionToken: string;
  method: 'totp' | 'sms' | 'email';
}

export interface MfaVerifyRequest {
  sessionToken: string;
  code: string;
}

// ─── Future Social/SSO Stubs (Phase N) ────────────────────────────────────────

export type SocialProvider = 'google' | 'microsoft' | 'sso';

export interface SocialLoginRequest {
  provider: SocialProvider;
  idToken: string;
}
