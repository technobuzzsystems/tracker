import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * AuthGuard — Protects routes that require an authenticated session.
 *
 * Because provideAppInitializer in app.config.ts runs initializeAuth() to
 * completion before Angular activates any route, by the time this guard
 * executes the session has already been restored (or determined to be absent).
 *
 * Therefore a simple synchronous isAuthenticated() check is safe here.
 * No need to wait for an async signal — the initialization race condition
 * is eliminated at the application bootstrap level.
 */
export const authGuard: CanActivateFn = (route, state) => {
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
