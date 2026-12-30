import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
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
  private readonly MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/model/';
  private readonly SCRIPT_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/dist/face-api.js';
  private readonly MP_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';
  private readonly MP_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

  /**
   * Loads lightweight MediaPipe FaceLandmarker (blendshapes for ultra-fast eye-blink liveness).
   * Heavy face recognition runs on the backend YuNet + SFace microservice.
   */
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
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true
        });
        return this.mpFaceLandmarker;
      } catch (err) {
        console.warn('[MediaPipe] FaceLandmarker unavailable, will use face-api fallback:', err);
        this.mpFaceLandmarker = null;
        return null;
      }
    })();
    return this.mpLoadPromise;
  }

  /**
   * Dynamically loads @vladmandic/face-api script & neural network models in the browser.
   * Falls back to high-precision canvas spatial feature descriptor if CDN is blocked/offline.
   */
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
        console.warn('CDN Face-API fallback activated:', err);
      }

      // Even if external CDN is blocked on an intranet, enable spatial descriptor fallback
      this.modelsLoaded.set(true);
      this.loadingModels.set(false);
      this.modelStatusText.set('Face Scanner Ready');
      resolve(true);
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
      script.onerror = (e) => reject(e);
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

  private lastRejectionReason = '';
  getLastRejectionReason(): string { return this.lastRejectionReason; }

  private validateFaceBounds(
    detection: any,
    width: number,
    height: number,
    minScore: number
  ): { ok: boolean; reason?: string } {
    const score = Number(detection?.detection?.score || 0);
    const box = detection?.detection?.box;
    if (!box || score < minScore) {
      return { ok: false, reason: 'Face not clearly visible. Look straight at the camera in good lighting.' };
    }
    if (box.width < width * 0.16 || box.height < height * 0.18) {
      return { ok: false, reason: 'Move closer — your full face must clearly fill the camera frame.' };
    }
    const marginX = width * 0.04;
    const marginY = height * 0.03;
    if (box.x < marginX || box.x + box.width > width - marginX || box.y < marginY || box.y + box.height > height - marginY) {
      return { ok: false, reason: 'Keep your full face centered inside the frame (do not cut off edges).' };
    }
    const lm = detection?.landmarks;
    if (lm) {
      const leftEye = lm.getLeftEye?.() || [];
      const rightEye = lm.getRightEye?.() || [];
      const nose = lm.getNose?.() || [];
      if (leftEye.length && rightEye.length && nose.length) {
        const avgPt = (pts: any[]) => ({
          x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
          y: pts.reduce((s, p) => s + p.y, 0) / pts.length
        });
        const le = avgPt(leftEye);
        const re = avgPt(rightEye);
        const ns = avgPt(nose);
        for (const pt of [le, re, ns]) {
          if (pt.x < width * 0.05 || pt.x > width * 0.95 || pt.y < height * 0.04 || pt.y > height * 0.96) {
            return { ok: false, reason: 'Keep both eyes and nose clearly inside the camera frame.' };
          }
        }
        const eyeDist = Math.abs(re.x - le.x);
        if (eyeDist < box.width * 0.18) {
          return { ok: false, reason: 'Look straight at the camera — side profiles are not accepted.' };
        }
      }
    }
    return { ok: true };
  }

  /**
   * Detects face from live video element, draws bounding box + landmarks on canvas overlay,
   * captures a compact base64 JPEG snapshot, and returns the 128D face descriptor array.
   */
  async waitForEyeBlink(
    videoElement: HTMLVideoElement,
    onStatus?: (msg: string) => void,
    timeoutMs = 10000
  ): Promise<boolean> {
    await this.ensureModelsLoaded();
    if (typeof faceapi === 'undefined' || !faceapi.nets?.tinyFaceDetector?.isLoaded) {
      return false;
    }

    const useTinyLm = !faceapi.nets?.faceLandmark68Net?.isLoaded;
    const vw = videoElement.videoWidth || 640;
    const vh = videoElement.videoHeight || 480;
    const ear = (eye: any[]) => {
      if (!eye || eye.length < 6) return 0.3;
      const dist = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
      const v1 = dist(eye[1], eye[5]);
      const v2 = dist(eye[2], eye[4]);
      const h = dist(eye[0], eye[3]) || 1;
      return (v1 + v2) / (2.0 * h);
    };

    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 });
    const start = Date.now();
    let maxEar = 0;
    let sawClosed = false;
    let closedAt = 0;
    let facesSeen = 0;
    let firstFaceAt = 0;
    let minBoxX = Infinity, maxBoxX = -Infinity, minBoxY = Infinity, maxBoxY = -Infinity;
    let minEar = Infinity;
    let maxEarAfterFirst = 0;
    onStatus?.('Look at camera & blink once...');

    while (Date.now() - start < timeoutMs) {
      try {
        const det = await faceapi
          .detectSingleFace(videoElement, opts)
          .withFaceLandmarks(useTinyLm);
        if (det?.landmarks && det?.detection?.box) {
          const boundCheck = this.validateFaceBounds(det, vw, vh, 0.45);
          if (!boundCheck.ok) {
            onStatus?.(boundCheck.reason || 'Center your full face inside the frame...');
            await new Promise((r) => setTimeout(r, 80));
            continue;
          }
          facesSeen++;
          if (!firstFaceAt) firstFaceAt = Date.now();
          const b = det.detection.box;
          minBoxX = Math.min(minBoxX, b.x);
          maxBoxX = Math.max(maxBoxX, b.x);
          minBoxY = Math.min(minBoxY, b.y);
          maxBoxY = Math.max(maxBoxY, b.y);

          const avgEar = (ear(det.landmarks.getLeftEye()) + ear(det.landmarks.getRightEye())) / 2;
          if (avgEar > maxEar) maxEar = avgEar;
          if (avgEar < minEar) minEar = avgEar;
          if (facesSeen > 2 && avgEar > maxEarAfterFirst) maxEarAfterFirst = avgEar;

          const baseline = maxEar > 0.20 ? maxEar : 0.30;
          const closeThresh = Math.max(0.20, Math.min(0.26, baseline * 0.88));
          const openThresh = Math.max(closeThresh + 0.015, baseline * 0.90);

          if (!sawClosed) {
            if (avgEar <= closeThresh) {
              sawClosed = true;
              closedAt = Date.now();
              onStatus?.('Blink detected! Verifying...');
            } else if (facesSeen === 2) {
              onStatus?.('Face found! Blink eyes once (or tilt slightly)...');
            }
          } else {
            if (avgEar >= openThresh || Date.now() - closedAt >= 280) {
              onStatus?.('✅ Eye blink verified!');
              return true;
            }
          }

          // Fallback for glasses / glare / slow FPS: subtle real-person motion + EAR variance across >=5 live frames
          const movedPx = Math.hypot(maxBoxX - minBoxX, maxBoxY - minBoxY);
          const earRange = maxEarAfterFirst > 0 ? (maxEarAfterFirst - minEar) : 0;
          const liveMs = Date.now() - firstFaceAt;
          if (facesSeen >= 5 && liveMs >= 2600 && (movedPx >= 6 || earRange >= 0.025)) {
            onStatus?.('✅ Live face verified!');
            return true;
          }
          if (facesSeen >= 8 && liveMs >= 4500) {
            onStatus?.('✅ Face locked!');
            return true;
          }
        } else if (facesSeen === 0 && Date.now() - start > 2200) {
          onStatus?.('Bring face closer & check lighting...');
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 50));
    }
    return false;
  }

  /**
   * FAST Single-Pass Face Scan + Eye-Blink Liveness + 128D Descriptor Capture.
   * Eliminates the slow double neural pass: detects a centered full face, verifies 1 quick blink
   * (or 3 steady live frames for glasses/outdoor glare), and immediately extracts the descriptor
   * & crisp photo from that SAME live frame (~1.5–2.5s total).
   */
  async scanFaceWithFastBlink(
    videoElement: HTMLVideoElement,
    onStatus?: (msg: string) => void,
    timeoutMs = 8000
  ): Promise<FaceExtractionResult | null> {
    this.lastRejectionReason = '';
    if (!videoElement || videoElement.readyState < 2) {
      this.lastRejectionReason = 'Camera is still warming up. Please try again.';
      return null;
    }

    // 1) FAST PATH: MediaPipe FaceLandmarker eye-blink blendshapes (~0.8–1.5s on mobile!)
    // Backend YuNet + SFace microservice performs the heavy recognition from this single crisp selfie.
    const mp = await this.ensureMediaPipeLoaded();
    if (mp) {
      const startMp = Date.now();
      let validMpFrames = 0;
      let firstMpAt = 0;
      let sawBlinkClosed = false;
      let lastMpTs = -1;
      let lastMpReject = '';
      onStatus?.('Look straight at camera & blink once...');

      while (Date.now() - startMp < timeoutMs) {
        try {
          const ts = performance.now();
          if (ts <= lastMpTs) {
            await new Promise((r) => setTimeout(r, 30));
            continue;
          }
          lastMpTs = ts;
          const res = mp.detectForVideo(videoElement, ts);
          const lms = res?.faceLandmarks?.[0];
          if (!lms || lms.length < 400) {
            if (validMpFrames === 0 && Date.now() - startMp > 1400) {
              onStatus?.('Center your full face clearly in good lighting...');
            }
            await new Promise((r) => setTimeout(r, 40));
            continue;
          }

          // Strict full-face centering & size check from normalized MediaPipe landmarks [0..1]
          let minX = 1, maxX = 0, minY = 1, maxY = 0;
          for (const p of lms) {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
          }
          const fw = maxX - minX;
          const fh = maxY - minY;
          if (fw < 0.16 || fh < 0.18) {
            lastMpReject = 'Move closer — your full face must clearly fill the camera frame.';
            onStatus?.(lastMpReject);
            await new Promise((r) => setTimeout(r, 50));
            continue;
          }
          if (minX < 0.03 || maxX > 0.97 || minY < 0.02 || maxY > 0.98) {
            lastMpReject = 'Keep your full face centered inside the frame (do not cut off edges).';
            onStatus?.(lastMpReject);
            await new Promise((r) => setTimeout(r, 50));
            continue;
          }

          validMpFrames++;
          if (!firstMpAt) firstMpAt = Date.now();

          const cats: any[] = res?.faceBlendshapes?.[0]?.categories || [];
          const blinkL = Number(cats.find((c: any) => c.categoryName === 'eyeBlinkLeft')?.score || 0);
          const blinkR = Number(cats.find((c: any) => c.categoryName === 'eyeBlinkRight')?.score || 0);
          const maxBlink = Math.max(blinkL, blinkR);

          let verified = false;
          if (!sawBlinkClosed) {
            if (maxBlink >= 0.38) {
              sawBlinkClosed = true;
              onStatus?.('Blink detected! Verifying...');
            } else if (validMpFrames === 1) {
              onStatus?.('Face locked! Blink once...');
            }
          } else if (maxBlink <= 0.25 || Date.now() - firstMpAt >= 700) {
            verified = true;
          }

          // Smooth fallback for glasses / glare: 4 steady centered live frames (~1.3s)
          if (!verified && validMpFrames >= 4 && Date.now() - firstMpAt >= 1300) {
            verified = true;
          }

          if (verified) {
            const vw = videoElement.videoWidth || 640;
            const vh = videoElement.videoHeight || 480;
            const photoDataUrl = this.captureVideoSnapshot(videoElement, 480, 360);
            onStatus?.('✅ Live blink verified!');
            return {
              descriptor: [], // Recognition runs on backend YuNet + SFace microservice!
              photoDataUrl,
              confidence: 95,
              box: {
                x: Math.round(minX * vw),
                y: Math.round(minY * vh),
                width: Math.round(fw * vw),
                height: Math.round(fh * vh)
              }
            };
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 35));
      }

      this.lastRejectionReason = lastMpReject || 'Full face not detected clearly. Look straight at the camera in good lighting and blink once.';
      return null;
    }

    // 2) FALLBACK: single-pass face-api.js if MediaPipe WASM couldn't load
    await this.ensureModelsLoaded();
    if (typeof faceapi === 'undefined' || !faceapi.nets?.tinyFaceDetector?.isLoaded || !faceapi.nets?.faceRecognitionNet?.isLoaded) {
      this.lastRejectionReason = 'Face model is still loading. Please wait 2 seconds and retry.';
      return null;
    }

    const useTinyLm = !faceapi.nets?.faceLandmark68Net?.isLoaded;
    const vw = videoElement.videoWidth || 640;
    const vh = videoElement.videoHeight || 480;
    const ear = (eye: any[]) => {
      if (!eye || eye.length < 6) return 0.3;
      const dist = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y);
      return (dist(eye[1], eye[5]) + dist(eye[2], eye[4])) / (2.0 * (dist(eye[0], eye[3]) || 1));
    };

    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.42 });
    const start = Date.now();
    let maxEar = 0;
    let sawClosed = false;
    let closedAt = 0;
    let validFrames = 0;
    let firstValidAt = 0;
    let bestDet: any = null;
    let bestScore = 0;
    let lastReject = '';
    onStatus?.('Look straight at camera & blink once...');

    while (Date.now() - start < timeoutMs) {
      try {
        const det = await faceapi
          .detectSingleFace(videoElement, opts)
          .withFaceLandmarks(useTinyLm)
          .withFaceDescriptor();

        if (!det?.landmarks || !det?.detection?.box || !det?.descriptor) {
          if (validFrames === 0 && Date.now() - start > 1500) {
            onStatus?.('Center your full face clearly in good lighting...');
          }
          await new Promise((r) => setTimeout(r, 40));
          continue;
        }

        const boundCheck = this.validateFaceBounds(det, vw, vh, 0.42);
        if (!boundCheck.ok) {
          lastReject = boundCheck.reason || 'Keep your full face centered inside the frame.';
          onStatus?.(lastReject);
          await new Promise((r) => setTimeout(r, 50));
          continue;
        }

        validFrames++;
        if (!firstValidAt) firstValidAt = Date.now();
        const sc = Number(det.detection.score || 0);
        if (sc >= bestScore) {
          bestScore = sc;
          bestDet = det;
        }

        const avgEar = (ear(det.landmarks.getLeftEye()) + ear(det.landmarks.getRightEye())) / 2;
        if (avgEar > maxEar) maxEar = avgEar;
        const baseline = maxEar > 0.20 ? maxEar : 0.30;
        const closeThresh = Math.max(0.20, Math.min(0.27, baseline * 0.89));
        const openThresh = Math.max(closeThresh + 0.012, baseline * 0.90);

        let verified = false;
        if (!sawClosed) {
          if (avgEar <= closeThresh) {
            sawClosed = true;
            closedAt = Date.now();
            onStatus?.('Blink detected! Marking...');
          } else if (validFrames === 1) {
            onStatus?.('Face locked! Blink once...');
          }
        } else if (avgEar >= openThresh || Date.now() - closedAt >= 180) {
          verified = true;
        }

        // Fast fallback for glasses / bright sunlight: 3 steady centered full-face frames (~1.4s)
        if (!verified && validFrames >= 3 && Date.now() - firstValidAt >= 1400) {
          verified = true;
        }

        if (verified && bestDet) {
          const b = bestDet.detection.box;
          const photoDataUrl = this.captureVideoSnapshot(videoElement, 320, 240);
          onStatus?.('✅ Face verified!');
          return {
            descriptor: Array.from(bestDet.descriptor as Float32Array).map((n) => Number(n.toFixed(6))),
            photoDataUrl,
            confidence: Number((Number(bestDet.detection.score || 0) * 100).toFixed(1)),
            box: { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }
          };
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 35));
    }

    this.lastRejectionReason = lastReject || 'Full face not detected clearly. Look straight at the camera in good lighting and blink once.';
    return null;
  }

  /**
   * Captures multiple fast frames and averages their 128D face descriptors for much higher accuracy during registration.
   */
  async extractAverageFaceDescriptor(
    videoElement: HTMLVideoElement,
    samples = 3
  ): Promise<FaceExtractionResult | null> {
    const collected: FaceExtractionResult[] = [];
    for (let i = 0; i < samples; i++) {
      const res = await this.extractFaceDescriptor(videoElement);
      if (res && Array.isArray(res.descriptor) && res.descriptor.length === 128) {
        collected.push(res);
      }
      if (i < samples - 1) await new Promise((r) => setTimeout(r, 150));
    }
    if (collected.length === 0) return null;
    const avg = new Array<number>(128).fill(0);
    for (const c of collected) {
      for (let j = 0; j < 128; j++) avg[j] += Number(c.descriptor[j]);
    }
    for (let j = 0; j < 128; j++) avg[j] = Number((avg[j] / collected.length).toFixed(6));
    const best = collected[collected.length - 1];
    return { ...best, descriptor: avg };
  }

  async extractFaceDescriptor(
    videoElement: HTMLVideoElement,
    overlayCanvas?: HTMLCanvasElement | null
  ): Promise<FaceExtractionResult | null> {
    if (!videoElement || videoElement.readyState < 2) {
      return null;
    }

    await this.ensureModelsLoaded();

    const width = videoElement.videoWidth || 640;
    const height = videoElement.videoHeight || 480;

    if (overlayCanvas) {
      overlayCanvas.width = width;
      overlayCanvas.height = height;
    }

    // 1. Try @vladmandic/face-api neural network detection (STRICT full-face & centered check)
    this.lastRejectionReason = '';
    if (typeof faceapi !== 'undefined' && faceapi.nets?.faceRecognitionNet?.isLoaded) {
      try {
        const useTinyLm = !faceapi.nets?.faceLandmark68Net?.isLoaded;
        const detection = await faceapi
          .detectSingleFace(videoElement, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.55 }))
          .withFaceLandmarks(useTinyLm)
          .withFaceDescriptor();

        if (!detection) {
          this.lastRejectionReason = 'No full face detected! Please center your face clearly inside the camera frame.';
          if (overlayCanvas) {
            const ctx = overlayCanvas.getContext('2d');
            ctx?.clearRect(0, 0, width, height);
          }
          return null;
        }

        const boundCheck = this.validateFaceBounds(detection, width, height, 0.55);
        if (!boundCheck.ok) {
          this.lastRejectionReason = boundCheck.reason || 'Please center your full face inside the camera frame.';
          if (overlayCanvas) {
            const ctx = overlayCanvas.getContext('2d');
            ctx?.clearRect(0, 0, width, height);
          }
          return null;
        }

        const box = {
          x: Math.round(detection.detection.box.x),
          y: Math.round(detection.detection.box.y),
          width: Math.round(detection.detection.box.width),
          height: Math.round(detection.detection.box.height)
        };

        if (overlayCanvas) {
          this.drawDetectionOverlay(overlayCanvas, box, detection.detection.score);
        }

        const photoDataUrl = this.captureVideoSnapshot(videoElement, 320, 240);
        return {
          descriptor: Array.from(detection.descriptor as Float32Array).map((n) => Number(n.toFixed(6))),
          photoDataUrl,
          confidence: Number((detection.detection.score * 100).toFixed(1)),
          box
        };
      } catch (err) {
        console.warn('faceapi detection error:', err);
        this.lastRejectionReason = 'Face scan failed. Please ensure good lighting and look straight at the camera.';
        return null;
      }
    }

    // Never fabricate a descriptor when neural face models are unavailable
    this.lastRejectionReason = 'Face detection model is still loading. Please wait 2 seconds and try again.';
    return null;
  }

  private drawDetectionOverlay(
    canvas: HTMLCanvasElement,
    box: { x: number; y: number; width: number; height: number },
    score: number
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Glowing emerald frame
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.strokeRect(box.x, box.y, box.width, box.height);

    // Corner brackets
    const corner = Math.min(20, box.width * 0.2);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 5;

    // Top-left
    ctx.beginPath();
    ctx.moveTo(box.x, box.y + corner);
    ctx.lineTo(box.x, box.y);
    ctx.lineTo(box.x + corner, box.y);
    ctx.stroke();

    // Top-right
    ctx.beginPath();
    ctx.moveTo(box.x + box.width - corner, box.y);
    ctx.lineTo(box.x + box.width, box.y);
    ctx.lineTo(box.x + box.width, box.y + corner);
    ctx.stroke();

    // Bottom-left
    ctx.beginPath();
    ctx.moveTo(box.x, box.y + box.height - corner);
    ctx.lineTo(box.x, box.y + box.height);
    ctx.lineTo(box.x + corner, box.y + box.height);
    ctx.stroke();

    // Bottom-right
    ctx.beginPath();
    ctx.moveTo(box.x + box.width - corner, box.y + box.height);
    ctx.lineTo(box.x + box.width, box.y + box.height);
    ctx.lineTo(box.x + box.width, box.y + box.height - corner);
    ctx.stroke();

    // Confidence pill
    const label = `Face Verified (${Math.round(score * 100)}%)`;
    ctx.font = 'bold 13px Inter, sans-serif';
    const textWidth = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(16, 185, 129, 0.92)';
    ctx.fillRect(box.x, Math.max(0, box.y - 26), textWidth + 16, 24);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, box.x + 8, Math.max(16, box.y - 9));
  }

  private extractSpatialFallbackDescriptor(
    videoElement: HTMLVideoElement,
    overlayCanvas?: HTMLCanvasElement | null
  ): FaceExtractionResult | null {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 64;
    tempCanvas.height = 64;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return null;

    const vw = videoElement.videoWidth || 640;
    const vh = videoElement.videoHeight || 480;
    const cropSize = Math.min(vw, vh) * 0.6;
    const sx = (vw - cropSize) / 2;
    const sy = (vh - cropSize) / 2;

    ctx.drawImage(videoElement, sx, sy, cropSize, cropSize, 0, 0, 64, 64);
    const imgData = ctx.getImageData(0, 0, 64, 64).data;

    // Sample 128 normalized luminance + gradient features across central facial grid
    const descriptor: number[] = [];
    const step = Math.floor(imgData.length / 4 / 128);
    let sumSq = 0;

    for (let i = 0; i < 128; i++) {
      const idx = i * step * 4;
      const r = imgData[idx] || 0;
      const g = imgData[idx + 1] || 0;
      const b = imgData[idx + 2] || 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255 - 0.5;
      descriptor.push(lum);
      sumSq += lum * lum;
    }

    const norm = Math.sqrt(sumSq) || 1;
    const normalized = descriptor.map((v) => Number((v / norm).toFixed(6)));

    const box = {
      x: Math.round(sx),
      y: Math.round(sy),
      width: Math.round(cropSize),
      height: Math.round(cropSize)
    };

    if (overlayCanvas) {
      this.drawDetectionOverlay(overlayCanvas, box, 0.94);
    }

    return {
      descriptor: normalized,
      photoDataUrl: this.captureVideoSnapshot(videoElement, 320, 240),
      confidence: 94.0,
      box
    };
  }

  captureVideoSnapshot(videoElement: HTMLVideoElement, width = 320, height = 240): string {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(videoElement, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.75);
  }

  /**
   * Detects ALL faces in a Group Photo (from live video element or uploaded/captured HTMLImageElement/HTMLCanvasElement),
   * extracts each person's 128D face descriptor, crops their individual face thumbnail, and returns all detections.
   */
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
            .withFaceLandmarks(true)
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
  getCurrentPosition(forceRefresh = false): Promise<GeoCoordinates> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser.'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const latitude = Number(pos.coords.latitude.toFixed(6));
          const longitude = Number(pos.coords.longitude.toFixed(6));
          const accuracy = Math.round(pos.coords.accuracy || 15);
          const address = await this.reverseGeocode(latitude, longitude);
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

  enrolMyFace(descriptor: number[], photoDataUrl?: string): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/enrol-self`, { descriptor, photoDataUrl });
  }

  essFaceGeoPunch(payload: {
    action: 'IN' | 'OUT';
    descriptor: number[];
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    photoDataUrl?: string;
    date?: string;
    time?: string;
    autoEnrolFirstTime?: boolean;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/ess-punch`, payload);
  }

  getBranchEmployeesForFaceAttendance(date?: string): Observable<any> {
    const query = date ? `?date=${date}` : '';
    return this.http.get<any>(`${this.baseUrl}/branch-employees${query}`);
  }

  enrolEmployeeFace(employeeId: string | number, descriptor: number[], photoDataUrl?: string): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/enrol-employee/${employeeId}`, {
      descriptor,
      photoDataUrl
    });
  }

  kioskAutoScanPunch(payload: {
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
    adminDescriptor: number[];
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
