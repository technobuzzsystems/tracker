import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { Observable, BehaviorSubject, tap } from 'rxjs';

export interface Notification {
  id: string;
  title: string;
  message: string;
  status: string;
  read_status: boolean;
  related_module?: string;
  related_module_id?: string;
  created_at: string;
  channel: string;
}

export interface NotificationResponse {
  success: boolean;
  data: Notification[];
  total: number;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/notifications`;

  private unreadCountSubj = new BehaviorSubject<number>(0);
  public unreadCount$ = this.unreadCountSubj.asObservable();

  constructor() {}

  getMyNotifications(unreadOnly = false, page = 1, limit = 10): Observable<NotificationResponse> {
    let params = new HttpParams()
      .set('unreadOnly', String(unreadOnly))
      .set('page', String(page))
      .set('limit', String(limit));

    return this.http.get<NotificationResponse>(`${this.apiUrl}/my`, { params }).pipe(
      tap(res => {
        if (res && res.total !== undefined && unreadOnly) {
          this.unreadCountSubj.next(res.total);
        }
      })
    );
  }

  markAsRead(id: string): Observable<any> {
    return this.http.put(`${this.apiUrl}/${id}/read`, {});
  }

  markAllAsRead(): Observable<any> {
    return this.http.put(`${this.apiUrl}/mark-all-read`, {}).pipe(
      tap(() => this.unreadCountSubj.next(0))
    );
  }

  broadcastNotification(data: { title: string, message: string, targetRoles: string[] }): Observable<any> {
    return this.http.post(`${this.apiUrl}/broadcast`, data);
  }

  // Admin Settings
  getSettings(): Observable<any> {
    return this.http.get(`${this.apiUrl}/settings`);
  }

  updateSettings(data: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/settings`, data);
  }

  // Templates
  getTemplates(): Observable<any> {
    return this.http.get(`${this.apiUrl}/templates`);
  }

  createTemplate(data: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/templates`, data);
  }

  updateTemplate(id: string, data: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/templates/${id}`, data);
  }

  deleteTemplate(id: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/templates/${id}`);
  }
}
