import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * AuthGuard — Protects routes that require an authenticated session.
 *
 * Checks for a valid JWT token using AuthService.getToken().
 * If no token is found, the user is redirected to the login page.
 *
 * Usage in routes:
 *   { path: 'dashboard', canActivate: [authGuard], component: ... }
 *
 * TODO: When backend is integrated, consider validating token expiry here
 *       by calling an auth/verify endpoint instead of just checking token existence.
 */
export const authGuard: CanActivateFn = (route, state): boolean | UrlTree => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  // Redirect to login, preserving the attempted URL for post-login redirect
  return router.createUrlTree(['/auth/login'], {
    queryParams: { returnUrl: state.url }
  });
};

