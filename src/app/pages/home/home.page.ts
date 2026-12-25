import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSkeletonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { findModule, formatValue, visibleModules } from '../../core/modules';
import { greeting, initials, roleLabel, tint, todayLabel } from '../../core/format';
import { FamilyService } from '../../core/family.service';
import { SchoolDashComponent } from '../school/school-dash.component';
import { SchoolBriefComponent } from '../school/school-brief.component';
import { adminLinks } from '../school/admin-links';
import { AiInsightsCard } from './ai-insights-card';

interface Stat { label: string; value: number | null; icon: string; url: string; }

@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SchoolDashComponent, SchoolBriefComponent, AiInsightsCard, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonRefresher, IonRefresherContent, IonSkeletonText],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Home</ion-title>
        <ion-buttons slot="end">
          <a class="me" routerLink="/profile" aria-label="My profile">{{ userInitials() }}</a>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <section class="tq-hero"><span class="sweep"></span>
          @if (auth.schoolName()) {
            <div class="school">@if (auth.logoUrl()) { <img [src]="auth.logoUrl()" alt="" (error)="$any($event.target).style.display='none'" /> }<span>{{ auth.schoolName() }}</span></div>
          }
          <div class="date">{{ today }}</div>
          <h2>{{ hello() }}, {{ firstName() }}</h2>
          <span class="role">{{ role() }}</span>
        </section>

        @if (auth.website().enabled && auth.user()?.role === 'SCHOOL_ADMIN') {
          <div class="ws-mode" data-testid="ws-mode" role="tablist" aria-label="Workspace">
            <button class="on" role="tab" aria-selected="true"><ion-icon name="grid-outline" /> ERP</button>
            <button role="tab" aria-selected="false" routerLink="/website"><ion-icon name="globe-outline" /> Website</button>
          </div>
        }

        @if (family.isFamily()) {
          <div class="tq-section-title">{{ isStudent() ? 'My details' : 'My children' }}</div>
          @if (!family.loaded()) {
            <div class="kid tq-card"><ion-skeleton-text animated style="width: 60%" /></div>
          } @else {
            @for (c of family.children(); track c._id) {
              <div class="kid tq-card">
                <div class="tq-avatar" [style.background]="tone(c.name).bg" [style.color]="tone(c.name).fg">{{ ini(c.name) }}</div>
                <div class="grow">
                  <div class="kname">{{ c.name }}</div>
                  <div class="kmeta">{{ c.className || 'Class not set' }}{{ c.rollNo ? ' · Roll ' + c.rollNo : '' }}{{ c.admissionNo ? ' · Adm. ' + c.admissionNo : '' }}</div>
                </div>
              </div>
            } @empty {
              <div class="tq-card unlinked">
                <ion-icon name="alert-circle-outline" />
                <div><b>Your account isn’t linked to a student yet.</b><br />Please ask the school office to link your login to your child. Until then you’ll only see school-wide notices and events.</div>
              </div>
            }
          }
        }

        @if (hasDash() && aiOn()) { <app-school-brief [admin]="isAdmin()" /> }
        @if (hasDash()) {
          @if (dash()) { <app-school-dash [d]="dash()" [admin]="isAdmin()" /> }
          @else if (dashErr()) { <div class="tq-card dErr">{{ dashErr() }}</div> }
          @else { <div class="tq-card dErr"><ion-skeleton-text animated style="width: 70%" /></div> }
        } @else if (stats().length) {
          <div class="stats">
            @for (s of stats(); track s.label) {
              <a class="stat tq-card" [routerLink]="s.url">
                <ion-icon [name]="s.icon" />
                <div class="val">
                  @if (s.value === null) { <ion-skeleton-text animated style="width: 36px; height: 22px" /> } @else { {{ s.value }} }
                </div>
                <div class="lbl">{{ s.label }}</div>
              </a>
            }
          </div>
        }

        @if (hasDash()) { <app-ai-insights-card /> }
        @if (hasDash() && aiOn()) {
          <a class="aitools" routerLink="/teacher-tools">
            <span class="ae">✨</span>
            <span class="at"><b>AI teacher tools</b><small>Notices, homework, worksheets, lesson plans, remarks</small></span>
            <ion-icon name="chevron-forward-outline" />
          </a>
        }

        <div class="tq-section-title">Quick access</div>
        @if (tiles().length) {
          <div class="grid">
            @for (t of tiles(); track t.url) {
              <a class="tile tq-card" [routerLink]="t.url">
                <div class="ico" [style.background]="t.bg" [style.color]="t.fg"><ion-icon [name]="t.icon" /></div>
                <span>{{ t.title }}</span>
              </a>
            }
          </div>
        } @else {
          <div class="tq-card tq-empty">
            <div class="ico"><ion-icon name="grid-outline" /></div>
            <h3>No modules yet</h3>
            <p>Your school’s subscription plan does not include any modules for your role. Please contact your school admin.</p>
          </div>
        }

        @if (hasNotices()) {
          <div class="tq-section-title">
            Latest announcements
            <a routerLink="/m/notifications" class="all">View all</a>
          </div>
          <div class="tq-card notices">
            @for (n of notices(); track n._id) {
              <a class="notice" [routerLink]="['/m/notifications', n._id]">
                <div class="nico"><ion-icon name="megaphone-outline" /></div>
                <div class="ntext">
                  <div class="ntitle">{{ n.title }}</div>
                  <div class="nbody">{{ n.body || 'No details' }}</div>
                </div>
                <div class="ndate">{{ fmt(n.createdAt) }}</div>
              </a>
            } @empty {
              <div class="none">No announcements yet.</div>
            }
          </div>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .ws-mode { display: flex; background: #fff; border-radius: 999px; padding: 4px; margin: 12px 0 4px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
    .ws-mode button { flex: 1; border: 0; background: transparent; border-radius: 999px; height: 38px; font-weight: 800; color: #475569; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 14px; }
    .ws-mode button.on { background: var(--tq-primary, #1447e6); color: #fff; }
    .school { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 6px; padding: 4px 10px 4px 4px; border-radius: 99px; background: rgba(255,255,255,.16); font-size: 12.5px; font-weight: 700; color: #fff; max-width: 100%; animation: schoolIn .5s cubic-bezier(.2,.8,.2,1) both; }
    .school img { width: 24px; height: 24px; border-radius: 50%; object-fit: cover; background: #fff; }
    .school span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    @keyframes schoolIn { from { opacity: 0; transform: translateY(-6px); } }

    .aitools { display: flex; align-items: center; gap: 12px; margin: 16px 0 4px; padding: 14px 16px; border-radius: 20px; text-decoration: none; color: #fff;
      background: linear-gradient(120deg, #7c3aed, #ec4899); box-shadow: 0 12px 24px rgba(124, 58, 237, 0.25); }
    .aitools .ae { font-size: 28px; } .aitools .at { flex: 1; display: flex; flex-direction: column; } .aitools .at b { font-size: 16px; }
    .aitools .at small { font-size: 12.5px; opacity: .92; } .aitools ion-icon { font-size: 22px; }
    .me { width: 34px; height: 34px; margin-right: 10px; border-radius: 10px; display: grid; place-items: center; font-size: 13px; font-weight: 700;
      color: #fff; text-decoration: none; background: rgba(255, 255, 255, 0.18); border: 1px solid rgba(255, 255, 255, 0.3); }
    .date { font-size: 13px; opacity: 0.85; }
    .tq-hero h2 { margin: 6px 0 12px; font-size: 24px; font-weight: 750; letter-spacing: -0.5px; }
    .role { display: inline-block; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 650; background: rgba(255, 255, 255, 0.18); }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 14px; }
    .stat { padding: 14px 12px; text-decoration: none; color: var(--tq-text); display: flex; flex-direction: column; gap: 2px; }
    .stat ion-icon { font-size: 20px; color: var(--tq-blue); margin-bottom: 6px; }
    .val { font-size: 22px; font-weight: 750; letter-spacing: -0.5px; min-height: 28px; }
    .lbl { font-size: 12px; color: var(--tq-muted); font-weight: 500; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(98px, 1fr)); gap: 10px; }
    .tile { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 16px 6px 14px; text-decoration: none; color: var(--tq-text); text-align: center; }
    .tile span { font-size: 12.5px; font-weight: 600; line-height: 1.25; }
    .tile:active { transform: scale(0.97); }
    .ico { width: 48px; height: 48px; border-radius: 15px; display: grid; place-items: center; font-size: 24px; }
    .all { font-size: 13px; text-transform: none; letter-spacing: 0; color: var(--tq-blue); text-decoration: none; font-weight: 600; }
    .notices { overflow: hidden; }
    .notice { display: flex; gap: 12px; align-items: flex-start; padding: 14px; text-decoration: none; color: var(--tq-text); }
    .notice + .notice { border-top: 1px solid var(--tq-border); }
    .nico { width: 38px; height: 38px; flex: 0 0 38px; border-radius: 11px; display: grid; place-items: center; background: #fff5e0; color: #b45309; font-size: 19px; }
    .ntext { flex: 1; min-width: 0; }
    .ntitle { font-weight: 650; font-size: 15px; }
    .nbody { font-size: 13px; color: var(--tq-muted); margin-top: 2px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .ndate { font-size: 11.5px; color: #94a3b8; white-space: nowrap; }
    .dErr { margin-top: 14px; padding: 14px; font-size: 13.5px; color: var(--tq-muted); }
    .none { padding: 18px; text-align: center; color: var(--tq-muted); font-size: 14px; }
    .kid { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 10px; }
    .grow { flex: 1; min-width: 0; }
    .kname { font-weight: 650; font-size: 15px; }
    .kmeta { font-size: 13px; color: var(--tq-muted); margin-top: 2px; }
    .unlinked { display: flex; gap: 12px; padding: 14px; background: #fff8eb; border-color: #fde7b0; font-size: 13.5px; color: #92400e; line-height: 1.45; }
    .unlinked ion-icon { font-size: 22px; flex: 0 0 22px; color: #d97706; }
  `,
})
export class HomePage {
  protected auth = inject(AuthService);
  private api = inject(ApiService);
  protected family = inject(FamilyService);
  protected ini = initials;
  protected tone = tint;
  protected isStudent = computed(() => this.auth.user()?.role === 'STUDENT');
  protected today = todayLabel();
  protected fmt = formatValue;

  protected firstName = computed(() => (this.auth.user()?.name || '').split(' ')[0]);
  protected hello = computed(() => greeting());
  protected role = computed(() => roleLabel(this.auth.user()?.accountRole || this.auth.user()?.role));
  protected userInitials = computed(() => initials(this.auth.user()?.name));

  protected tiles = computed(() => {
    const u = this.auth.user();
    const ents = this.auth.modules();
    const list: { title: string; url: string; icon: string }[] = [];
    if (u && (u.role === 'SCHOOL_ADMIN' || u.role === 'TEACHER')) {
      const see = (m: string) => ents.has(m) && (this.auth.permissions()?.[m] ?? ['view']).includes('view');
      if (see('STUDENT_ATTENDANCE')) list.push({ title: 'Attendance', url: '/attendance', icon: 'checkmark-done-outline' });
      if (see('STAFF_ATTENDANCE')) list.push({ title: 'Staff attendance', url: '/attendance/staff', icon: 'id-card-outline' });
      if (see('STUDENT_ATTENDANCE')) list.push({ title: 'QR / Face attendance', url: '/smart-attendance', icon: 'qr-code-outline' });
    }
    if (u?.role === 'TEACHER') list.push({ title: 'My ID card', url: '/my-id-card', icon: 'id-card-outline' });
    if (u?.role === 'TEACHER' && ents.has('PAYROLL')) list.push({ title: 'My payslips', url: '/payslips', icon: 'wallet-outline' });
    if (u?.role === 'SCHOOL_ADMIN') list.push({ title: 'User logins', url: '/users', icon: 'key-outline' });
    for (const m of visibleModules(u?.role, ents, this.auth.permissions())) list.push({ title: m.title, url: `/m/${m.key}`, icon: m.icon });
    if (u?.role === 'SCHOOL_ADMIN') list.push(...adminLinks(ents, this.auth.permissions()));
    return list.map((t) => ({ ...t, ...tint(t.title) }));
  });

  protected stats = signal<Stat[]>([]);
  protected isAdmin = computed(() => this.auth.user()?.role === 'SCHOOL_ADMIN');
  /** School Admin and teachers get the live dashboard (teachers only see blocks their access allows). */
  protected hasDash = computed(() => ['SCHOOL_ADMIN', 'TEACHER'].includes(this.auth.user()?.role || ''));
  protected aiOn = computed(() => this.auth.modules().has('AI_ASSISTANT'));
  protected dash = signal<any>(null);
  protected dashErr = signal('');
  protected notices = signal<any[]>([]);
  protected hasNotices = computed(() => visibleModules(this.auth.user()?.role, this.auth.modules(), this.auth.permissions()).some((m) => m.key === 'notifications'));

  ionViewWillEnter() {
    this.loadDashboard();
    this.family.load();
  }

  /** Counts come from each module's list total, so they always match what the user can open. */
  private statKeys(): string[] {
    const role = this.auth.user()?.role;
    if (role === 'SCHOOL_ADMIN') return ['students', 'teachers', 'leaves'];
    if (role === 'TEACHER') return ['students', 'homework', 'leaves'];
    return ['homework', 'notifications', 'events'];
  }

  /** School Admin: one call returns everything for the dashboard. */
  private async loadAdminDash() {
    const cached = this.api.peek('/school/dashboard');
    if (cached) this.dash.set(cached.data);
    try {
      this.dash.set((await this.api.get('/school/dashboard')).data);
      this.dashErr.set('');
    } catch (e: any) {
      if (!this.dash()) this.dashErr.set(e?.message || 'Could not load the dashboard.');
    }
  }

  async loadDashboard() {
    if (this.hasDash()) {
      await this.loadAdminDash();
      if (this.hasNotices()) this.api.get('/school/notifications', { limit: 3 }).then((r) => this.notices.set(r.data.items)).catch(() => this.notices.set([]));
      return;
    }
    const allowed = new Set(visibleModules(this.auth.user()?.role, this.auth.modules(), this.auth.permissions()).map((m) => m.key));
    const keys = this.statKeys().filter((k) => allowed.has(k));
    const labels: Record<string, string> = { students: 'Students', teachers: 'Teachers', leaves: 'Leave requests', homework: 'Homework', notifications: 'Notices', events: 'Events' };
    const peekTotal = (k: string) => this.api.peek(`/school/${findModule(k)!.path}`, { limit: 1 })?.data?.pagination?.total ?? null;
    this.stats.set(keys.map((k) => ({ label: labels[k], value: peekTotal(k), icon: findModule(k)!.icon, url: `/m/${k}` })));
    const cachedNotices = this.api.peek('/school/notifications', { limit: 3 });
    if (cachedNotices) this.notices.set(cachedNotices.data.items);

    const counts = await Promise.all(keys.map((k) => this.api.get(`/school/${findModule(k)!.path}`, { limit: 1 }).then((r) => r.data.pagination.total as number).catch(() => 0)));
    this.stats.set(keys.map((k, i) => ({ label: labels[k], value: counts[i], icon: findModule(k)!.icon, url: `/m/${k}` })));

    if (this.hasNotices()) {
      try {
        this.notices.set((await this.api.get('/school/notifications', { limit: 3 })).data.items);
      } catch {
        this.notices.set([]);
      }
    }
  }

  async refresh(ev: CustomEvent) {
    try {
      await this.auth.loadModules();
      await Promise.all([this.loadDashboard(), this.family.load(true)]);
    } finally { (ev.target as HTMLIonRefresherElement).complete(); }
  }
}
