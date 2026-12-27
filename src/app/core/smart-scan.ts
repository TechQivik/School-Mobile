// Camera helpers for QR (ID card) attendance and face attendance.
// QR: uses the phone's built-in BarcodeDetector (Android WebView) and falls back to jsQR, loaded on first use.
// Face: face-api (TensorFlow.js) and its models are inside the app (folder face/, copied from node_modules at build time),
// so face attendance works with a weak internet connection. Face numbers (128 per face) are matched on the phone; photos are never uploaded.

const JSQR_URL = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
const FACE_LOCAL = 'face/';   // bundled with the app
const FACE_CDN = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/';   // only if the bundled files are missing (old web build)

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
export interface FoundFace { descriptor: number[]; box: { x: number; y: number; width: number; height: number }; score: number }
export interface KnownFace { id: string; descriptors: number[][]; [k: string]: any }
/** Two faces closer than this (0 = same picture, ~0.4 = same person in another photo, 0.6+ = different people) are the same person. */
export const MATCH_DISTANCE = 0.5;
/** The best match must also be this much closer than the next person, so look-alikes (siblings) are not guessed. */
export const MATCH_MARGIN = 0.05;

let faceReady: Promise<any> | null = null;
/** Loads face-api + its models from the app (first time about 2–4 seconds). */
export function loadFaceApi(): Promise<any> {
  if (!faceReady) faceReady = (async () => {
    let base = FACE_LOCAL;
    if (!(window as any).faceapi) {
      try { await loadScript(FACE_LOCAL + 'face-api.js'); } catch { base = FACE_CDN + 'model/'; await loadScript(FACE_CDN + 'dist/face-api.js'); }
    }
    const f = (window as any).faceapi;
    if (!f) throw new Error('Face recognition could not start.');
    try { await f.tf.setBackend('webgl'); } catch { await f.tf.setBackend('cpu'); }
    await f.tf.ready();
    const load = async (b: string) => {
      if (!f.nets.ssdMobilenetv1.isLoaded) await f.nets.ssdMobilenetv1.loadFromUri(b);
      if (!f.nets.tinyFaceDetector.isLoaded) await f.nets.tinyFaceDetector.loadFromUri(b);
      if (!f.nets.faceLandmark68Net.isLoaded) await f.nets.faceLandmark68Net.loadFromUri(b);
      if (!f.nets.faceRecognitionNet.isLoaded) await f.nets.faceRecognitionNet.loadFromUri(b);
    };
    try { await load(base); } catch { if (base === FACE_LOCAL) await load(FACE_CDN + 'model/'); else throw new Error('Face models could not be loaded. Check the internet connection.'); }
    return f;
  })().catch((e) => { faceReady = null; throw new Error(e?.message?.startsWith('Face') ? e.message : 'Face recognition could not start. Check the internet connection and try again.'); });
  return faceReady;
}

/** Loads an image file / URL into an <img> (photos from another server are fetched first so they can be read). */
export function imageOf(src: File | Blob | string): Promise<HTMLImageElement> {
  const open = (url: string, cors: boolean) => new Promise<HTMLImageElement>((ok, bad) => {
    const img = new Image(); if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => ok(img); img.onerror = () => bad(new Error('Could not open the photo.'));
    img.src = url;
  });
  if (typeof src !== 'string') return open(URL.createObjectURL(src), false);
  if (src.startsWith('data:') || src.startsWith('blob:')) return open(src, false);
  return open(src, true).catch(async () => { const r = await fetch(src); if (!r.ok) throw new Error('Could not open the photo.'); return open(URL.createObjectURL(await r.blob()), false); });
}

const sizeOf = (src: any) => ({ w: src.naturalWidth || src.videoWidth || src.width, h: src.naturalHeight || src.videoHeight || src.height });
const iou = (a: FoundFace['box'], b: FoundFace['box']) => {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.width, b.x + b.width), y2 = Math.min(a.y + a.height, b.y + b.height);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1); return i / (a.width * a.height + b.width * b.height - i);
};
const inside = (a: FoundFace['box'], k: FoundFace['box']) => a.x >= k.x - 6 && a.y >= k.y - 6 && a.x + a.width <= k.x + k.width + 6 && a.y + a.height <= k.y + k.height + 6;
async function detect(f: any, src: any, fast = false): Promise<FoundFace[]> {
  const opts = fast ? new f.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }) : new f.SsdMobilenetv1Options({ minConfidence: 0.5, maxResults: 100 });
  const res = await f.detectAllFaces(src, opts).withFaceLandmarks().withFaceDescriptors();
  return (res || []).map((r: any) => ({ descriptor: Array.from(r.descriptor as Float32Array).map((x: number) => Math.round(x * 1e5) / 1e5),
    box: { x: r.detection.box.x, y: r.detection.box.y, width: r.detection.box.width, height: r.detection.box.height }, score: r.detection.score }));
}

