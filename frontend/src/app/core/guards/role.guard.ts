import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { canAccessRoute, isTrackerAdminRole } from '../enums/roles.enum';

/**
 * Role-based route guard.
 * Usage: canActivate: [authGuard, roleGuard], data: { roles: ['SUPER_ADMIN', 'COMPANY_ADMIN', ...] }
 * Super Admin bypasses admin route restrictions; ESS-only routes still list EMPLOYEE explicitly.
 */
export const roleGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isAuthenticated()) {
    let loginPath = '/auth/login';
    if (state.url.startsWith('/tracker')) loginPath = '/auth/tracker-login';
    else if (state.url.startsWith('/field-tracker')) loginPath = '/auth/field-login';
    return router.createUrlTree([loginPath], {
      queryParams: { returnUrl: state.url }
    });
  }

  const allowedRoles = (route.data?.['roles'] as string[]) || [];
  if (allowedRoles.length === 0) {
    return true;
  }

  const user = authService.getCurrentUser()();
  const userRole = user?.role || (user as any)?.roleName || '';
  const hasTrackerGrant = Boolean((user as any)?.hasTrackerAdminAccess);

  // Allow delegated Tracker Admin access (granted by Tracker Admin to Branch Admin / Company Admin / Employee)
  if (state.url.startsWith('/tracker') && (isTrackerAdminRole(userRole) || hasTrackerGrant)) {
    return true;
  }

  if (canAccessRoute(userRole, allowedRoles)) {
    return true;
  }

  if (isTrackerAdminRole(userRole)) {
    return router.createUrlTree(['/tracker/dashboard']);
  }
  if ((user as any)?.isFieldTracker) {
    return router.createUrlTree(['/field-tracker']);
  }

  // Authenticated but not authorized — send to dashboard (not login)
  return router.createUrlTree(['/dashboard'], {
    queryParams: { denied: '1' }
  });
};
