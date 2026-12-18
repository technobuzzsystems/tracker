import { Injectable, signal, Signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay, tap } from 'rxjs/operators';
import { User } from '../models/user.model';
import { AppConstants } from '../constants/app.constants';
import { environment } from '../../../environments/environment';
import { MockDataConstants } from '../constants/mock-data.constants';

export interface AuthResponse {
  token: string;
  user: User;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  // Using an Angular Signal to hold the current user state for reactive UI updates
  private currentUserSignal = signal<User | null>(null);

  constructor() {
    // Check if user is already logged in on service initialization
    this.checkInitialAuthState();
  }

  /**
   * Mock login implementation.
   * Ready for future HTTP integration using environment.apiBaseUrl.
   */
  login(email: string, password: string): Observable<AuthResponse> {
    // TODO: Replace with actual HTTP call:
    // return this.http.post<AuthResponse>(`${environment.apiBaseUrl}/auth/login`, { email, password })
    
    return of({ 
      token: MockDataConstants.MOCK_TOKEN, 
      user: MockDataConstants.MOCK_USER 
    }).pipe(
      delay(500), // Simulate network delay
      tap((response: AuthResponse) => {
        this.setToken(response.token);
        this.currentUserSignal.set(response.user);
      })
    );
  }

  /**
   * Clears token and resets user state.
   */
  logout(): void {
    // TODO: Add actual HTTP call to `${environment.apiBaseUrl}/auth/logout` if needed
    this.removeToken();
    this.currentUserSignal.set(null);
  }

  /**
   * Returns a boolean indicating whether the user has a valid token.
   */
  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  /**
   * Returns the current user Signal.
   */
  getCurrentUser(): Signal<User | null> {
    return this.currentUserSignal.asReadonly();
  }

  /**
   * Centralized method to retrieve the JWT token.
   */
  getToken(): string | null {
    return localStorage.getItem(AppConstants.TOKEN_KEY);
  }

  /**
   * Centralized method to set the JWT token.
   */
  private setToken(token: string): void {
    localStorage.setItem(AppConstants.TOKEN_KEY, token);
  }

  /**
   * Centralized method to remove the JWT token.
   */
  removeToken(): void {
    localStorage.removeItem(AppConstants.TOKEN_KEY);
  }

  /**
   * Helper to re-initialize user state from token on page reload.
   */
  private checkInitialAuthState(): void {
    if (this.isAuthenticated()) {
      // Mock restoring user from token
      // TODO: Replace with actual HTTP call to `${environment.apiBaseUrl}/auth/me`
      this.currentUserSignal.set(MockDataConstants.MOCK_USER);
    }
  }
}
