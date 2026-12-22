import { Injectable, inject, OnDestroy } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { Observable, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class RealTimeService implements OnDestroy {
  private auth = inject(AuthService);
  private socket: Socket | null = null;
  private liveAttendance$ = new Subject<any>();
  private workAreaAlert$ = new Subject<any>();
  private connecting = false;

  /** Resolve Socket.IO server URL (backend), not the Angular dev-server origin. */
  private resolveSocketUrl(): string {
    const configured = (environment as any).socketUrl as string | undefined;
    if (configured) {
      return configured;
    }

    const api = environment.apiBaseUrl || '';
    // Absolute API like http://localhost:3000/api/v1 → http://localhost:3000
    if (/^https?:\/\//i.test(api)) {
      return api.replace(/\/api\/v1\/?$/i, '');
    }

    // Relative /api/v1 in prod/proxy → same origin (proxy forwards /socket.io)
    return window.location.origin;
  }

  connect(): void {
    if (this.socket?.connected || this.connecting) return;

    const token = this.auth.getToken();
    if (!token) return;

    this.connecting = true;
    const url = this.resolveSocketUrl();

    this.socket = io(url, {
      auth: { token },
      // Prefer polling first so proxy/dev works even if WS upgrade fails briefly
      transports: ['polling', 'websocket'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 5,
      timeout: 10000,
    });

    this.socket.on('connect', () => {
      this.connecting = false;
    });

    this.socket.on('connect_error', (err) => {
      this.connecting = false;
      // Soft-fail: realtime is optional; don't spam console beyond one warn
      console.warn('[RealTime] Socket connect failed:', err?.message || err);
    });

    this.socket.on('live_attendance', (payload) => {
      this.liveAttendance$.next(payload);
    });

    this.socket.on('work_area_alert', (payload) => {
      this.workAreaAlert$.next(payload);
    });

    this.socket.on('work_area:employee_offline', (payload) => {
      this.workAreaAlert$.next({ ...payload, title: payload?.message || 'Employee GPS Offline (5m+)' });
    });
  }

  disconnect(): void {
    this.socket?.removeAllListeners();
    this.socket?.disconnect();
    this.socket = null;
    this.connecting = false;
  }

  onLiveAttendance(): Observable<any> {
    this.connect();
    return this.liveAttendance$.asObservable();
  }

  onWorkAreaAlert(): Observable<any> {
    this.connect();
    return this.workAreaAlert$.asObservable();
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
