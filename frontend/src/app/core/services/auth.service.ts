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
  private readonly CACHED_USER_KEY = 'payroll_cached_user';

  private saveCachedUser(user: any): void {
    try {
      localStorage.setItem(this.CACHED_USER_KEY, JSON.stringify(user));
    } catch {}
  }

  private loadCachedUser(): AuthenticatedUser | null {
    try {
      const raw = localStorage.getItem(this.CACHED_USER_KEY);
      if (!raw) return null;
      return this.mapToAuthenticatedUser(JSON.parse(raw));
    } catch {
      return null;
    }
  }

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
        this.saveCachedUser(rawUser);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      },
      (err: HttpErrorResponse) => {
        console.warn('[AuthService] Session restore failed — status:', err.status);

        if (err.status === 401) {
          // Token is genuinely expired or revoked by Admin — clear it so guard redirects to login
          this.removeToken();
          this.currentUserSignal.set(null);
        } else {
          // Screen-off wake-up / transient offline / 5xx: KEEP user logged in from cache!
          const cached = this.loadCachedUser();
          this.currentUserSignal.set(cached);
        }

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
        this.saveCachedUser(response.data.user);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  private getOrCreateDeviceInfo(): { deviceId: string; deviceName: string } {
    const key = 'payroll_work_area_device_id';
    let deviceId = localStorage.getItem(key);
    if (!deviceId) {
      const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
      deviceId = `DEV-${rand}`;
      localStorage.setItem(key, deviceId);
    }
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isAndroid = /Android/i.test(ua);
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const deviceName = isAndroid ? 'Android Mobile' : (isIos ? 'iPhone / iOS' : 'Web Browser');
    return { deviceId, deviceName };
  }

  /**
   * Dedicated Field Employee Tracking Portal login (uses username/password set by Tracker Admin).
   */
  fieldEmployeeLogin(username: string, password: string): Observable<LoginResponse> {
    const url = `${environment.apiBaseUrl}/work-area-tracking/field-login`;
    const dev = this.getOrCreateDeviceInfo();
    return this.http.post<LoginResponse>(url, { username, password, deviceId: dev.deviceId, deviceName: dev.deviceName }).pipe(
      tap((response: LoginResponse) => {
        const authUser = this.mapToAuthenticatedUser(response.data.user);
        this.setToken(response.data.token, true);
        this.saveCachedUser(response.data.user);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  fieldEmployeeFaceLogin(payload: {
    descriptor: number[];
    photoData?: string | null;
    livenessVerified?: boolean;
    latitude?: number;
    longitude?: number;
    accuracy?: number;
  }): Observable<LoginResponse> {
    const url = `${environment.apiBaseUrl}/work-area-tracking/field-login/face`;
    const dev = this.getOrCreateDeviceInfo();
    return this.http.post<LoginResponse>(url, { ...payload, deviceId: dev.deviceId, deviceName: dev.deviceName }).pipe(
      tap((response: LoginResponse) => {
        const authUser = this.mapToAuthenticatedUser(response.data.user);
        this.setToken(response.data.token, true);
        this.saveCachedUser(response.data.user);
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
    const dev = this.getOrCreateDeviceInfo();
    return this.http.post<LoginResponse>(url, { identifier, otp, deviceId: dev.deviceId, deviceName: dev.deviceName }).pipe(
      tap((response: LoginResponse) => {
        const authUser = this.mapToAuthenticatedUser(response.data.user);
        this.setToken(response.data.token, true);
        this.saveCachedUser(response.data.user);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  firebaseVerifyFieldLogin(idToken: string): Observable<LoginResponse> {
    const url = `${environment.apiBaseUrl}/work-area-tracking/field-login/firebase-verify`;
    const dev = this.getOrCreateDeviceInfo();
    return this.http.post<LoginResponse>(url, { idToken, deviceId: dev.deviceId, deviceName: dev.deviceName }).pipe(
      tap((response: LoginResponse) => {
        const authUser = this.mapToAuthenticatedUser(response.data.user);
        this.setToken(response.data.token, true);
        this.saveCachedUser(response.data.user);
        this.currentUserSignal.set(authUser);
        this.authInitialized.set(true);
      }),
      catchError(this.handleAuthError)
    );
  }

  /**
   * Clears server active-session lock (for single-device login), clears local token, and redirects to login.
   */
  logout(): void {
    const token = this.getToken();
    const wasFieldTracker = Boolean(this.currentUserSignal()?.role === 'EMPLOYEE');
    if (token) {
      fetch(`${environment.apiBaseUrl}/work-area-tracking/field-logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      }).catch(() => {});
    }
    this.removeToken();
    this.currentUserSignal.set(null);
    this.authInitialized.set(true);
    this.router.navigate([wasFieldTracker ? '/auth/field-login' : '/auth/login']);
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
    localStorage.removeItem(this.CACHED_USER_KEY);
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
