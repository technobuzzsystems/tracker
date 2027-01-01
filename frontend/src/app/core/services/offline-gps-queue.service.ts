import { firstValueFrom } from 'rxjs';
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
  sessionId?: string;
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

  storageError = signal(false);
  private pending?: Promise<void>;

  private saveQueue(items: QueuedGpsPing[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      this.storageError.set(false);
      this.queuedCount.set(items.length);
    } catch {
      this.storageError.set(true);
    }
  }

  enqueue(ping: Omit<QueuedGpsPing, 'recordedAt'> & { recordedAt?: string }): void {
    const items = this.readQueue();
    items.push({
      ...ping,
      recordedAt: ping.recordedAt || new Date().toISOString(),
    });
    this.saveQueue(items);
  }

  flush(): Promise<void> {
    if (!this.pending)
      this.pending = this.drain().finally(() => {
        this.syncing.set(false);
        this.pending = undefined;
      });
    return this.pending;
  }

  private async drain(): Promise<void> {
    if (!this.isOnline()) return;
    const snapshot = this.readQueue();
    if (!snapshot.length) return;
    this.syncing.set(true);
    // Keep failed entries and any new samples queued while the request is in flight.
    for (let i = 0; i < snapshot.length; i += 200) {
      const pings = snapshot.slice(i, i + 200);
      try {
        const response = await firstValueFrom(this.http.post<any>(this.url, { pings }));
        if (!response?.success || !Array.isArray(response.data?.results)) return;
        const confirmed = new Set<string>();
        for (const r of response.data.results) {
          const point = pings[r.index];
          if (r.ok && point && point.recordedAt === r.recordedAt) confirmed.add(JSON.stringify(point));
        }
        if (confirmed.size) {
          this.saveQueue(this.readQueue().filter((p) => !confirmed.has(JSON.stringify(p))));
          this.lastSyncAt.set(new Date().toISOString());
        }
      } catch {
        return;
      }
    }
  }
}
