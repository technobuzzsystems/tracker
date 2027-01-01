import { Injectable, OnDestroy, signal } from '@angular/core';

interface ShiftBridge {
  configureShift?(seconds:number,warn:number,repeat:number):void;
  startShift(token: string, url: string, deviceId: string, deviceName: string, sessionId: string, lastUpdate: number): void;
  confirmPing(id: string): void;
  lastConfirmedAt(id: string): number;
  remindersEnabled(): boolean;
  openReminderSettings(): void;
  preciseRemindersEnabled?(): boolean;
  openReminderTimingSettings?(): void;
}

/** Scope this to the field screen. Android owns sound even when the WebView sleeps. */
@Injectable()
export class ShiftReminders implements OnDestroy {
  readonly offline = signal(false);
  readonly muted = signal(false);
  readonly timingRestricted = signal(false);
  private readonly bridge = (window as any).AndroidLocationTracker as ShiftBridge | undefined;
  readonly native = this.bridge?.startShift ? this.bridge : undefined;
  private session = '';
  private first = 5 * 60_000;
  private repeat = 15 * 60_000;
  configure(p:{pingSeconds:number;warn:number;repeat:number}) {
    this.first=p.warn*60_000;
    this.repeat=p.repeat*60_000;
    this.native?.configureShift?.(p.pingSeconds,p.warn,p.repeat);
  }
  private lastUpdate = 0;
  private nextAlert = 0;
  private timer?: number;
  private notification?: Notification;
  private audio?: AudioContext;

  start(id: string, timestamp: string) {
    if (!id) return;
    const last = Math.min(Date.now(), Date.parse(timestamp) || Date.now());
    if (id !== this.session) {
      this.stop();
      this.session = id;
      this.record(last);
      if (!this.native) document.addEventListener('pointerdown', this.enableSound);
    } else if (last > this.lastUpdate) {
      this.record(last);
    }
    this.check();
  }

  confirmed(id: string) {
    if (!id || id !== this.session) return;
    this.native?.confirmPing(id);
    this.record(Date.now());
    this.check();
  }

  private record(time: number) {
    this.lastUpdate = time;
    this.nextAlert = time + this.first;
    this.offline.set(false);
    this.notification?.close();
    this.notification = undefined;
  }

  check = () => {
    if (!this.session) return;
    window.clearTimeout(this.timer);
    const now = Date.now();
    if (this.native) {
      const last = this.native.lastConfirmedAt(this.session);
      if (last > this.lastUpdate && last <= now) this.record(last);
      this.muted.set(!this.native.remindersEnabled());
      this.timingRestricted.set(this.native.preciseRemindersEnabled?.() === false);
    }
    this.offline.set(now >= this.lastUpdate + this.first);
    if (now >= this.nextAlert) {
      this.nextAlert = now + this.repeat;
      if (!this.native) this.alertBrowser();
    }
    // Reconcile native acknowledgements when the WebView is visible again.
    const delay = this.native && this.offline() ? 15_000 : this.nextAlert - now;
    this.timer = window.setTimeout(this.check, delay);
  };

  private enableSound = () => {
    try {
      this.audio ??= new AudioContext();
      if (this.audio.state === 'suspended') void this.audio.resume().catch(() => {});
    } catch { /* Audio may be unavailable on the device. */ }
  };

  private alertBrowser() {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        this.notification?.close();
        this.notification = new Notification('Tracking offline', {
          body: 'Turn on GPS and internet to resume tracking.', tag: 'shift-offline'
        });
      } catch { /* Some mobile browsers only support service worker notifications. */ }
    }
    navigator.vibrate?.([500, 200, 500]);
    const ctx = this.audio;
    if (!ctx || ctx.state !== 'running') return;
    for (const delay of [0, .45]) {
      const tone = ctx.createOscillator(), gain = ctx.createGain();
      const start = ctx.currentTime + delay;
      tone.frequency.value = 780;
      gain.gain.setValueAtTime(.2, start);
      gain.gain.exponentialRampToValueAtTime(.001, start + .34);
      tone.connect(gain).connect(ctx.destination);
      tone.start(start);
      tone.stop(start + .35);
    }
  }

  stop() {
    this.session = '';
    window.clearTimeout(this.timer);
    document.removeEventListener('pointerdown', this.enableSound);
    this.notification?.close();
    this.notification = undefined;
    this.offline.set(false);
    this.muted.set(false);
    this.timingRestricted.set(false);
  }

  ngOnDestroy() {
    this.stop();
    void this.audio?.close();
  }
}
