import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, firstValueFrom, timeout } from 'rxjs';
import { LiveCapture, LiveProof, ScanPurpose, ScanStep, scanPrompts, readPose } from './face-pose';
import { environment } from '../../../environments/environment';

declare var faceapi: any;

export interface GeoCoordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
  address?: string;
}

export interface FaceExtractionResult {
  descriptor: number[];
  photoDataUrl: string;
  confidence: number;
  box: { x: number; y: number; width: number; height: number };
}

@Injectable({
  providedIn: 'root'
})
export class FaceRecognitionService {
  private http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/face-attendance`;

  readonly modelsLoaded = signal<boolean>(false);
  readonly loadingModels = signal<boolean>(false);
  readonly modelStatusText = signal<string>('Initializing AI Face Engine...');

  private scriptLoadPromise: Promise<boolean> | null = null;
  private mpLoadPromise: Promise<any> | null = null;
  private mpFaceLandmarker: any = null;
  private readonly MODEL_URL = new URL('face-assets/models/', document.baseURI).href;
  private readonly SCRIPT_URL = 'face-assets/face-api.js';
  private readonly MP_WASM_URL = new URL('face-assets/wasm', document.baseURI).href;
  private readonly MP_MODEL_URL = new URL('face_landmarker.task', document.baseURI).href;

  async ensureMediaPipeLoaded(): Promise<any> {
    if (this.mpFaceLandmarker) return this.mpFaceLandmarker;
    if (this.mpLoadPromise) return this.mpLoadPromise;
    this.mpLoadPromise = (async () => {
      try {
        const vision = await import('@mediapipe/tasks-vision');
        const fileset = await vision.FilesetResolver.forVisionTasks(this.MP_WASM_URL);
        this.mpFaceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: this.MP_MODEL_URL,
            delegate: 'CPU'
          },
          runningMode: 'IMAGE',
          numFaces: 2,
          outputFaceBlendshapes: true
        });
        return this.mpFaceLandmarker;
      } catch (err) {
        console.warn('Camera model unavailable', err);
        this.mpLoadPromise = null;
        this.mpFaceLandmarker = null;
        return null;
      }
    })();
    return this.mpLoadPromise;
  }

  async ensureModelsLoaded(): Promise<boolean> {
    if (this.modelsLoaded()) return true;
    if (this.scriptLoadPromise) return this.scriptLoadPromise;

    this.loadingModels.set(true);
    this.modelStatusText.set('Loading Face Recognition AI Models...');

    this.scriptLoadPromise = new Promise<boolean>(async (resolve) => {
      try {
        if (typeof faceapi === 'undefined') {
          await this.loadExternalScript(this.SCRIPT_URL);
        }
        if (typeof faceapi !== 'undefined') {
          try {
            if (faceapi.tf?.setBackend) {
              try {
                await faceapi.tf.setBackend('webgl');
                await faceapi.tf.ready();
              } catch {
                await faceapi.tf.setBackend('cpu');
                await faceapi.tf.ready();
              }
            }
          } catch {}
          await Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri(this.MODEL_URL),
            faceapi.nets.faceLandmark68Net.loadFromUri(this.MODEL_URL),
            faceapi.nets.faceRecognitionNet.loadFromUri(this.MODEL_URL)
          ]);
          this.modelsLoaded.set(true);
          this.loadingModels.set(false);
          this.modelStatusText.set('AI Face Recognition Ready');
          resolve(true);
          return;
        }
      } catch (err) {
        console.warn('Recognition model unavailable', err);
      }
      this.modelsLoaded.set(false);
      this.loadingModels.set(false);
      this.scriptLoadPromise = null;
      this.modelStatusText.set('Model unavailable. Retry.');
      resolve(false);
    });
    return this.scriptLoadPromise;
  }

  private loadExternalScript(src: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => resolve();
      script.onerror = (e) => { script.remove(); reject(e); };
      document.head.appendChild(script);
    });
  }

  /**
   * Starts webcam or mobile camera (supports 'user' front camera and 'environment' back camera)
   */
  async startCamera(videoElement: HTMLVideoElement, facingMode: 'user' | 'environment' = 'user'): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera API not supported on this device/browser.');
    }

    // Small pause when switching front <-> back so Android camera HAL releases cleanly
    if (videoElement.srcObject) {
      try {
        (videoElement.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      } catch {}
      videoElement.srcObject = null;
      await new Promise((r) => setTimeout(r, 150));
    }

    // Ensure mobile WebView / iOS plays inline without freezing
    videoElement.setAttribute('playsinline', 'true');
    videoElement.setAttribute('webkit-playsinline', 'true');
    videoElement.muted = true;
    videoElement.autoplay = true;

    const attempts: MediaStreamConstraints[] = [
      { video: { facingMode: { exact: facingMode }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
      { video: { facingMode: { ideal: facingMode }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
      { video: { facingMode: facingMode }, audio: false },
      { video: true, audio: false }
    ];

    let stream: MediaStream | null = null;
    let lastErr: any = null;
    for (const c of attempts) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(c);
        break;
      } catch (err) {
        lastErr = err;
        if ((err as Error).name === 'NotAllowedError') break;
      }
    }
    if (!stream) {
      throw lastErr || new Error('Could not open camera. Please grant Camera permission.');
    }

    videoElement.srcObject = stream;
    try {
      await videoElement.play();
    } catch {
      // Wait briefly for metadata then retry play once on Android WebView
      await new Promise((r) => setTimeout(r, 120));
      await videoElement.play().catch(() => {});
    }
    return stream;
  }

  /**
   * Stops an active camera MediaStream
   */
  stopCamera(stream: MediaStream | null | undefined, videoElement?: HTMLVideoElement | null): void {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    if (videoElement) {
      videoElement.srcObject = null;
    }
  }

  async scanLive(video: HTMLVideoElement, purpose: ScanPurpose,
    update: (message: string, step: ScanStep, progress: number, total: number) => void, cancelled = () => false): Promise<LiveCapture> {
    const stream = video.srcObject;
    const needsDescriptor = purpose === 'enroll' || purpose === 'kiosk';
    const [mp, challenge, ready] = await Promise.all([
      this.ensureMediaPipeLoaded(),
      firstValueFrom(this.http.post<{id: string, steps: ScanStep[]}>(this.baseUrl + '/challenge',
        { purpose, supportsBlinkOnly: true }).pipe(timeout(8000))),
      needsDescriptor ? this.ensureModelsLoaded() : true
    ]);
    if (!mp || !ready) throw new Error('Camera model unavailable. Open the app again.');
    const total = challenge.steps.length;
    const blinkOnly = total === 3 && challenge.steps.join(',') === 'front,blink,front';
    if (total !== 5 && (!blinkOnly || needsDescriptor)) throw new Error('Please start a new scan.');
    const frames: string[] = [];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    let lastTime = -1;
    const deadline = performance.now() + 35000;
    let nextFrame = 0;
    let lastPrompt = '';
    const prompt = (step: ScanStep) => {
      // The two open-eye frames are automatic. Give one continuous visual and voice cue.
      if (blinkOnly && step === 'front') step = 'blink';
      const key = blinkOnly ? step : step + frames.length;
      if (key === lastPrompt) return;
      lastPrompt = key;
      const mirrored = getComputedStyle(video).transform.startsWith('matrix(-1');
      const display = !mirrored ? step : step === 'left' ? 'right' : step === 'right' ? 'left' : step;
      update(scanPrompts[display], display, frames.length, total);
    };
    const stopped = () => cancelled() || video.srcObject !== stream || !video.isConnected;
    while (frames.length < total) {
      if (stopped()) throw new Error('Scan cancelled.');
      if (performance.now() > deadline) throw new Error('Try again with light on your face.');
      // Keep the UI responsive on low-end phones without missing short blinks.
      await new Promise(resolve => setTimeout(resolve, Math.max(5, nextFrame - performance.now())));
      nextFrame = performance.now() + (challenge.steps[frames.length] === 'blink' ? 35 : 65);
      if (video.readyState < 2 || !video.videoWidth || video.currentTime === lastTime) continue;
      lastTime = video.currentTime;
      const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.round(video.videoWidth * scale), h = Math.round(video.videoHeight * scale);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.drawImage(video, 0, 0, w, h);
      const result = mp.detect(canvas);
      const step = challenge.steps[frames.length];
      const state = readPose(result, step);
      prompt(state.prompt);
      if (!state.ready) continue;
      frames.push(canvas.toDataURL('image/jpeg', 0.86));
    }
    prompt('checking');
    const descriptor: number[] = [];
    if (needsDescriptor) {
      // Extract from the captured frames, never from a different person entering the camera later.
      for (const i of purpose === 'enroll' ? [0, 2, 4] : [0]) {
        const image = new Image();
        image.src = frames[i];
        await image.decode();
        const det = await faceapi.detectSingleFace(image,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
          .withFaceLandmarks(false).withFaceDescriptor();
        if (det?.descriptor?.length !== 128) throw new Error('Move closer and try again.');
        for (let j = 0; j < 128; j++) descriptor[j] = (descriptor[j] || 0) + det.descriptor[j] / (purpose === 'enroll' ? 3 : 1);
      }
    }
    if (stopped()) throw new Error('Scan cancelled.');
    return { descriptor, photoDataUrl: frames[0], proof: { id: challenge.id, frames } };
  }

  async extractMultipleFaceDescriptors(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    overlayCanvas?: HTMLCanvasElement | null
  ): Promise<{ faces: FaceExtractionResult[]; fullPhotoDataUrl: string }> {
    await this.ensureModelsLoaded();

    let srcWidth = 640;
    let srcHeight = 480;
    if (source instanceof HTMLVideoElement) {
      srcWidth = source.videoWidth || 640;
      srcHeight = source.videoHeight || 480;
    } else if (source instanceof HTMLImageElement) {
      srcWidth = source.naturalWidth || source.width || 640;
      srcHeight = source.naturalHeight || source.height || 480;
    } else if (source instanceof HTMLCanvasElement) {
      srcWidth = source.width || 640;
      srcHeight = source.height || 480;
    }

    // Create an offscreen high-res canvas of the group frame (max 1600px wide for multi-face detection)
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight, 1));
    const workWidth = Math.max(320, Math.round(srcWidth * scale));
    const workHeight = Math.max(240, Math.round(srcHeight * scale));

    const workCanvas = document.createElement('canvas');
    workCanvas.width = workWidth;
    workCanvas.height = workHeight;
    const workCtx = workCanvas.getContext('2d');
    if (workCtx) {
      // Slightly enhance contrast/brightness for indoor backlit group photos
      workCtx.filter = 'contrast(1.08) brightness(1.06)';
      workCtx.drawImage(source, 0, 0, workWidth, workHeight);
      workCtx.filter = 'none';
    }

    const fullPhotoDataUrl = workCanvas.toDataURL('image/jpeg', 0.85);

    if (overlayCanvas) {
      overlayCanvas.width = workWidth;
      overlayCanvas.height = workHeight;
      const oCtx = overlayCanvas.getContext('2d');
      if (oCtx) {
        oCtx.clearRect(0, 0, workWidth, workHeight);
        oCtx.drawImage(workCanvas, 0, 0, workWidth, workHeight);
      }
    }

    const results: FaceExtractionResult[] = [];

    if (typeof faceapi !== 'undefined' && faceapi.nets?.faceRecognitionNet?.isLoaded) {
      try {
        let detections: any[] = [];

        // 1. Primary Multi-Face Detector: SSD MobileNet V1 (much higher accuracy on small/tilted faces in full-body group photos)
        if (faceapi.nets?.ssdMobilenetv1?.isLoaded) {
          detections = await faceapi
            .detectAllFaces(workCanvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.24, maxResults: 30 }))
            .withFaceLandmarks(false)
            .withFaceDescriptors();
        }

        // 2. Fallback / Supplement with TinyFaceDetector if SSD found fewer faces
        if (!detections || detections.length === 0) {
          detections = await faceapi
            .detectAllFaces(workCanvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.22 }))
            .withFaceLandmarks(false)
            .withFaceDescriptors();
        }

        if (Array.isArray(detections) && detections.length > 0) {
          // Sort detected faces left-to-right for natural visual order
          detections.sort((a: any, b: any) => a.detection.box.x - b.detection.box.x);

          for (const det of detections) {
            const rawBox = det.detection.box;
            const box = {
              x: Math.max(0, Math.round(rawBox.x)),
              y: Math.max(0, Math.round(rawBox.y)),
              width: Math.round(rawBox.width),
              height: Math.round(rawBox.height)
            };

            const faceThumb = this.cropFaceThumbnail(workCanvas, box);
            results.push({
              descriptor: Array.from(det.descriptor as Float32Array).map((n) => Number(n.toFixed(6))),
              photoDataUrl: faceThumb,
              confidence: Number((det.detection.score * 100).toFixed(1)),
              box
            });
          }
        }
      } catch (err) {
        console.warn('Multi-face detection error:', err);
      }
    }

    return { faces: results, fullPhotoDataUrl };
  }

  /**
   * Draws labeled bounding boxes on a group photo canvas after backend matching completes
   */
  drawGroupPhotoResultsOverlay(
    canvas: HTMLCanvasElement,
    baseImageDataUrl: string,
    results: Array<{
      faceIndex: number;
      matched: boolean;
      employeeName?: string;
      employeeCode?: string;
      action?: string;
      confidence?: number;
      box?: { x: number; y: number; width: number; height: number };
    }>
  ): void {
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      results.forEach((item, idx) => {
        if (!item.box) return;
        const { x, y, width, height } = item.box;
        const isMatched = item.matched;
        const color = isMatched ? '#10b981' : '#f59e0b';

        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(3, Math.round(canvas.width / 280));
        ctx.strokeRect(x, y, width, height);

        const badgeText = isMatched
          ? `${idx + 1}. ${item.employeeName} (${item.action})`
          : `${idx + 1}. Unknown`;

        ctx.font = `bold ${Math.max(12, Math.round(canvas.width / 65))}px Inter, sans-serif`;
        const textWidth = ctx.measureText(badgeText).width;
        const pillH = Math.max(22, Math.round(canvas.width / 42));
        const pillY = Math.max(0, y - pillH - 2);

        ctx.fillStyle = isMatched ? 'rgba(6, 95, 70, 0.92)' : 'rgba(180, 83, 9, 0.92)';
        ctx.fillRect(x, pillY, textWidth + 14, pillH);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(badgeText, x + 7, pillY + pillH - 6);
      });
    };
    img.src = baseImageDataUrl;
  }

  private cropFaceThumbnail(
    sourceCanvas: HTMLCanvasElement,
    box: { x: number; y: number; width: number; height: number }
  ): string {
    const padX = Math.round(box.width * 0.25);
    const padY = Math.round(box.height * 0.25);
    const sx = Math.max(0, box.x - padX);
    const sy = Math.max(0, box.y - padY);
    const sw = Math.min(sourceCanvas.width - sx, box.width + padX * 2);
    const sh = Math.min(sourceCanvas.height - sy, box.height + padY * 2);

    const thumb = document.createElement('canvas');
    thumb.width = 140;
    thumb.height = 140;
    const tCtx = thumb.getContext('2d');
    if (!tCtx) return '';
    tCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, 140, 140);
    return thumb.toDataURL('image/jpeg', 0.8);
  }

  /**
   * Gets live GPS coordinates + human-readable address from browser / mobile device
   */
  getCurrentPosition(forceRefresh = false, includeAddress = true): Promise<GeoCoordinates> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser.'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const latitude = Number(pos.coords.latitude.toFixed(6));
          const longitude = Number(pos.coords.longitude.toFixed(6));
          if (!Number.isFinite(pos.coords.accuracy) || pos.coords.accuracy < 0) {
            reject(new Error('Wait for a valid GPS accuracy reading.'));
            return;
          }
          const accuracy = Math.ceil(pos.coords.accuracy);
          const address = includeAddress ? await this.reverseGeocode(latitude, longitude) : undefined;
          resolve({
            latitude,
            longitude,
            accuracy,
            address
          });
        },
        (err) => {
          let msg = 'Unable to retrieve your location. Please allow GPS / Location access.';
          if (err.code === err.PERMISSION_DENIED) {
            msg = 'Location permission denied! Please allow Location access in your browser settings.';
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            msg = 'GPS position unavailable. Please ensure Location / GPS is turned on.';
          } else if (err.code === err.TIMEOUT) {
            msg = 'Location request timed out. Retrying with network location...';
          }
          reject(new Error(msg));
        },
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: forceRefresh ? 0 : 5000
        }
      );
    });
  }

  /**
   * Resolves latitude & longitude into a readable area / city / street address
   */
  async reverseGeocode(lat: number, lng: number): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        { headers: { 'Accept-Language': 'en' }, signal: controller.signal }
      );
      if (!resp.ok) return `${lat}, ${lng}`;
      const data = await resp.json();
      if (data?.address) {
        const a = data.address;
        const parts = [
          a.road || a.neighbourhood || a.suburb || a.industrial || a.commercial,
          a.suburb && a.suburb !== a.road ? a.suburb : (a.village || a.town),
          a.city || a.state_district || a.county
        ].filter(Boolean);
        if (parts.length > 0) {
          return parts.slice(0, 3).join(', ');
        }
      }
      if (data?.display_name) {
        return data.display_name.split(',').slice(0, 3).join(',').trim();
      }
    } catch {
      // Fallback to coordinates if offline or timed out
    } finally {
      clearTimeout(timer);
    }
    return `${lat}, ${lng}`;
  }

  /**
   * Plays a pleasant confirmation beep when an employee is scanned in Kiosk mode
   */
  playSuccessBeep(): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5
      osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.1); // D6
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => { void ctx.close(); };
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // Ignore audio errors if browser blocks autoplay
    }
  }

  // ─── Backend API Calls ─────────────────────────────────────────────────────

  getMyFaceStatus(date?: string): Observable<any> {
    const query = date ? `?date=${date}` : '';
    return this.http.get<any>(`${this.baseUrl}/my-status${query}`);
  }

  enrolMyFace(descriptor: number[], photoDataUrl: string, proof: LiveProof): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/enrol-self`, { descriptor, photoDataUrl, proof });
  }

  essFaceGeoPunch(payload: {
    proof: LiveProof;
    action: 'IN' | 'OUT';
    descriptor: number[];
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    photoDataUrl?: string;
    date?: string;
    time?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/ess-punch`, payload);
  }

  getBranchEmployeesForFaceAttendance(date?: string): Observable<any> {
    const query = date ? `?date=${date}` : '';
    return this.http.get<any>(`${this.baseUrl}/branch-employees${query}`);
  }

  enrolEmployeeFace(employeeId: string | number, descriptor: number[], photoDataUrl: string, proof: LiveProof): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/enrol-employee/${employeeId}`, {
      descriptor, proof,
      photoDataUrl
    });
  }

  kioskAutoScanPunch(payload: {
    proof: LiveProof;
    descriptor: number[];
    action?: 'AUTO' | 'IN' | 'OUT';
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    address?: string;
    photoDataUrl?: string;
    date?: string;
    time?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/kiosk-scan-punch`, payload);
  }

  groupPhotoScanPunch(payload: {
    faces: Array<{
      descriptor: number[];
      photoDataUrl?: string;
      confidence?: number;
      box?: { x: number; y: number; width: number; height: number };
    }>;
    action?: 'AUTO' | 'IN' | 'OUT';
    latitude?: number;
    longitude?: number;
    accuracy?: number;
    address?: string;
    groupPhotoDataUrl?: string;
    date?: string;
    time?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/group-photo-punch`, payload);
  }

  adminBulkPunchWithFace(payload: {
    proof: LiveProof;
    employeeIds: (string | number)[];
    action: 'IN' | 'OUT';
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    photoDataUrl?: string;
    date?: string;
    time?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/admin-bulk-punch`, payload);
  }

  getGeofences(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/geofences`);
  }

  saveGeofence(payload: {
    id?: number;
    branch_id?: number | null;
    name: string;
    latitude: number;
    longitude: number;
    radius_m: number;
    is_active?: boolean;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/geofences`, payload);
  }
}