/**
 * All faces in a photo. A class photo from a phone has small faces, so besides one pass over the whole photo it is also
 * checked in overlapping parts at full detail (30 faces in a 12 MP class photo: 2 found without parts, 30 with parts).
 */
export async function facesIn(img: HTMLImageElement | HTMLCanvasElement, onProgress?: (done: number, total: number) => void): Promise<FoundFace[]> {
  const f = await loadFaceApi();
  const { w: W, h: H } = sizeOf(img);
  const all = await detect(f, img);
  if (Math.max(W, H) > 900) {
    const size = Math.max(640, Math.round(Math.max(W, H) / 3.2)), step = Math.round(size * 0.75);
    const tiles: [number, number][] = [];
    for (let y = 0; y < H; y += step) { for (let x = 0; x < W; x += step) { if (Math.min(size, W - x) >= size / 3 && Math.min(size, H - y) >= size / 3) tiles.push([x, y]); if (x + size >= W) break; } if (y + size >= H) break; }
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d')!;
    for (const [i, [x, y]] of tiles.entries()) {
      onProgress?.(i + 1, tiles.length);
      const w = Math.min(size, W - x), h = Math.min(size, H - y);
      cv.width = w; cv.height = h; ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
      for (const t of await detect(f, cv)) { t.box.x += x; t.box.y += y; all.push(t); }
    }
  }
  all.sort((a, b) => b.score - a.score);
  const keep: FoundFace[] = [];
  for (const a of all) if (!keep.some((k) => iou(k.box, a.box) > 0.3 || inside(a.box, k.box))) keep.push(a);
  return keep;
}

/** Faces in the current camera frame (fast detector, for live scanning). */
export async function facesInVideo(video: HTMLVideoElement): Promise<FoundFace[]> {
  if (!video.videoWidth) return [];
  return detect(await loadFaceApi(), video, true);
}

/** The one face for set-up. Picks the biggest face when the others are small (people in the background). */
export function mainFace(faces: FoundFace[]): FoundFace {
  if (!faces.length) throw new Error('No face found. Use a clear, front-facing photo in good light.');
  const s = [...faces].sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
  if (s.length > 1 && s[1].box.width * s[1].box.height > 0.45 * s[0].box.width * s[0].box.height) throw new Error('More than one face. Use a photo with only this person.');
  return s[0];
}
/** One clear face (for set-up from a photo). */
export async function oneFace(img: HTMLImageElement): Promise<number[]> { return mainFace(await facesIn(img)).descriptor; }

const dist = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < 128; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };
/** Distance from a face to a person = the closest of that person's saved samples. */
export function distanceTo(face: number[], person: KnownFace) { let best = 9; for (const d of person.descriptors || []) if (d?.length === 128) best = Math.min(best, dist(face, d)); return best; }

/** The person this face belongs to, or null when nobody is close enough or two people are equally close. */
export function bestMatch<T extends KnownFace>(face: number[], known: T[], max = MATCH_DISTANCE): { person: T; distance: number } | null {
  let best: T | null = null, d1 = 9, d2 = 9;
  for (const p of known) { const d = distanceTo(face, p); if (d < d1) { d2 = d1; d1 = d; best = p; } else if (d < d2) d2 = d; }
  if (!best || d1 >= max || d2 - d1 < MATCH_MARGIN) return null;
  return { person: best, distance: Math.round(d1 * 100) / 100 };
}

/**
 * Matches the faces of a class photo with the class: each person at most once and each face at most once (closest pairs first).
 * Returns, for every face, the matched person id (or null).
 */
export function matchFaces(found: { descriptor: number[] }[], known: KnownFace[], max = MATCH_DISTANCE) {
  const pairs: { f: number; k: number; d: number }[] = [];
  found.forEach((x, f) => {
    const ds = known.map((p) => distanceTo(x.descriptor, p));
    const sorted = [...ds].sort((a, b) => a - b);
    ds.forEach((d, k) => { if (d < max && (d === sorted[0] ? (sorted[1] ?? 9) - d >= MATCH_MARGIN : true)) pairs.push({ f, k, d }); });
  });
  pairs.sort((a, b) => a.d - b.d);
  const usedF = new Set<number>(), usedK = new Set<number>(), byFace: (string | null)[] = found.map(() => null), matched: { personId: string; distance: number; face: number }[] = [];
  for (const p of pairs) if (!usedF.has(p.f) && !usedK.has(p.k)) { usedF.add(p.f); usedK.add(p.k); byFace[p.f] = known[p.k].id; matched.push({ personId: known[p.k].id, distance: Math.round(p.d * 100) / 100, face: p.f }); }
  return { matched, byFace, unknownFaces: found.length - usedF.size };
}

