// Camera helpers for QR (ID card) attendance and face attendance.
// QR: uses the phone's built-in BarcodeDetector (Android WebView) and falls back to jsQR, loaded on first use.
// Face: face-api (TensorFlow.js) is loaded on first use; nothing is added to the app download size.
// Face numbers (128 per face) are matched on the phone; photos are never uploaded.

const JSQR_URL = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
const FACE_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js';
const FACE_MODELS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model/';

const scripts = new Map<string, Promise<void>>();
function loadScript(src: string): Promise<void> {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise<void>((ok, bad) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => ok();
      s.onerror = () => { scripts.delete(src); bad(new Error('Could not load the scanner. Check the internet connection and try again.')); };
      document.head.appendChild(s);
    }));
  }
  return scripts.get(src)!;
}

/** Opens the back camera in a <video>. Returns a stop() function. */
export async function openCamera(video: HTMLVideoElement, facing: 'environment' | 'user' = 'environment'): Promise<() => void> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera is not available on this phone. Type the card code instead.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e: any) {
    throw new Error(e?.name === 'NotAllowedError' ? 'Camera permission was refused. Allow the camera for this app in phone Settings → Apps → Permissions.' : 'Could not open the camera.');
  }
  video.srcObject = stream;
  video.setAttribute('playsinline', 'true');
  video.muted = true;
  await video.play().catch(() => { /* autoplay may need the frame first */ });
  return () => { stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
}

type Reader = (src: HTMLVideoElement | HTMLCanvasElement) => Promise<string | null>;
let reader: Promise<Reader> | null = null;
/** A function that reads one QR code from the current video frame (or null). */
export function qrReader(): Promise<Reader> {
  if (!reader) reader = (async () => {
    const BD = (window as any).BarcodeDetector;
    if (BD) {
      try {
        const formats: string[] = await BD.getSupportedFormats?.() || ['qr_code'];
        if (formats.includes('qr_code')) {
          const det = new BD({ formats: ['qr_code'] });
          return async (src: any) => { const r = await det.detect(src).catch(() => []); return r?.[0]?.rawValue || null; };
        }
      } catch { /* fall back */ }
    }
    await loadScript(JSQR_URL);
    const jsQR = (window as any).jsQR;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    return async (src: any) => {
      const w = src.videoWidth || src.width, h = src.videoHeight || src.height;
      if (!w || !h) return null;
      const scale = Math.min(1, 800 / Math.max(w, h));
      canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
      ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data || null;
    };
  })().catch((e) => { reader = null; throw e; });
  return reader;
}

/** Keeps reading QR codes from the video and calls onCode for each new code (same code ignored for 3 s). */
export function scanLoop(video: HTMLVideoElement, onCode: (code: string) => void): () => void {
  let live = true; const seen = new Map<string, number>();
  (async () => {
    const read = await qrReader();
    while (live) {
      try {
        const code = await read(video);
        if (code && (Date.now() - (seen.get(code) || 0)) > 3000) { seen.set(code, Date.now()); onCode(code); }
      } catch { /* next frame */ }
      await new Promise((r) => setTimeout(r, 250));
    }
  })().catch(() => { /* reported by caller via qrReader() */ });
  return () => { live = false; };
}

/** Short beep + vibration for each scan. */
export function scanFeedback(ok = true) {
  try { navigator.vibrate?.(ok ? 60 : [80, 60, 80]); } catch { /* */ }
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext; if (!Ctx) return;
    const a = new Ctx(), o = a.createOscillator(), g = a.createGain();
    o.frequency.value = ok ? 1250 : 300; g.gain.value = 0.08; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + (ok ? 0.12 : 0.3));
    setTimeout(() => a.close?.(), 500);
  } catch { /* */ }
}

// ----------------------------------------------------------------- faces
let faceReady: Promise<any> | null = null;
/** Loads face-api + its 3 models (about 12 MB the first time; cached by the phone afterwards). */
export function loadFaceApi(): Promise<any> {
  if (!faceReady) faceReady = (async () => {
    if (!(window as any).faceapi) await loadScript(FACE_URL);
    const f = (window as any).faceapi;
    if (!f) throw new Error('Face recognition could not start.');
    if (!f.nets.ssdMobilenetv1.isLoaded) {
      await f.nets.ssdMobilenetv1.loadFromUri(FACE_MODELS);
      await f.nets.faceLandmark68Net.loadFromUri(FACE_MODELS);
      await f.nets.faceRecognitionNet.loadFromUri(FACE_MODELS);
    }
    return f;
  })().catch((e) => { faceReady = null; throw new Error(e?.message?.includes('scanner') || e?.message?.includes('Face') ? e.message : 'Face recognition could not start. Check the internet connection.'); });
  return faceReady;
}

/** Loads an image file / URL into an <img>. */
export function imageOf(src: File | string): Promise<HTMLImageElement> {
  return new Promise((ok, bad) => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    const url = typeof src === 'string' ? src : URL.createObjectURL(src);
    img.onload = () => ok(img); img.onerror = () => bad(new Error('Could not open the photo.'));
    img.src = url;
  });
}

/** All faces in a photo: [{ descriptor: number[128], box }] */
export async function facesIn(img: HTMLImageElement | HTMLCanvasElement): Promise<{ descriptor: number[]; box: { x: number; y: number; width: number; height: number } }[]> {
  const f = await loadFaceApi();
  const opts = new f.SsdMobilenetv1Options({ minConfidence: 0.45, maxResults: 80 });
  const res = await f.detectAllFaces(img, opts).withFaceLandmarks().withFaceDescriptors();
  return (res || []).map((r: any) => ({ descriptor: Array.from(r.descriptor as Float32Array).map((x: number) => Math.round(x * 1e5) / 1e5), box: r.detection.box }));
}

/** One clear face (for enrolment). Throws a friendly error for 0 or 2+ faces. */
export async function oneFace(img: HTMLImageElement): Promise<number[]> {
  const faces = await facesIn(img);
  if (!faces.length) throw new Error('No face found. Use a clear, front-facing photo.');
  if (faces.length > 1) throw new Error('More than one face in this photo. Use a photo with only this person.');
  return faces[0].descriptor;
}

const dist = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < 128; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };
/**
 * Matches the faces found in a class photo with the class's saved faces.
 * Each person is matched at most once (closest first). threshold 0.5 = strict.
 */
export function matchFaces(found: { descriptor: number[] }[], known: { personId: string; descriptor: number[] }[], threshold = 0.5) {
  const pairs: { f: number; k: number; d: number }[] = [];
  found.forEach((x, f) => known.forEach((y, k) => { if (y.descriptor?.length === 128) { const d = dist(x.descriptor, y.descriptor); if (d < threshold) pairs.push({ f, k, d }); } }));
  pairs.sort((a, b) => a.d - b.d);
  const usedF = new Set<number>(), usedK = new Set<number>(), matched: { personId: string; distance: number; face: number }[] = [];
  for (const p of pairs) if (!usedF.has(p.f) && !usedK.has(p.k)) { usedF.add(p.f); usedK.add(p.k); matched.push({ personId: known[p.k].personId, distance: Math.round(p.d * 100) / 100, face: p.f }); }
  return { matched, unknownFaces: found.length - usedF.size };
}
