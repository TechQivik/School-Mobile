import { applySchoolTheme, resetSchoolTheme } from './theme';
import { withIncluded } from './modules';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NavController } from '@ionic/angular';
import { Preferences } from '@capacitor/preferences';
import { ApiError, ApiService } from './api.service';

export type Role = 'SUPER_ADMIN' | 'SCHOOL_ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT' | 'DRIVER' | 'TRANSPORT_MANAGER' | 'ATTENDANT';
/** The account's own role. Principal and Correspondent work as a School Admin with the rights the Super Admin gave them. */
export type AccountRole = Role | 'PRINCIPAL' | 'CORRESPONDENT';
export interface User {
  id: string;
  name: string;
  email: string;
  /** Role the app works with (Principal / Correspondent → SCHOOL_ADMIN); their own limits come from /school/tenant permissions. */
  role: Role;
  /** The account's own role, for titles ("Principal"). */
  accountRole?: AccountRole;
  schoolId?: string | null;
  branchId?: string | null;
  /** School plan has run out: a School Admin can only open Plan & billing. */
  subscriptionExpired?: boolean;
}

const ROLE_TITLES: Record<string, string> = { SUPER_ADMIN: 'Super Admin', SCHOOL_ADMIN: 'School Admin', PRINCIPAL: 'Principal', CORRESPONDENT: 'Correspondent', TEACHER: 'Teacher', PARENT: 'Parent', STUDENT: 'Student', TRANSPORT_MANAGER: 'Transport Manager', ATTENDANT: 'Bus attendant' };
/** Title of a login for headers and the profile ("Principal", "Teacher"…). */
export const roleTitle = (u: User | null | undefined) => ROLE_TITLES[u?.accountRole || u?.role || ''] || '';

