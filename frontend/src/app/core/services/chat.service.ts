import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

export const INITIAL_GREETING_MESSAGE: ChatMessage = {
  id: 'ast_welcome_initial',
  role: 'assistant',
  content: `Hello! 👋\n\nHow can I help you today?\n\nAsk me about payroll, salary, leave, attendance, employees, loans, expenses, performance, and other available Payroll information.`,
  timestamp: new Date()
};

export interface ChatApiResponse {
  success: boolean;
  data: {
    message: string;
    conversationId: string | null;
    toolsExecuted?: Array<{
      toolName: string;
      executionStatus: string;
      executionTimeMs: number;
    }>;
  };
}

@Injectable({
  providedIn: 'root'
})
export class ChatService {
  private http = inject(HttpClient);

  // Reactive state signals for Chat UI
  readonly messages = signal<ChatMessage[]>([INITIAL_GREETING_MESSAGE]);
  readonly isLoading = signal<boolean>(false);
  readonly conversationId = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  /**
   * Sends a user prompt to the backend AI Payroll Chatbot endpoint.
   * Authentication is handled automatically by the existing Angular jwt.interceptor.ts.
   */
  sendMessage(userPrompt: string): Observable<ChatApiResponse> {
    const trimmed = userPrompt ? userPrompt.trim() : '';
    if (!trimmed) {
      return throwError(() => new Error('Message cannot be empty'));
    }

    // 1. Append user message to UI state immediately
    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date()
    };

    this.messages.update(prev => [...prev, userMsg]);
    this.isLoading.set(true);
    this.error.set(null);

    const payload = {
      message: trimmed,
      conversationId: this.conversationId() || undefined
    };

    const url = `${environment.apiBaseUrl}/chat/message`;

    return this.http.post<ChatApiResponse>(url, payload).pipe(
      tap(response => {
        this.isLoading.set(false);
        if (response.success && response.data) {
          if (response.data.conversationId) {
            this.conversationId.set(response.data.conversationId);
          }

          const assistantMsg: ChatMessage = {
            id: `ast_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            role: 'assistant',
            content: response.data.message,
            timestamp: new Date()
          };

          this.messages.update(prev => [...prev, assistantMsg]);
        }
      }),
      catchError(err => {
        this.isLoading.set(false);
        const friendlyError = 'Sorry, I couldn\'t process that request right now. Please try again.';
        this.error.set(friendlyError);

        const errorMsg: ChatMessage = {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content: friendlyError,
          timestamp: new Date()
        };
        this.messages.update(prev => [...prev, errorMsg]);

        return throwError(() => err);
      })
    );
  }

  /**
   * Resets local conversation state on logout or user switch.
   */
  clearConversation(): void {
    this.messages.set([INITIAL_GREETING_MESSAGE]);
    this.conversationId.set(null);
    this.error.set(null);
    this.isLoading.set(false);
  }
}
