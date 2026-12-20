import { Injectable, signal, Signal, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, tap, throwError, firstValueFrom } from 'rxjs';

import { AppConstants } from '../constants/app.constants';
import { environment } from '../../../environments/environment';
import {
  AuthenticatedUser,
  LoginRequest,
  LoginResponse,
  UserProfileResponse,
  AuthError
} from '../../features/auth/models/auth.models';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);

  // Using an Angular Signal to hold the current user state for reactive UI updates
  private currentUserSignal = signal<AuthenticatedUser | null>(null);

  // Track initialization state so the AuthGuard knows when it's safe to check the session
  private authInitialized = signal(false);

  private router = inject(Router);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === AppConstants.TOKEN_KEY) {
          if (event.newValue) {
            sessionStorage.setItem(AppConstants.TOKEN_KEY, event.newValue);
            this.initializeAuth();
          } else {
            sessionStorage.removeItem(AppConstants.TOKEN_KEY);
            this.currentUserSignal.set(null);
            this.router.navigate(['/auth/login']);
          }
        }
      });
    }
  }

  /**
   * Called by provideAppInitializer in app.config.ts.
   * Angular waits for this Promise to resolve before activating any routes,
   * which eliminates the race condition between session restoration and AuthGuard.
   */
  initializeAuth(): Promise<void> {
    const token = this.getToken();

    if (!token) {
      // No token — mark as initialized immediately (user is unauthenticated)
      this.authInitialized.set(true);
      return Promise.resolve();
    }

    const url = `${environment.apiBaseUrl}/auth/me`;

    return firstValueFrom(this.http.get<UserProfileResponse>(url)).then(
      (response) => {
        // Backend getMe returns: { success, message, data: { id, firstName, lastName, email, role } }
        // Guard against future API shape changes by supporting nested .user as well
        const rawUser = (response.data as any)?.user ?? response.data;
        const authUser = this.mapToAuthenticatedUser(rawUser);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      },
      (err: HttpErrorResponse) => {
        console.warn('[AuthService] Session restore failed — status:', err.status);

        if (err.status === 401) {
          // Token is expired or invalid — clear it so guard redirects to login
          this.removeToken();
        }

        // For network errors or 5xx: do NOT clear token; let the user decide.
        // authInitialized must still be set so the guard doesn't block forever.
        this.currentUserSignal.set(null);
        this.authInitialized.set(true);
      }
    );
  }

  /**
   * Submits a login request to the backend API.
   * Maps HttpErrorResponse into a UI-friendly AuthError.
   */
  login(email: string, password: string, rememberMe: boolean = false): Observable<LoginResponse> {
    const request: LoginRequest = { email, password, rememberMe };
    const url = `${environment.apiBaseUrl}/auth/login`;

    return this.http.post<LoginResponse>(url, request).pipe(
      tap((response: LoginResponse) => {
        // Map raw user object to add getters like fullName
        const authUser = this.mapToAuthenticatedUser(response.data.user);

        this.setToken(response.data.token, rememberMe);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  /**
   * Dedicated Field Employee Tracking Portal login (uses username/password set by Tracker Admin).
   */
  fieldEmployeeLogin(username: string, password: string): Observable<LoginResponse> {
    const url = `${environment.apiBaseUrl}/work-area-tracking/field-login`;
    return this.http.post<LoginResponse>(url, { username, password }).pipe(
      tap((response: LoginResponse) => {
        const authUser = this.mapToAuthenticatedUser(response.data.user);
        this.setToken(response.data.token, true);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  fieldEmployeeFaceLogin(payload: {
    descriptor: number[];
    latitude?: number;
    longitude?: number;
    accuracy?: number;
  }): Observable<LoginResponse> {
    const url = `${environment.apiBaseUrl}/work-area-tracking/field-login/face`;
    return this.http.post<LoginResponse>(url, payload).pipe(
      tap((response: LoginResponse) => {
        const authUser = this.mapToAuthenticatedUser(response.data.user);
        this.setToken(response.data.token, true);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  requestFieldEmployeeOtp(identifier: string): Observable<{
    success: boolean;
    message: string;
    data: { identifier: string; employeeName: string; employeeCode: string; expiresInSeconds: number; devOtp?: string };
  }> {
    const url = `${environment.apiBaseUrl}/work-area-tracking/field-login/request-otp`;
    return this.http.post<any>(url, { identifier }).pipe(catchError(this.handleAuthError));
  }

  verifyFieldEmployeeOtp(identifier: string, otp: string): Observable<LoginResponse> {
    const url = `${environment.apiBaseUrl}/work-area-tracking/field-login/verify-otp`;
    return this.http.post<LoginResponse>(url, { identifier, otp }).pipe(
      tap((response: LoginResponse) => {
        const authUser = this.mapToAuthenticatedUser(response.data.user);
        this.setToken(response.data.token, true);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  firebaseVerifyFieldLogin(idToken: string): Observable<LoginResponse> {
    const url = `${environment.apiBaseUrl}/work-area-tracking/field-login/firebase-verify`;
    return this.http.post<LoginResponse>(url, { idToken }).pipe(
      tap((response: LoginResponse) => {
        const authUser = this.mapToAuthenticatedUser(response.data.user);
        this.setToken(response.data.token, true);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  /**
   * Clears token, resets user state, and redirects to login.
   * No HTTP request is made — the backend uses stateless JWT authentication.
   */
  logout(): void {
    this.removeToken();
    this.currentUserSignal.set(null);
    this.authInitialized.set(true);
    this.router.navigate(['/auth/login']);
  }

  /**
   * Returns true only when both a token is present AND the user state has been
   * restored from the backend. This prevents AuthGuard from passing on a stale
   * token alone.
   */
  isAuthenticated(): boolean {
    return !!this.getToken() && this.currentUserSignal() !== null;
  }

  /**
   * Returns the current user Signal.
   */
  getCurrentUser(): Signal<AuthenticatedUser | null> {
    return this.currentUserSignal.asReadonly();
  }

  /**
   * Returns whether the authentication state has been initialized.
   * Kept for any component that needs to react to initialization completion.
   */
  isInitialized(): Signal<boolean> {
    return this.authInitialized.asReadonly();
  }

  /**
   * Centralized method to retrieve the JWT token.
   * Uses localStorage first so all open tabs share the same active user session.
   */
  getToken(): string | null {
    return localStorage.getItem(AppConstants.TOKEN_KEY) || sessionStorage.getItem(AppConstants.TOKEN_KEY);
  }

  /**
   * Centralized method to set the JWT token.
   * Stores in both localStorage and sessionStorage to prevent multi-tab token desynchronization.
   */
  private setToken(token: string, rememberMe: boolean = false): void {
    localStorage.setItem(AppConstants.TOKEN_KEY, token);
    sessionStorage.setItem(AppConstants.TOKEN_KEY, token);
  }

  /**
   * Centralized method to remove the JWT token.
   */
  removeToken(): void {
    localStorage.removeItem(AppConstants.TOKEN_KEY);
    sessionStorage.removeItem(AppConstants.TOKEN_KEY);
  }

  /**
   * Maps a raw user object from the backend into the AuthenticatedUser interface,
   * injecting the `fullName` getter.
   */
  private mapToAuthenticatedUser(rawUser: any): AuthenticatedUser {
    return {
      ...rawUser,
      get fullName() {
        return `${this.firstName} ${this.lastName}`;
      }
    };
  }

  /**
   * Transforms raw HTTP errors into standard AuthError objects for the UI.
   */
  private handleAuthError(error: HttpErrorResponse): Observable<never> {
    const authError: AuthError = {
      technical: error.message,
      statusCode: error.status,
      userFriendly: 'An unexpected error occurred during authentication.'
    };

    if (error.status === 401 || error.status === 400) {
      authError.userFriendly = 'Invalid email or password. Please try again.';
    } else if (error.status === 0 || error.status >= 500) {
      authError.userFriendly = 'Service unavailable. Please try again later.';
    }

    return throwError(() => authError);
  }

  updatePassword(passwordData: any): Observable<any> {
    return this.http.put(`${environment.apiBaseUrl}/auth/password`, passwordData);
  }

  updateCredentials(credentialsData: { email?: string; currentPassword: string; newPassword?: string }): Observable<any> {
    return this.http.put(`${environment.apiBaseUrl}/auth/credentials`, credentialsData);
  }
}