/** Server user → app user: Principal and Correspondent use the School Admin screens (server: permissionRole). */
export function appUser(u: any): User {
  if (!u) return u;
  const accountRole = (u.accountRole || u.role) as AccountRole;
  const role = (accountRole === 'PRINCIPAL' || accountRole === 'CORRESPONDENT' ? 'SCHOOL_ADMIN' : u.permissionRole && u.permissionRole !== accountRole ? u.permissionRole : accountRole) as Role;
  return { ...u, role, accountRole };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);
  private nav = inject(NavController);

  readonly user = signal<User | null>(null);
  /** Run before signing out while still signed in (e.g. remove this phone from notifications). */
  readonly beforeSignOut: (() => Promise<void>)[] = [];
  /** Modules unlocked by the school's subscription plan. */
  readonly modules = signal<Set<string>>(new Set());
  /** What this role may do per module (view / create / edit / delete), from the school's role settings. */
  readonly permissions = signal<Record<string, string[]> | null>(null);
  /** School website builder (set by the Super Admin): enabled + Static / Dynamic. */
  readonly website = signal<{ enabled: boolean; type: string }>({ enabled: false, type: 'STATIC' });
  /** Subscription end date of the school (from /school/tenant). */
  /** School name from the server (shown on the home screen). */
  readonly schoolName = signal('');
  /** School logo from the website settings (empty when none). */
  readonly logoUrl = signal('');
  /** Names of modules and the extra screens the Super Admin made in Module master (website: Sidebar). */
  readonly moduleLabels = signal<Record<string, string>>({});
  readonly moduleScreens = signal<Record<string, { key: string; name: string; isActive: boolean; fields?: any[] }[]>>({});
  readonly planEnds = signal<string | null>(null);
  /** Modules this login may open: in the school's plan AND "View" allowed by the role settings. */
  readonly viewable = computed(() => {
    const perms = this.permissions();
    return new Set([...this.modules()].filter((m) => !perms || !Array.isArray(perms[m]) || perms[m].includes('view')));
  });
  /** Message to show on the login screen after the server ended the session (school suspended, maintenance…). */
  readonly notice = signal('');
  readonly isSuperAdmin = computed(() => this.user()?.role === 'SUPER_ADMIN');

  private restored?: Promise<User | null>;

  constructor() {
    this.api.onUnauthorized = () => this.clear(true);
    this.api.onBlocked = (m) => this.blocked(m);
    this.api.onExpired = () => this.expired();
  }

  /** Restores the session saved on the device (runs once at startup). */
  restore(): Promise<User | null> {
    this.restored ??= (async () => {
      if (!(await this.api.loadToken())) return null;
      // Fast start: show the app at once with the session saved on this phone, then check it with the server.
      const savedMe = this.api.peek('/auth/me');
      const savedTenant = this.api.peek('/school/tenant');
      if (savedMe?.data?.user && (savedMe.data.user.role === 'SUPER_ADMIN' || savedTenant?.data)) {
        this.user.set(appUser(savedMe.data.user));
        if (savedTenant?.data) this.applyTenant(savedTenant.data);
        this.refreshSession(); // in the background
        return this.user();
      }
      try {
        // who am I + school settings at the same time (not one after the other)
        const [r, tenant] = await Promise.all([this.api.get('/auth/me'), this.api.get('/school/tenant').catch(() => null)]);
        this.user.set(appUser(r.data.user));
        if (r.data.user.role === 'SUPER_ADMIN') await this.loadModules();
        else if (tenant?.data) this.applyTenant(tenant.data);
        else await this.loadModules();
        return this.user();
      } catch (e) {
        if (e instanceof ApiError && [402, 403, 503].includes(e.status)) this.notice.set(e.message);
        if (e instanceof ApiError && e.status === 0) {
          // Offline: keep the saved session, the screens will retry when the internet is back.
          return null;
        }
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
      if (!(e instanceof ApiError) || (e.status !== 401 && e.status !== 503)) throw e;
      try {
        r = await this.api.post(second, body); // 401 here means wrong email or password
      } catch (e2) {
        // During maintenance a school user gets the maintenance message, not "invalid password".
        if (e.status === 503 && e2 instanceof ApiError && e2.status === 401) throw e;
        throw e2;
      }
    }
    this.notice.set('');
    if (!r.data?.token) throw new Error('Server did not return a mobile token. Update the backend.');
    await Preferences.set({ key: memo, value: r.data.user.role === 'SUPER_ADMIN' ? 'super-admin' : 'school' });
    await this.api.setToken(r.data.token);
    const user = appUser(r.data.user);
    this.user.set(user);
    this.restored = Promise.resolve(user);
    await this.loadModules();
    this.api.get('/auth/me').catch(() => {}); // saved on the phone so the next start is instant
    return user;
  }

  /** Re-checks the saved session after a fast start (signed out elsewhere, plan changed, new permissions…). */
  private async refreshSession() {
    try {
      const [r, tenant] = await Promise.all([this.api.get('/auth/me'), this.api.get('/school/tenant').catch(() => null)]);
      const before = this.user(), now = appUser(r.data.user);
      if (JSON.stringify(before) !== JSON.stringify(now)) this.user.set(now);
      if (r.data.user.role === 'SUPER_ADMIN') return this.loadModules();
      if (tenant?.data) this.applyTenant(tenant.data);
    } catch (e) {
      if (e instanceof ApiError && [402, 403, 503].includes(e.status)) this.notice.set(e.message);
      // 401 signs out through onUnauthorized; no internet: keep working with the saved data
    }
  }

  /** Reload school details (logo, modules, permissions) after a change in Settings. */
  async refreshTenant() {
    const tenant = await this.api.get('/school/tenant'); // saves clear the cache, so this is fresh
    if (tenant?.data) this.applyTenant(tenant.data);
  }
  private applyTenant(d: any) {
    const t = withIncluded(d.modules || [], d.permissions || null);
    this.modules.set(t.modules);
    this.permissions.set(t.permissions);
    this.planEnds.set(d.endDate || null);
    this.schoolName.set(d.schoolName || '');
    this.moduleLabels.set(d.moduleLabels || {});
    this.moduleScreens.set(d.moduleScreens || {});
    this.website.set({ enabled: !!d.website?.enabled, type: d.website?.type || 'STATIC' });
    this.logoUrl.set(/^(https:\/\/|data:image\/)/.test(d.logoUrl || '') ? d.logoUrl : '');
    applySchoolTheme(d.theme, d.branding);
  }

  async loadModules(): Promise<void> {
    const u = this.user();
    if (!u || u.role === 'SUPER_ADMIN') {
      resetSchoolTheme();
      this.permissions.set(null);
      return this.modules.set(new Set());
    }
    try {
      const r = await this.api.get('/school/tenant');
      this.applyTenant(r.data);
    } catch {
      this.modules.set(new Set());
      this.permissions.set(null);
    }
  }

  /** Plan ran out while the app was open / after a fast start with old saved data. */
  private expiring = false;
  private async expired() {
    if (this.expiring) return;
    this.expiring = true;
    try {
      const r = await this.api.get('/auth/me');
      this.user.set(appUser(r.data.user));
      if (r.data.user.subscriptionExpired) await this.nav.navigateRoot('/billing', { animated: false });
    } catch { /* blocked users are signed out by onBlocked */ } finally { this.expiring = false; }
  }

  /** After paying for the plan: read the user and the school's modules again. */
  async renewed(): Promise<void> {
    try {
      const r = await this.api.get('/auth/me');
      this.user.set(appUser(r.data.user));
      await this.loadModules();
    } catch { /* next start will fix it */ }
  }

  async logout(): Promise<void> {
    for (const hook of this.beforeSignOut) await hook().catch(() => {});
    try {
      await this.api.post('/auth/logout');
    } catch {
      /* ignore: we sign out locally anyway */
    }
    await this.clear(true);
  }

  private async clear(redirect: boolean) {
    resetSchoolTheme();
    this.schoolName.set('');
    this.logoUrl.set('');
    this.moduleScreens.set({});
    this.moduleLabels.set({});
    await this.api.setToken(null);
    this.user.set(null);
    this.modules.set(new Set());
    this.permissions.set(null);
    this.restored = Promise.resolve(null);
    // navigateRoot throws away every open screen, so the next person who signs in on this phone
    // never sees a page left over from the previous login (e.g. a parent's Home for a School Admin).
    if (redirect) await this.nav.navigateRoot('/login', { animated: false });
  }

  /** Called by the API layer when the school is switched off while the app is open. */
  async blocked(message: string) {
    this.notice.set(message);
    await this.clear(true);
  }

  /** Keeps the signed-in name/email up to date after "Edit profile". */
  patchUser(p: Partial<User>) {
    const u = this.user();
    if (u) this.user.set({ ...u, ...p });
  }

  homeUrl(): string {
    if (this.user()?.subscriptionExpired) return '/billing';
    if (this.user()?.role === 'DRIVER') return '/driver';   // bus driver: only the trip screen
    if (this.user()?.role === 'ATTENDANT') return '/crew';   // bus attendant (Transport Logistics): boarding scans + SOS
    if (this.user()?.role === 'TRANSPORT_MANAGER') return '/logistics';   // transport manager: Transport Logistics
    return this.isSuperAdmin() ? '/admin' : '/home';
  }
}
