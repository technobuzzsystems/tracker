import { AfterViewInit, Component, ElementRef, Injectable, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { FaceRecognitionService } from './face-recognition.service';
import { LiveCapture, ScanPurpose, ScanStep } from './face-pose';

type Language = 'mr' | 'hi' | 'en';
type Options = {
  purpose: ScanPurpose;
  submit: (scan: LiveCapture) => Promise<void>;
  language?: Language;
  name?: string;
  rear?: boolean;
};

const words = {
  start: ['कॅमेरा सुरू होत आहे', 'कैमरा खुल रहा है', 'Opening camera'],
  front: ['समोर बघा', 'सीधे देखें', 'Look straight'],
  blink: ['एकदा हळूच डोळे मिचकावा', 'एक बार धीरे से पलकें झपकाएँ', 'Blink slowly once'],
  left: ['थोडे डावीकडे वळा', 'थोड़ा बाएँ मुड़ें', 'Turn slightly left'],
  right: ['थोडे उजवीकडे वळा', 'थोड़ा दाएँ मुड़ें', 'Turn slightly right'],
  one: ['एकच चेहरा दाखवा', 'एक ही चेहरा दिखाएँ', 'One person at a time'],
  center: ['चेहरा वर्तुळात ठेवा', 'चेहरा घेरे में रखें', 'Face inside the oval'],
  closer: ['जवळ या', 'पास आएँ', 'Move closer'],
  checking: ['तपासत आहोत', 'जाँच रहे हैं', 'Checking'],
  retry: ['पुन्हा प्रयत्न करा', 'फिर कोशिश करें', 'Try again'],
  cancel: ['बंद करा', 'बंद करें', 'Close'],
  flip: ['कॅमेरा बदला', 'कैमरा बदलें', 'Flip camera'],
  light: ['उजेडात उभे रहा', 'रोशनी में खड़े हों', 'Stand in good light'],
  in: ['काम सुरू करा', 'काम शुरू करें', 'Start work'],
  out: ['काम संपवा', 'काम खत्म करें', 'Finish work'],
  enroll: ['चेहरा नोंदवा', 'चेहरा दर्ज करें', 'Register face'],
  login: ['हजेरी लावा', 'हाज़िरी लगाएँ', 'Sign in'],
  'ess-in': ['काम सुरू करा', 'काम शुरू करें', 'Start work'],
  'ess-out': ['काम संपवा', 'काम खत्म करें', 'Finish work'],
  bulk: ['हजेरी मंजूर करा', 'हाज़िरी मंज़ूर करें', 'Confirm attendance'],
  supervisor: ['हजेरी लावा', 'हाज़िरी लगाएँ', 'Attendance'],
  permission: ['कॅमेरा सुरू करा', 'कैमरा चालू करें', 'Allow camera access'],
  gps: ['लोकेशन सुरू करा', 'लोकेशन चालू करें', 'Turn on location'],
  phone: ['मंजूर फोन वापरा', 'मंजूर फोन इस्तेमाल करें', 'Use your approved phone'],
  help: ['सुपरवायझरला सांगा', 'सुपरवाइज़र से पूछें', 'Ask your supervisor'],
  area: ['कामाच्या ठिकाणी जा', 'काम की जगह पर जाएँ', 'Go to your work area']
};

@Injectable({ providedIn: 'root' })
export class LiveCamera {
  private dialog = inject(MatDialog);
  open(options: Options) {
    const ref = this.dialog.open<LiveCameraComponent, Options, boolean>(LiveCameraComponent, {
      data: options, width: '420px', maxWidth: '96vw', maxHeight: '96vh',
      autoFocus: 'dialog', ariaLabel: 'Face camera', disableClose: true
    });
    return firstValueFrom(ref.afterClosed());
  }
}

@Component({
  selector: 'app-live-camera',
  standalone: true,
  template: `
    <main>
      <header><strong>{{ say(title) }}</strong>
        @if (canSpeak()) {
          <button type="button" class="sound" (click)="toggleVoice()" [attr.aria-pressed]="voice()" aria-label="Voice instructions">{{voice() ? '🔊' : '🔇'}}</button>
        }
        <select aria-label="Language" [value]="language()" (change)="changeLanguage($event)">
          <option value="mr">मराठी</option><option value="hi">हिन्दी</option><option value="en">English</option>
        </select>
      </header>
      @if (options.name) { <b>{{options.name}}</b> }
      <section [class.hidden]="failed()">
        <video #camera playsinline muted autoplay [class.mirror]="!rear()"></video>
        <div class="oval"></div>
        <div class="guide" aria-hidden="true">
          @switch (step()) {
            @case ('left') { ← }
            @case ('right') { → }
            @case ('blink') { <span class="blink">👀</span> }
            @case ('closer') { 🔍 }
            @case ('checking') { ⏳ }
            @case ('one') { 👤 }
            @default { 🙂 }
          }
        </div>
      </section>
      @if (failed()) {
        <div class="error" role="alert"><span>⚠</span><strong>{{say(reason)}}</strong><p>{{failed()}}</p></div>
      } @else {
        @if (showSteps()) {
          <div class="scan-steps" aria-hidden="true">@for (i of [0,1,2,3,4]; track i) { <i [class.done]="i < count()"></i> }</div>
        }
        <h2 aria-live="polite">{{say(step())}}</h2>
        @if (showSteps()) {
          <div style="font-size:0.82rem;color:#97ffdc;font-weight:700;">{{ count() < 5 ? count() + 1 : 5 }} / 5 • {{ say('light') }}</div>
        }
      }
      <footer>
        <button type="button" [disabled]="sending()" (click)="close()">✕ {{ say('cancel') }}</button>
        @if (failed()) {
          <button type="button" class="retry" (click)="run()">↻ {{ say('retry') }}</button>
        } @else {
          <button type="button" [disabled]="sending() || step()==='start'" (click)="flip()">⟳ {{say('flip')}}</button>
        }
      </footer>
    </main>
  `,
  styles: [`
    main{padding:16px;background:#092337;color:white;text-align:center;display:grid;gap:12px}
    header,footer,.scan-steps{display:flex;align-items:center;justify-content:space-between;gap:8px}
    strong{font-size:1.2rem}select,button{min-height:48px;border:none;border-radius:14px;background:#204156;color:white;font:inherit;font-weight:700;padding:8px}
    button{flex:1;min-height:56px;cursor:pointer}button:disabled{opacity:.5}.retry{background:#8bf3ca;color:#063d32}
    .sound{min-height:44px;flex:0 0 44px;margin-left:auto}
    section{position:relative;overflow:hidden;height:clamp(178px,47dvh,390px);border-radius:20px;background:#031421}
    video{width:100%;height:100%;object-fit:cover}.mirror{transform:scaleX(-1)}
    .oval{position:absolute;left:50%;top:48%;height:73%;aspect-ratio:.77;transform:translate(-50%,-50%);border:4px solid #97ffdc;border-radius:50%;box-shadow:0 0 0 500px #01142475}
    .guide{position:absolute;bottom:0;left:50%;transform:translateX(-50%);background:#092337;border-radius:28px 28px 0 0;padding:0 20px;font:bold 44px/1.2 sans-serif;color:#fff}
    :host{display:block;overflow:auto;max-height:calc(96dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))}
    main{grid-template-columns:minmax(0,1fr);overflow-wrap:anywhere}
    header{flex-wrap:wrap}header strong{flex:1;min-width:72px;text-align:left}
    select{max-width:100%;min-width:0}
    footer button{min-width:0;line-height:1.35}
    .oval{max-width:88%}
    @media(max-width:380px),(max-height:640px){
      main{padding:10px;gap:8px}header,footer{gap:5px}
      strong{font-size:1rem}button,select{padding:6px}
      section{height:clamp(162px,42dvh,290px)}
      .guide{font-size:34px}
    }
    @media(max-height:440px) and (orientation:landscape){
      main{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center}
      section{grid-column:1;grid-row:1/span 7;height:82dvh}
      footer{flex-wrap:wrap}footer button{flex:1 1 90px;min-height:44px}
      main h2{font-size:18px!important}
    }
    .blink{display:block;animation:blink 1.1s infinite}@keyframes blink{0%,30%,80%,100%{transform:scaleY(1)}55%{transform:scaleY(.08)}}
    @media(prefers-reduced-motion:reduce){.blink{animation:none}}
    i{height:6px;flex:1;border-radius:10px;background:#395468}.done{background:#8bf3ca}
    main h2{color:#fff;margin:0;font-size:clamp(22px,6vw,28px)!important;line-height:1.4;font-weight:800}
    .hidden{display:none}.error{padding:16px}.error span{display:block;font-size:54px;color:#ffce73}.error p{margin:8px 0;color:#e1efff}
  `]
})
export class LiveCameraComponent implements AfterViewInit, OnDestroy {
  @ViewChild('camera') camera!: ElementRef<HTMLVideoElement>;
  options: Options = inject(MAT_DIALOG_DATA);
  private ref = inject(MatDialogRef<LiveCameraComponent>);
  private service = inject(FaceRecognitionService);
  private runId = 0;
  private stream?: MediaStream;
  title = this.options.purpose in words ? this.options.purpose as keyof typeof words : 'supervisor' as const;
  language = signal<Language>(this.options.language || (localStorage.getItem('scan-language') as Language) || 'mr');
  rear = signal(!!this.options.rear);
  step = signal<ScanStep>('start');
  failed = signal('');
  reason: keyof typeof words = 'light';
  sending = signal(false);
  count = signal(0);
  showSteps = signal(false);
  voice = signal(localStorage.getItem('scan-voice') !== 'off');
  canSpeak = signal(false);
  private speech?: SpeechSynthesisUtterance;
  private localVoice = () => window.speechSynthesis?.getVoices().find(v =>
    v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === this.language());
  private refreshVoices = () => this.canSpeak.set(!!this.localVoice());

  toggleVoice() {
    this.voice.update(v => !v);
    localStorage.setItem('scan-voice', this.voice() ? 'on' : 'off');
    this.speak(this.step());
  }

  private speak(key: keyof typeof words) {
    if (this.speech) window.speechSynthesis?.cancel();
    const voice = this.localVoice();
    if (!voice || !this.voice() || key === 'checking') return;
    const utterance = new SpeechSynthesisUtterance(this.say(key));
    utterance.voice = voice;
    utterance.lang = voice.lang;
    this.speech = utterance;
    window.speechSynthesis.speak(utterance);
  }

  say(key: keyof typeof words) {
    return words[key][this.language() === 'mr' ? 0 : this.language() === 'hi' ? 1 : 2];
  }
  changeLanguage(event: Event) {
    this.language.set((event.target as HTMLSelectElement).value as Language);
    localStorage.setItem('scan-language', this.language());
    this.refreshVoices();
    this.speak(this.failed() ? this.reason : this.step());
  }
  ngAfterViewInit() {
    window.speechSynthesis?.addEventListener('voiceschanged', this.refreshVoices);
    queueMicrotask(this.refreshVoices);
    void this.run();
  }
  ngOnDestroy() {
    window.speechSynthesis?.removeEventListener('voiceschanged', this.refreshVoices);
    this.stop();
  }
  close() { this.stop(); this.ref.close(false); }
  flip() { this.rear.update(v => !v); void this.run(); }
  private stop() {
    this.runId++;
    if (this.speech) window.speechSynthesis?.cancel();
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
  }
  async run() {
    this.stop();
    const id = this.runId;
    const video = this.camera.nativeElement;
    this.failed.set('');
    this.step.set('start');
    this.count.set(0);
    this.showSteps.set(false);
    this.service.ensureMediaPipeLoaded();
    if (this.options.purpose === 'enroll') this.service.ensureModelsLoaded();
    try {
      const stream = await this.service.startCamera(video, this.rear() ? 'environment' : 'user');
      if (id !== this.runId) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      const scan = await this.service.scanLive(video, this.options.purpose, (_, step, count, total) => {
        if (id !== this.runId) return;
        this.showSteps.set(total > 3);
        if (this.step() !== step) this.speak(step);
        this.step.set(step);
        this.count.set(count);
      }, () => id !== this.runId);
      if (id !== this.runId) return;
      stream.getTracks().forEach(t => t.stop());
      this.sending.set(true);
      await this.options.submit(scan);
      if (id === this.runId) this.ref.close(true);
    } catch (err: any) {
      if (id !== this.runId) return;
      this.stop();
      this.sending.set(false);
      const msg = String(err?.error?.message || err?.userFriendly || err?.message || 'Scan failed');
      this.reason = err?.name === 'NotAllowedError' ? 'permission' : /phone/i.test(msg) ? 'phone'
        : /outside|work location/i.test(msg) ? 'area' : /GPS|location/i.test(msg) ? 'gps'
        : /approval|register|unavailable|supervisor/i.test(msg) ? 'help' : 'light';
      this.failed.set(msg);
      this.speak(this.reason);
    }
  }
}
