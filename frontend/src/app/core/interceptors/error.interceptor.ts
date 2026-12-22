import { inject } from '@angular/core';
import {
  HttpInterceptorFn,
  HttpRequest,
  HttpHandlerFn,
  HttpErrorResponse
} from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * errorInterceptor — Global HTTP error handler.
 *
 * Catches HTTP error responses and handles them centrally:
 *  - 401 Unauthorized: Clears the session and redirects to login.
 *  - 403 Forbidden:    Redirects to an "Access Denied" page.
 *  - 500 Server Error: Logs the error (placeholder for a toast/notification service).
 *
 * Registration in app.config.ts:
 *   provideHttpClient(withInterceptors([errorInterceptor]))
 *
 * NOTE: Register errorInterceptor AFTER jwtInterceptor in the providers array
 *       so it can catch errors from all outgoing requests.
 *
 * TODO: Replace console.error calls with a real NotificationService (e.g., Material Snackbar).
 */
export const errorInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // Skip global 401 logout for session-restore and face/login verification endpoints
      // (a failed face scan or wrong credential must show an error, NOT force-logout an active user!)
      const skipLogout401 =
        req.url.includes('/auth/me') ||
        req.url.includes('/punch-in-track') ||
        req.url.includes('/field-login') ||
        req.url.includes('/field-logout') ||
        req.url.includes('/face-enrollments') ||
        req.url.includes('/face-attendance') ||
        req.url.includes('/supervisor/scan-') ||
        req.url.includes('/face-log');

      switch (error.status) {
        case 401:
          if (!skipLogout401) {
            console.warn('[ErrorInterceptor] 401 Unauthorized — clearing local session only.');
            authService.clearLocalSessionOnly();
          }
          break;

        case 403:
          // Do not force-redirect to /dashboard?denied=1 on 403 API errors.
          // If another tab switched accounts, re-sync the current user profile from the active token.
          if (!req.url.includes('/face-attendance') && !req.url.includes('/ess/attendance') && !req.url.includes('/work-locations') && !req.url.includes('/auth/me')) {
            console.warn('[ErrorInterceptor] 403 Forbidden — refreshing user session state.');
            authService.initializeAuth();
          }
          break;

        case 500:
          // Internal server error — log for debugging, surface to user via notification
          // TODO: Replace with NotificationService.showError('An unexpected server error occurred.')
          console.error('[ErrorInterceptor] 500 Internal Server Error:', error.message);
          break;

        default:
          // Catch-all for other HTTP errors (e.g., 404, 422, 503)
          console.error(`[ErrorInterceptor] HTTP ${error.status} Error:`, error.message);
          break;
      }

      // Re-throw the error so individual components/services can handle it if needed
      return throwError(() => error);
    })
  );
};