/**
 * Live face scanning from the camera. A person counts as recognised after being matched in 2 frames within 3 seconds
 * (a single wrong frame never marks anyone). onFaces gets every frame's faces (for drawing boxes).
 */
export function faceScanLoop<T extends KnownFace>(video: HTMLVideoElement, known: () => T[], onRecognised: (p: T, distance: number) => void,
  onFaces?: (faces: { box: FoundFace['box']; person: T | null }[]) => void): () => void {
  let live = true; const hits = new Map<string, number[]>();
  (async () => {
    await loadFaceApi();
    while (live) {
      const t0 = Date.now();
      try {
        const faces = await facesInVideo(video);
        const list = known(), out: { box: FoundFace['box']; person: T | null }[] = [];
        for (const fc of faces) {
          const m = list.length ? bestMatch(fc.descriptor, list) : null;
          out.push({ box: fc.box, person: m?.person || null });
          if (!m) continue;
          const now = Date.now(), h = (hits.get(m.person.id) || []).filter((t) => now - t < 3000); h.push(now); hits.set(m.person.id, h);
          if (h.length === 2) onRecognised(m.person, m.distance);
        }
        if (live) onFaces?.(out);
      } catch { /* next frame */ }
      await new Promise((r) => setTimeout(r, Math.max(60, 250 - (Date.now() - t0))));
    }
  })().catch(() => { /* the caller shows loadFaceApi errors */ });
  return () => { live = false; };
}

/** Draws face boxes (green = recognised, amber = not recognised) over a <video> shown with object-fit: cover. */
export function drawBoxes(canvas: HTMLCanvasElement, video: HTMLVideoElement, faces: { box: FoundFace['box']; person: { name: string } | null }[], mirrored = false) {
  const cw = canvas.clientWidth, ch = canvas.clientHeight, vw = video.videoWidth, vh = video.videoHeight;
  if (!cw || !vw) return;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(cw * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
  const ctx = canvas.getContext('2d')!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
  const sc = Math.max(cw / vw, ch / vh), ox = (cw - vw * sc) / 2, oy = (ch - vh * sc) / 2;
  ctx.lineWidth = 3; ctx.font = '600 14px system-ui, sans-serif';
  for (const f of faces) {
    let x = ox + f.box.x * sc; const y = oy + f.box.y * sc, w = f.box.width * sc, h = f.box.height * sc;
    if (mirrored) x = cw - x - w;
    const color = f.person ? '#22c55e' : '#f59e0b';
    ctx.strokeStyle = color; ctx.strokeRect(x, y, w, h);
    const label = f.person ? f.person.name : 'Not recognised', tw = ctx.measureText(label).width + 12;
    ctx.fillStyle = color; ctx.fillRect(x, Math.max(0, y - 22), tw, 22); ctx.fillStyle = '#fff'; ctx.fillText(label, x + 6, Math.max(15, y - 6));
  }
}

/** Draws a photo with its face boxes and names into a canvas (class photo result). */
export function drawPhotoResult(canvas: HTMLCanvasElement, img: HTMLImageElement, faces: { box: FoundFace['box']; name: string | null }[]) {
  const { w, h } = sizeOf(img), sc = Math.min(1, 1100 / Math.max(w, h));
  canvas.width = Math.round(w * sc); canvas.height = Math.round(h * sc);
  const ctx = canvas.getContext('2d')!; ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const lw = Math.max(2, canvas.width / 300); ctx.lineWidth = lw; ctx.font = `600 ${Math.max(11, Math.round(canvas.width / 70))}px system-ui, sans-serif`;
  for (const f of faces) {
    const x = f.box.x * sc, y = f.box.y * sc, bw = f.box.width * sc, bh = f.box.height * sc, color = f.name ? '#22c55e' : '#ef4444';
    ctx.strokeStyle = color; ctx.strokeRect(x, y, bw, bh);
    const label = f.name || '?', tw = ctx.measureText(label).width + 8, th = Math.max(14, Math.round(canvas.width / 55));
    ctx.fillStyle = color; ctx.fillRect(x, y + bh, tw, th); ctx.fillStyle = '#fff'; ctx.fillText(label, x + 4, y + bh + th - 4);
  }
}
