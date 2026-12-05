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

  /** Called when the server says the session is no longer valid. */
  onUnauthorized: () => void = () => {};

  async loadToken(): Promise<string | null> {
    if (!this.loaded) {
      this.token = (await Preferences.get({ key: TOKEN_KEY })).value;
      this.loaded = true;
    }
    return this.token;
  }

  async setToken(token: string | null): Promise<void> {
    this.token = token;
    this.loaded = true;
    if (token) await Preferences.set({ key: TOKEN_KEY, value: token });
    else await Preferences.remove({ key: TOKEN_KEY });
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
    if (!res.ok) throw new ApiError(json.message || `Request failed (${res.status})`, res.status);
    return json as T;
  }

  get<T = any>(path: string, query?: Record<string, any>) {
    return this.request<T>(path, { query });
  }
  post<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'POST', body: body ?? {} });
  }
  patch<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PATCH', body: body ?? {} });
  }
  delete<T = any>(path: string) {
    return this.request<T>(path, { method: 'DELETE' });
  }
}
