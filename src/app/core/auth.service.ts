import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from './api.service';

export type Role = 'SUPER_ADMIN' | 'SCHOOL_ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT';
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  schoolId?: string | null;
  branchId?: string | null;
}
export type Portal = 'super-admin' | 'school';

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

  async login(portal: Portal, email: string, password: string): Promise<User> {
    const path = portal === 'super-admin' ? '/auth/super-admin/login' : '/auth/school/login';
    const r = await this.api.post(path, { email: email.trim(), password });
    if (!r.data?.token) throw new Error('Server did not return a mobile token. Update the backend.');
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
