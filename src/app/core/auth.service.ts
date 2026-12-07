import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Preferences } from '@capacitor/preferences';
import { ApiError, ApiService } from './api.service';

export type Role = 'SUPER_ADMIN' | 'SCHOOL_ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT';
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  schoolId?: string | null;
  branchId?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);

  readonly user = signal<User | null>(null);
  /** Modules unlocked by the school's subscription plan. */
  readonly modules = signal<Set<string>>(new Set());
  readonly isSuperAdmin = computed(() => this.user()?.role === 'SUPER_ADMIN');

  private restored?: Promise<User | null>;

  constructor() {
    this.api.onUnauthorized = () => this.clear(true);
  }

  /** Restores the session saved on the device (runs once at startup). */
  restore(): Promise<User | null> {
    this.restored ??= (async () => {
      if (!(await this.api.loadToken())) return null;
      try {
        const r = await this.api.get('/auth/me');
        this.user.set(r.data.user);
        await this.loadModules();
        return r.data.user;
      } catch {
        await this.api.setToken(null);
        return null;
      }
    })();
    return this.restored;
  }

  /**
   * One login for everyone. The backend has two login endpoints, so we try the school one first
   * (admins, teachers, parents, students) and, if that email is not a school user, the Super Admin one.
   * The server rejects an unknown email for a portal before checking the password, so the extra try is cheap.
   */
  async login(email: string, password: string): Promise<User> {
    const body = { email: email.trim(), password };
    const memo = `portal:${body.email.toLowerCase()}`;
    // Try the portal this email used last time first (saves a round trip for the Super Admin).
    const first = (await Preferences.get({ key: memo })).value === 'super-admin' ? '/auth/super-admin/login' : '/auth/school/login';
    const second = first === '/auth/school/login' ? '/auth/super-admin/login' : '/auth/school/login';
    let r: any;
    try {
      r = await this.api.post(first, body);
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 401) throw e;
      r = await this.api.post(second, body); // 401 here means wrong email or password
    }
    if (!r.data?.token) throw new Error('Server did not return a mobile token. Update the backend.');
    await Preferences.set({ key: memo, value: r.data.user.role === 'SUPER_ADMIN' ? 'super-admin' : 'school' });
    await this.api.setToken(r.data.token);
    this.user.set(r.data.user);
    this.restored = Promise.resolve(r.data.user);
    await this.loadModules();
    return r.data.user;
  }

  async loadModules(): Promise<void> {
    const u = this.user();
    if (!u || u.role === 'SUPER_ADMIN') return this.modules.set(new Set());
    try {
      const r = await this.api.get('/school/tenant');
      this.modules.set(new Set(r.data.modules || []));
    } catch {
      this.modules.set(new Set());
    }
  }

  async logout(): Promise<void> {
    try {
      await this.api.post('/auth/logout');
    } catch {
      /* ignore: we sign out locally anyway */
    }
    await this.clear(true);
  }

  private async clear(redirect: boolean) {
    await this.api.setToken(null);
    this.user.set(null);
    this.modules.set(new Set());
    this.restored = Promise.resolve(null);
    if (redirect) this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  homeUrl(): string {
    return this.isSuperAdmin() ? '/admin' : '/home';
  }
}
