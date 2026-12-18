import { inject } from '@angular/core';
import { HttpInterceptorFn, HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

/**
 * jwtInterceptor — Attaches the JWT Bearer token to outgoing HTTP requests.
 *
 * Reads the token via AuthService.getToken() (centralized token access).
 * Only attaches the header if a token exists — unauthenticated requests
 * (e.g., login) are passed through unchanged.
 *
 * Registration in app.config.ts:
 *   provideHttpClient(withInterceptors([jwtInterceptor]))
 *
 * TODO: When backend is integrated, you may also want to handle token refresh
 *       logic here (e.g., using a refresh token flow on 401 responses).
 */
export const jwtInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
) => {
  const authService = inject(AuthService);
  const token = authService.getToken();

  // If no token, pass the request through unchanged (e.g., for login requests)
  if (!token) {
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

