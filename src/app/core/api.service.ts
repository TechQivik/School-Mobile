import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { clearBriefs } from './brief-store';
import { Injectable } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { API_URL } from './config';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const TOKEN_KEY = 'session_token';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private token: string | null = null;
  private loaded = false;

  /**
   * Last successful GET responses, kept in memory so screens can show data instantly
   * and refresh in the background. Any save/delete clears it so nothing stale is shown after a change.
   */
  private cache = new Map<string, any>();
  /** GETs already on their way: a second identical request waits for the first instead of calling again. */
  private inflight = new Map<string, Promise<any>>();

  /**
   * The start-up data (who you are, school settings, children, home screen) is also kept on the phone,
   * so the app opens instantly with the last data and refreshes in the background.
   */
  private static readonly KEEP = /^\/(auth\/me|school\/(tenant|my-children|dashboard|notifications|homework|fee-invoices|my-results|my-teacher-profile|timetable|ai\/daily-summary|ai\/school-brief))\?/;
  private static readonly STORE = 'tq-cache-v1';
  private saveTimer: any = null;
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(ApiService.STORE) || '{}');
      for (const [k, v] of Object.entries(saved)) this.cache.set(k, v);
    } catch { /* nothing saved yet */ }
  }
  private persist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        const keep: Record<string, any> = {};
        let size = 0;
        for (const [k, v] of this.cache) {
          if (!ApiService.KEEP.test(k)) continue;
          const len = JSON.stringify(v).length;
          if (len > 120_000 || size + len > 900_000) continue;
          keep[k] = v; size += len;
        }
        localStorage.setItem(ApiService.STORE, JSON.stringify(keep));
      } catch { /* storage full or blocked: the memory cache still works */ }
    }, 400);
  }
  private forget() { this.cache.clear(); this.inflight.clear(); clearBriefs(); try { localStorage.removeItem(ApiService.STORE); } catch { /* */ } }
  private key(path: string, query?: Record<string, any>) {
    const q = Object.entries(query || {}).filter(([, v]) => v !== undefined && v !== null && v !== '').sort(([a], [b]) => a.localeCompare(b));
    return path + '?' + new URLSearchParams(q.map(([k, v]) => [k, String(v)])).toString();
  }
  /** The cached response for this GET, if one exists. */
  peek<T = any>(path: string, query?: Record<string, any>): T | undefined {
    return this.cache.get(this.key(path, query));
  }
  clearCache() {
    this.cache.clear();
    this.persist();
  }

  /** Called when the server says the session is no longer valid. */
  onUnauthorized: () => void = () => {};
  /** Called when the school was suspended / has no plan, or the platform is in maintenance. */
  onBlocked: (message: string) => void = () => {};
  /** The school's plan has run out (402): the School Admin is taken to Plan & billing. */
  onExpired: () => void = () => {};

  async loadToken(): Promise<string | null> {
    if (!this.loaded) {
      this.token = (await Preferences.get({ key: TOKEN_KEY })).value;
      this.loaded = true;
    }
    return this.token;
  }

  async setToken(token: string | null): Promise<void> {
    this.token = token;
    this.forget(); // never show the previous person's data
    this.loaded = true;
    if (token) await Preferences.set({ key: TOKEN_KEY, value: token });
    else await Preferences.remove({ key: TOKEN_KEY });
  }

  /** Downloads a file (e.g. invoice PDF) with the signed-in session. Returns the data and the server's file name. */
  async download(path: string, fallbackName = 'download', body?: unknown): Promise<{ blob: Blob; name: string }> {
    await this.loadToken();
    const headers: Record<string, string> = { 'X-Client': 'mobile' };
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res: Response;
    try {
      res = await fetch(API_URL + path, { headers, credentials: 'include', ...(body !== undefined ? { method: 'POST', body: JSON.stringify(body) } : {}) });
    } catch {
      throw new ApiError('No internet connection. Please check and try again.', 0);
    }
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new ApiError(j.message || 'Download failed. Please try again.', res.status);
    }
    const name = (res.headers.get('content-disposition') || '').match(/filename="?([^";]+)"?/)?.[1] || fallbackName;
    return { blob: await res.blob(), name };
  }

  /**
   * POST through the phone's native network (CapacitorHttp). Used by the bus driver's GPS: Android slows down
   * network calls from the app's web view after some minutes in the background, native calls keep going.
   * Returns status + body and never throws for HTTP errors (the caller keeps the points and retries).
   */
  async nativePost(path: string, body: unknown): Promise<{ status: number; data: any }> {
    await this.loadToken();
    const headers: Record<string, string> = { 'X-Client': 'mobile', 'Content-Type': 'application/json' };
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.post({ url: API_URL + path, headers, data: body, connectTimeout: 15000, readTimeout: 15000 });
      return { status: r.status, data: typeof r.data === 'string' ? (() => { try { return JSON.parse(r.data); } catch { return {}; } })() : r.data };
    }
    const r = await fetch(API_URL + path, { method: 'POST', headers, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  }

  async request<T = any>(path: string, opts: { method?: string; body?: unknown; query?: Record<string, any> } = {}): Promise<T> {
    await this.loadToken();
    const url = new URL(API_URL + path);
    for (const [k, v] of Object.entries(opts.query || {})) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
    const headers: Record<string, string> = { 'X-Client': 'mobile' };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;

    let res: Response;
    try {
      res = await fetch(url.toString(), {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
    } catch {
      throw new ApiError('Cannot reach the server. Check your internet connection.', 0);
    }
    const json = await res.json().catch(() => ({}));
    if (res.status === 401 && this.token && !path.includes('/login')) this.onUnauthorized();
    // School switched off / no live plan / maintenance: the session can't be used any more.
    if (this.token && !path.includes('/login') && (res.status === 503 || (res.status === 403 && /suspended|pending approval|no active subscription|no longer exists|not linked to a school/i.test(json.message || '')))) {
      this.onBlocked(json.message || 'Your school account is not available right now.');
    }
    if (res.status === 402 && this.token && !path.startsWith('/billing')) this.onExpired();
    if (!res.ok) throw new ApiError(json.message || `Request failed (${res.status})`, res.status);
    if ((opts.method || 'GET') !== 'GET') { this.cache.clear(); this.persist(); }
    return json as T;
  }

  get<T = any>(path: string, query?: Record<string, any>): Promise<T> {
    const k = this.key(path, query);
    const running = this.inflight.get(k);
    if (running) return running;
    const p = this.request<T>(path, { query })
      .then((r) => { this.cache.set(k, r); if (ApiService.KEEP.test(k)) this.persist(); return r; })
      .finally(() => this.inflight.delete(k));
    this.inflight.set(k, p);
    return p;
  }
  post<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'POST', body: body ?? {} });
  }
  patch<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PATCH', body: body ?? {} });
  }
  put<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PUT', body: body ?? {} });
  }
  delete<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'DELETE', ...(body !== undefined ? { body } : {}) });
  }
}
