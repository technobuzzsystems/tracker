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
      switch (error.status) {
        case 401:
          // Token is invalid or expired — clear session and redirect to login
          // TODO: Show a "Session expired" toast notification
          console.warn('[ErrorInterceptor] 401 Unauthorized — clearing session and redirecting to login.');
          authService.logout();
          router.navigate(['/auth/login']);
          break;

        case 403:
          // User is authenticated but lacks the required role/permission
          // TODO: Navigate to a dedicated /access-denied page once created
          console.warn('[ErrorInterceptor] 403 Forbidden — insufficient permissions.');
          router.navigate(['/auth/login']);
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

