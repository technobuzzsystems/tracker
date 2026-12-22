import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export interface QueuedGpsPing {
  latitude: number;
  longitude: number;
  accuracy?: number;
  address?: string;
  deviceId?: string;
  deviceName?: string;
  recordedAt: string;
}

const STORAGE_KEY = 'sg_offline_gps_queue_v1';

@Injectable({ providedIn: 'root' })
export class OfflineGpsQueueService {
  private http = inject(HttpClient);
  private url = `${environment.apiBaseUrl}/work-area-tracking/pings/batch`;

  isOnline = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  queuedCount = signal<number>(0);
  syncing = signal<boolean>(false);
  lastSyncAt = signal<string | null>(null);

  constructor() {
    this.queuedCount.set(this.readQueue().length);
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline.set(true);
        this.flush();
      });
      window.addEventListener('offline', () => {
        this.isOnline.set(false);
      });
    }
  }

  private readQueue(): QueuedGpsPing[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveQueue(items: QueuedGpsPing[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-500)));
    } catch {}
    this.queuedCount.set(items.length);
  }

  enqueue(ping: Omit<QueuedGpsPing, 'recordedAt'> & { recordedAt?: string }): void {
    const items = this.readQueue();
    items.push({
      ...ping,
      recordedAt: ping.recordedAt || new Date().toISOString(),
    });
    this.saveQueue(items);
  }

  flush(): void {
    const items = this.readQueue();
    if (items.length === 0 || this.syncing() || !this.isOnline()) return;
    this.syncing.set(true);
    this.http.post<any>(this.url, { pings: items }).subscribe({
      next: (res) => {
        this.syncing.set(false);
        if (res?.success) {
          this.saveQueue([]);
          this.lastSyncAt.set(new Date().toISOString());
        }
      },
      error: () => {
        this.syncing.set(false);
      },
    });
  }
}
