import { HttpInterceptorFn, HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { AppConstants } from '../constants/app.constants';

/**
 * jwtInterceptor — Attaches the JWT Bearer token to outgoing HTTP requests.
 *
 * Reads the token directly from localStorage using the centralized TOKEN_KEY.
 *
 * WHY we do NOT inject AuthService here:
 *   AuthService depends on HttpClient to call /auth/me on startup.
 *   HttpClient uses this interceptor.
 *   If this interceptor also injected AuthService, Angular's DI system would
 *   detect a circular dependency (NG0200):
 *     AuthService → HttpClient → jwtInterceptor → AuthService
 *   Reading from localStorage directly breaks the cycle completely.
 *   Token management (get/set/remove) remains centralized in AuthService
 *   for all other parts of the application.
 *
 * Excluded endpoints (public — no token needed):
 *   /auth/login, /auth/forgot-password, /auth/reset-password
 */
export const jwtInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
) => {
  // Read token directly from localStorage or sessionStorage — no AuthService injection needed
  const token = localStorage.getItem(AppConstants.TOKEN_KEY) || sessionStorage.getItem(AppConstants.TOKEN_KEY);

  // Endpoints that should never receive the JWT token
  const excludedUrls = [
    '/auth/login',
    '/auth/forgot-password',
    '/auth/reset-password'
  ];

  const isExcluded = excludedUrls.some(url => req.url.includes(url));

  // If no token or the URL is excluded, pass the request through unchanged
  if (!token || isExcluded) {
    return next(req);
  }

  // Clone the request and attach the Authorization header
  const authenticatedRequest = req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`
    }
  });

  return next(authenticatedRequest);
};
