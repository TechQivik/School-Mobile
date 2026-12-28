import { ChatBadgeService } from '../../core/chat-badge.service';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonRefresher, IonRefresherContent, IonSkeletonText, IonSpinner } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { AiService } from '../../core/ai.service';
import { FamilyService } from '../../core/family.service';
import { greeting, initials, tint, todayLabel } from '../../core/format';
import { formatValue } from '../../core/modules';
import { getBrief, setBrief } from '../../core/brief-store';
import { FamilyDashComponent } from '../school/family-dash.component';

interface Glance { label: string; value: string; sub: string; icon: string; bg: string; fg: string; url: string; }

/** Home for parents and students: child card, AI daily brief, today at a glance, quick actions and notices. */
@Component({
  selector: 'app-family-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FamilyDashComponent, IonContent, IonIcon, IonRefresher, IonRefresherContent, IonSkeletonText],
  template: `
    <ion-content [fullscreen]="true">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>

      <header class="fx-head">
        <span class="blob b1"></span><span class="blob b2"></span>
        <div class="top">
          <div>
            @if (auth.schoolName()) {
            <div class="school">@if (auth.logoUrl()) { <img [src]="auth.logoUrl()" alt="" (error)="$any($event.target).style.display='none'" /> }<span>{{ auth.schoolName() }}</span></div>
          }
            <div class="date">{{ today }}</div>
            <h1>{{ hello }}, {{ firstName() }} <span class="wave">👋</span></h1>
          </div>
          <div class="acts">
            <button class="lang" (click)="toggleLang()" [attr.aria-label]="'Language: ' + (ai.lang() === 'ta' ? 'Tamil' : 'English')">{{ ai.lang() === 'ta' ? 'தமிழ்' : 'EN' }}</button>
            <a class="me" routerLink="/profile" aria-label="My profile">{{ myInitials() }}</a>
          </div>
        </div>
        @if (family.children().length > 1) {
          <div class="kids fx-scroll">
            @for (c of family.children(); track c._id) {
              <button class="kid" [class.on]="c._id === child()?._id" (click)="pick(c._id)">
                <span class="kav" [style.background]="tone(c.name).bg" [style.color]="tone(c.name).fg">{{ ini(c.name) }}</span>{{ first(c.name) }}
              </button>
            }
          </div>
        }
      </header>

      <div class="fx-page">
        <!-- child card -->
        <section class="fx-card child fx-lift fx-up">
          @if (!family.loaded()) {
            <ion-skeleton-text animated style="width: 70%; height: 20px" />
          } @else if (child(); as c) {
            <div class="cav" [style.background]="tone(c.name).bg" [style.color]="tone(c.name).fg">{{ ini(c.name) }}</div>
            <div class="cinfo">
              <div class="cname">{{ c.name }}</div>
              <div class="cmeta">{{ c.className || 'Class not set' }}{{ c.rollNo ? ' · Roll ' + c.rollNo : '' }}</div>
            </div>
            <span class="badge">{{ isStudent() ? 'Student' : 'My child' }}</span>
          } @else {
            <div class="unlinked"><ion-icon name="link-outline" /><div><b>Not linked yet</b><br />Ask the school office to link your login to your child to see homework, fees and more.</div></div>
          }
        </section>

        <!-- School Hub: big colourful icons for everything about the child -->
        @if (child()) {
          <div class="fx-title">School Hub</div>
          <nav class="hub" aria-label="School Hub">
            @for (h of hub(); track h.label; let i = $index) {
              <a class="hb" [routerLink]="h.url" [style.animation-delay]="i * 40 + 'ms'">
                <span class="hc" [style.background]="h.bg"><ion-icon [name]="h.icon" />@if (h.badge) { <b class="hbadge">{{ h.badge > 99 ? '99+' : h.badge }}</b> }</span>
                <span class="hl">{{ h.label }}</span>
              </a>
            }
          </nav>
        }

        <!-- Qivi AI: three simple icons -->
        @if (ai.enabled() && child()) {
          <nav class="airow fx-up d1" aria-label="Qivi AI">
            <button type="button" class="aib" (click)="openBrief()">
              <span class="aii brief-i"><ion-icon name="sunny" />@if (brief()) { <i class="dot"></i> }</span><b>Today’s brief</b>
            </button>
            <a class="aib" routerLink="/ai"><span class="aii ask-i"><ion-icon name="sparkles" /></span><b>Ask Qivi</b></a>
            <a class="aib" routerLink="/m/ai-learning"><span class="aii q-i"><ion-icon name="help-circle" /></span><b>Questions</b></a>
          </nav>
        }
        @if (briefOpen()) {
          <div class="bscrim" (click)="briefOpen.set(false)"></div>
          <section class="bsheet ai-surface" role="dialog" aria-label="Today’s brief">
            <span class="ai-sparkles"><i></i><i></i><i></i><i></i><i></i></span>
            <div class="grab"></div>
            <div class="bhead">
              <div class="bicon"><ion-icon name="sunny" /></div>
              <div class="btitle"><b>Today’s brief</b><span>{{ first(child()!.name) }} · by Qivi AI</span></div>
              @if (brief()) { <button class="ghost" (click)="loadBrief(true)" [disabled]="briefBusy()" aria-label="Make a new brief"><ion-icon name="refresh-outline" /></button> }
              <button class="ghost" (click)="briefOpen.set(false)" aria-label="Close"><ion-icon name="close" /></button>
            </div>
            @if (briefBusy()) {
              <div class="bload"><span class="ai-orb"></span> <span class="ai-shine light">Preparing {{ first(child()!.name) }}’s day…</span></div>
            } @else if (briefErr()) {
              <div class="berr">{{ briefErr() }}</div>
              <button class="bget" (click)="loadBrief(false)">Try again</button>
            } @else if (brief()) {
              <div class="btext ai-reveal">{{ brief() }}</div>
            }
            <div class="bfoot"><a routerLink="/ai" class="bcta" (click)="briefOpen.set(false)">Ask Qivi a question <ion-icon name="arrow-forward-outline" /></a></div>
          </section>
        }

        @if (auth.modules().has('EXAMS') && child()) {
          <a class="wk fx-card fx-up d1" routerLink="/exams/results">
            <span class="wi" style="background:linear-gradient(135deg,#f59e0b,#ef4444)"><ion-icon name="ribbon" /></span>
            <span class="wt"><b>Exam results</b><small>Marks, grade, rank · download report card</small></span>
            <ion-icon name="chevron-forward-outline" />
          </a>
        }
        @if (ai.enabled() && child()) {
          <a class="wk fx-card fx-up d1" routerLink="/weekly-report">
            <span class="wi"><ion-icon name="stats-chart" /></span>
            <span class="wt"><b>Weekly report</b><small>{{ first(child()!.name) }}’s week in one minute · English / தமிழ்</small></span>
            <ion-icon name="chevron-forward-outline" />
          </a>
        }

        @if (ai.enabled() && child()) {
          <a class="wk fx-card fx-up d1" routerLink="/parent-tools">
            <span class="wi" style="background:linear-gradient(135deg,#0ea5e9,#10b981)"><ion-icon name="sparkles" /></span>
            <span class="wt"><b>Qivi helpers</b><small>Leave letter · exam study plan · message to teacher</small></span>
            <ion-icon name="chevron-forward-outline" />
          </a>
        }

        <!-- at a glance -->
        @if (glance().length) {
          <div class="fx-title">At a glance</div>
          <div class="glance">
            @for (g of glance(); track g.label; let i = $index) {
              <a class="gl fx-card fx-up" [class]="'gl fx-card fx-up d' + (i + 1)" [routerLink]="g.url">
                <div class="gico" [style.background]="g.bg" [style.color]="g.fg"><ion-icon [name]="g.icon" /></div>
                <div class="gval">{{ g.value }}</div>
                <div class="glab">{{ g.label }}</div>
                <div class="gsub">{{ g.sub }}</div>
              </a>
            }
          </div>
        }

        @if (child()) { <app-family-dash /> }


        <!-- learn banner -->
        <a class="learn fx-up d3" routerLink="/learn">
          <div>
            <b>Play &amp; learn</b>
            <span>Quizzes, word puzzles and maths sprints – earn points every day!</span>
          </div>
          <div class="lgo">🎮</div>
        </a>

        <!-- notices -->
        @if (notices().length) {
          <div class="fx-title">Latest notices <a routerLink="/m/notifications"><small>See all</small></a></div>
          <div class="fx-card list fx-up d4">
            @for (n of notices(); track n._id) {
              <a class="note" [routerLink]="['/m/notifications', n._id]">
                <span class="nd"><ion-icon name="megaphone-outline" /></span>
                <span class="nt"><b>{{ n.title }}</b><small>{{ n.body || '' }}</small></span>
                <span class="nwhen">{{ fmt(n.createdAt) }}</span>
              </a>
            }
          </div>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .hub { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px 8px; padding: 18px 6px 20px; margin-bottom: 14px; background: #fff; border-radius: 22px; box-shadow: 0 1px 2px rgba(15,23,42,.04), 0 10px 26px rgba(15,23,42,.06); }
    .hb { display: grid; justify-items: center; gap: 8px; text-decoration: none; color: #0f172a; animation: hubIn .45s cubic-bezier(.34,1.56,.64,1) both; }
    @keyframes hubIn { from { opacity: 0; transform: scale(.6) translateY(10px); } }
    .hc { position: relative; width: 76px; height: 76px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: 34px; box-shadow: 0 8px 18px rgba(15,23,42,.12); transition: transform .18s cubic-bezier(.34,1.56,.64,1); }
    .hb:active .hc { transform: scale(.9); } .hc ion-icon { filter: drop-shadow(0 2px 2px rgba(0,0,0,.12)); }
    .hbadge { position: absolute; top: -2px; right: -2px; min-width: 22px; height: 22px; padding: 0 6px; border-radius: 99px; background: #ef4444; color: #fff; font-size: 11.5px; font-weight: 800; display: grid; place-items: center; border: 2px solid #fff; }
    .hl { font-size: 13.5px; font-weight: 600; text-align: center; line-height: 1.2; }
    .school { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 6px; padding: 4px 10px 4px 4px; border-radius: 99px; background: rgba(255,255,255,.16); font-size: 12.5px; font-weight: 700; color: #fff; max-width: 100%; animation: schoolIn .5s cubic-bezier(.2,.8,.2,1) both; }
    .school img { width: 24px; height: 24px; border-radius: 50%; object-fit: cover; background: #fff; }
    .school span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    @keyframes schoolIn { from { opacity: 0; transform: translateY(-6px); } }

    .airow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 4px 0 14px; }
    .aib { display: grid; justify-items: center; gap: 7px; padding: 14px 4px 12px; border: 0; border-radius: 20px; background: #fff; box-shadow: 0 1px 2px rgba(15,23,42,.04), 0 8px 22px rgba(15,23,42,.07);
      font: inherit; text-decoration: none; color: #0f172a; transition: transform .18s cubic-bezier(.34,1.56,.64,1); }
    .aib:active { transform: scale(.94); } .aib b { font-size: 13px; font-weight: 700; }
    .aii { position: relative; width: 50px; height: 50px; border-radius: 16px; display: grid; place-items: center; color: #fff; font-size: 25px; background-size: 200% 200%; animation: aiShift 6s ease-in-out infinite; }
    .aii ion-icon { animation: bob 3s ease-in-out infinite; }
    .brief-i { background-image: linear-gradient(135deg, #f59e0b, #f97316, #ec4899); box-shadow: 0 8px 18px rgba(249,115,22,.35); }
    .ask-i { background-image: linear-gradient(135deg, #7c3aed, #4f46e5, #06b6d4); box-shadow: 0 8px 18px rgba(79,70,229,.35); }
    .q-i { background-image: linear-gradient(135deg, #10b981, #14b8a6, #3b82f6); box-shadow: 0 8px 18px rgba(16,185,129,.35); }
    .ask-i ion-icon { animation-delay: .4s; } .q-i ion-icon { animation-delay: .8s; }
    .dot { position: absolute; top: -3px; right: -3px; width: 12px; height: 12px; border-radius: 50%; background: #22c55e; border: 2px solid #fff; }
    @keyframes bob { 0%, 100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-3px) rotate(-6deg); } }
    .bscrim { position: fixed; inset: 0; z-index: 40; background: rgba(15,23,42,.45); backdrop-filter: blur(3px); animation: bfade .2s ease; }
    .bsheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 41; max-height: 80vh; overflow-y: auto; padding: 10px 18px calc(22px + env(safe-area-inset-bottom)); border-radius: 26px 26px 0 0; color: #fff;
      background-image: linear-gradient(140deg, #4338ca, #6d28d9, #2563eb); box-shadow: 0 -20px 50px rgba(15,23,42,.35); animation: bup .35s cubic-bezier(.2,.8,.2,1); }
    .grab { width: 42px; height: 5px; border-radius: 99px; background: rgba(255,255,255,.4); margin: 0 auto 12px; }
    @keyframes bup { from { transform: translateY(100%); } } @keyframes bfade { from { opacity: 0; } }
    .bget { display: inline-flex; align-items: center; gap: 8px; margin-top: 4px; border: 0; border-radius: 14px; padding: 11px 16px; font: inherit; font-weight: 700; font-size: 15px; color: #4338ca; background: #fff; box-shadow: 0 6px 18px rgba(0,0,0,.12); }
    .bhint { margin-top: 8px; font-size: 13px; opacity: .85; } .ai-shine.light { background: linear-gradient(90deg,#e0e7ff 0%,#e0e7ff 35%,#fff 50%,#e0e7ff 65%,#e0e7ff 100%); background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .date { font-size: 13px; opacity: 0.8; }
    h1 { margin: 4px 0 0; font-size: 25px; font-weight: 800; letter-spacing: -0.6px; }
    .wave { display: inline-block; animation: wave 2.4s ease-in-out 1; transform-origin: 70% 70%; }
    @keyframes wave { 10%, 30% { transform: rotate(14deg); } 20% { transform: rotate(-8deg); } 40%, 100% { transform: none; } }
    .acts { display: flex; gap: 8px; }
    .lang, .me { height: 38px; min-width: 38px; padding: 0 10px; border-radius: 12px; display: grid; place-items: center; font-size: 13px; font-weight: 700; color: #fff;
      background: rgba(255, 255, 255, 0.16); border: 1px solid rgba(255, 255, 255, 0.25); text-decoration: none; }
    .kids { margin-top: 16px; }
    .kid { display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px 6px 6px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(255, 255, 255, 0.12); color: #fff; font: inherit; font-weight: 600; font-size: 14px; }
    .kid.on { background: #fff; color: var(--tq-navy); }
    .kav { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 800; }
    .child { display: flex; align-items: center; gap: 14px; padding: 16px; }
    .cav { width: 54px; height: 54px; flex: 0 0 54px; border-radius: 18px; display: grid; place-items: center; font-weight: 800; font-size: 18px; }
    .cinfo { flex: 1; min-width: 0; }
    .cname { font-weight: 750; font-size: 17px; letter-spacing: -0.3px; }
    .cmeta { font-size: 13px; color: var(--tq-muted); margin-top: 2px; }
    .badge { padding: 6px 10px; border-radius: 10px; background: #e8f8ee; color: #15803d; font-size: 12px; font-weight: 700; }
    .unlinked { display: flex; gap: 12px; font-size: 13.5px; color: #92400e; line-height: 1.45; }
    .unlinked ion-icon { font-size: 22px; flex: 0 0 22px; color: #d97706; }

    .brief { margin-top: 16px; padding: 16px; border-radius: 22px; position: relative; color: #fff; overflow: hidden;
      background: radial-gradient(120% 140% at 0% 0%, rgba(30, 167, 255, 0.35) 0%, rgba(30, 167, 255, 0) 50%), linear-gradient(135deg, #3b1d8f 0%, #4f2bd8 45%, #1447e6 100%);
      box-shadow: 0 14px 30px rgba(79, 43, 216, 0.3); }
    .brief::after { content: ''; position: absolute; right: -40px; top: -40px; width: 140px; height: 140px; border-radius: 50%; background: rgba(255, 255, 255, 0.08); }
    .bhead { display: flex; align-items: center; gap: 10px; position: relative; z-index: 1; }
    .bicon { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; background: rgba(255, 255, 255, 0.18); font-size: 20px; }
    .btitle { flex: 1; display: flex; flex-direction: column; }
    .btitle span { font-size: 12px; opacity: 0.8; }
    .ghost { width: 36px; height: 36px; border-radius: 11px; border: 0; color: #fff; background: rgba(255, 255, 255, 0.14); font-size: 18px; display: grid; place-items: center; }
    .btext { margin-top: 12px; white-space: pre-line; font-size: 14.5px; line-height: 1.55; position: relative; z-index: 1; }
    .bload, .berr { margin-top: 12px; font-size: 14px; opacity: 0.9; display: flex; align-items: center; gap: 8px; }
    .bfoot { margin-top: 12px; position: relative; z-index: 1; }
    .bcta { display: inline-flex; align-items: center; gap: 6px; padding: 9px 14px; border-radius: 12px; background: #fff; color: #4f2bd8; font-weight: 700; font-size: 13.5px; text-decoration: none; }

    .glance { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
    .gl { padding: 14px; text-decoration: none; color: var(--tq-text); }
    .gico { width: 40px; height: 40px; border-radius: 13px; display: grid; place-items: center; font-size: 21px; margin-bottom: 10px; }
    .gval { font-size: 22px; font-weight: 800; letter-spacing: -0.6px; }
    .glab { font-size: 13px; font-weight: 650; margin-top: 2px; }
    .gsub { font-size: 12px; color: var(--tq-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
    .q { display: flex; flex-direction: column; align-items: center; gap: 7px; text-decoration: none; color: #334155; font-size: 12px; font-weight: 600; text-align: center; line-height: 1.2; }
    .qi { width: 56px; height: 56px; border-radius: 19px; display: grid; place-items: center; color: #fff; font-size: 25px; box-shadow: 0 8px 18px rgba(15, 23, 42, 0.12); }
    .q:active .qi { transform: scale(0.94); }

    .learn { margin-top: 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px; border-radius: 22px; text-decoration: none; color: #fff;
      background: linear-gradient(120deg, #f97316 0%, #ec4899 60%, #8b5cf6 100%); box-shadow: 0 12px 26px rgba(236, 72, 153, 0.28); }
    .learn b { display: block; font-size: 17px; }
    .learn span { font-size: 13px; opacity: 0.92; }
    .lgo { font-size: 40px; }

    .list { overflow: hidden; }
    .note { display: flex; gap: 12px; align-items: center; padding: 14px; text-decoration: none; color: var(--tq-text); }
    .note + .note { border-top: 1px solid var(--tq-border); }
    .nd { width: 38px; height: 38px; flex: 0 0 38px; border-radius: 12px; display: grid; place-items: center; background: #fff5e0; color: #b45309; font-size: 19px; }
    .nt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .nt b { font-size: 14.5px; }
    .nt small { font-size: 12.5px; color: var(--tq-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nwhen { font-size: 11.5px; color: #94a3b8; white-space: nowrap; }
    .fx-title a { text-decoration: none; }
    .wk { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 13px 15px; text-decoration: none; color: var(--tq-text); }
    .wk .wi { width: 42px; height: 42px; border-radius: 14px; display: grid; place-items: center; font-size: 21px; color: #fff; background: linear-gradient(135deg,#0ea5e9,#7c3aed); }
    .wk .wt { flex: 1; display: flex; flex-direction: column; } .wk .wt small { color: var(--tq-muted); font-size: 12.5px; }
    .wk > ion-icon { color: #94a3b8; font-size: 20px; }
  `,
})
export class FamilyHomePage {
  private api = inject(ApiService);
  private router = inject(Router);
  protected auth = inject(AuthService);
  protected ai = inject(AiService);
  protected family = inject(FamilyService);
  protected chatBadge = inject(ChatBadgeService);
  protected today = todayLabel();
  protected hello = greeting();
  protected ini = initials;
  protected tone = tint;
  protected fmt = formatValue;
  protected first = (n: string) => String(n || '').split(' ')[0];

  protected isStudent = computed(() => this.auth.user()?.role === 'STUDENT');
  protected firstName = computed(() => this.first(this.auth.user()?.name || ''));
  protected myInitials = computed(() => initials(this.auth.user()?.name));
  protected child = computed(() => this.family.selected());
  private mods = computed(() => this.auth.viewable()); // plan + Parent setting from the School Admin

  protected brief = signal('');
  protected briefBusy = signal(false);
  protected briefErr = signal('');
  private homework = signal<any[]>([]);
  private fees = signal<any[]>([]);
  private events = signal<any[]>([]);
  protected notices = signal<any[]>([]);

  protected glance = computed<Glance[]>(() => {
    const c = this.child();
    if (!c) return [];
    const m = this.mods();
    const now = new Date(new Date().toDateString()).getTime();
    const out: Glance[] = [];
    if (m.has('HOMEWORK')) {
      const due = this.homework().filter((h) => String(h.classId) === String(c.classId) && (!h.dueDate || new Date(h.dueDate).getTime() >= now));
      out.push({ label: 'Homework', value: String(due.length), sub: due.length ? `Next: ${due[0].title}` : 'All caught up 🎉', icon: 'book', bg: '#e8efff', fg: '#1447e6', url: '/m/homework' });
    }
    if (m.has('FEES')) {
      const open = this.fees().filter((f) => String(f.studentId) === String(c._id) && f.status !== 'PAID');
      const bal = open.reduce((a, f) => a + Math.max(0, (f.amount || 0) - (f.discount || 0) - (f.paid || 0)), 0);
      out.push({ label: 'Fees due', value: bal ? '₹' + bal.toLocaleString('en-IN') : '₹0', sub: open.length ? `${open.length} invoice${open.length > 1 ? 's' : ''} open` : 'Nothing due ✅', icon: 'wallet', bg: '#fff5e0', fg: '#b45309', url: '/m/fee-invoices' });
    }
    if (m.has('EVENTS')) {
      const up = this.events().filter((e) => e.date && new Date(e.date).getTime() >= now).sort((a, b) => +new Date(a.date) - +new Date(b.date));
      out.push({ label: 'Events', value: String(up.length), sub: up.length ? `${up[0].name} · ${formatValue(up[0].date)}` : 'No upcoming events', icon: 'sparkles', bg: '#f3ecff', fg: '#7c3aed', url: '/m/events' });
    }
    if (m.has('NOTIFICATIONS')) {
      out.push({ label: 'Notices', value: String(this.notices().length), sub: this.notices()[0]?.title || 'No new notices', icon: 'megaphone', bg: '#ffeef3', fg: '#be185d', url: '/m/notifications' });
    }
    return out;
  });

  /** School Hub tiles (only modules in the school's plan). */
  protected hub = computed(() => {
    const m = this.mods();
    const list: { label: string; icon: string; url: string; bg: string; badge?: number }[] = [];
    const add = (on: boolean, label: string, icon: string, url: string, bg: string, badge?: number) => { if (on) list.push({ label, icon, url, bg, badge }); };
    add(m.has('STUDENT_ATTENDANCE'), 'Attendance', 'person-circle', '/child/attendance', '#ffa07a');
    add(m.has('EVENTS') || m.has('EXAMS'), 'Calendar', 'calendar', '/calendar', '#a78bfa');
    add(m.has('EXAMS'), 'Exams', 'ribbon', '/child/exams', '#38bdf8');
    add(m.has('FEES'), 'Fees', 'wallet', '/child/fees', '#fb7185');
    add(m.has('LEAVE') , 'Leave', 'calendar-clear', '/m/leaves', '#a3d977');
    add(m.has('CHAT') && !this.isStudent(), 'Messages', 'mail', '/m/chat', '#f9a8d4', this.chatBadge.count());
    add(m.has('NOTIFICATIONS'), 'School feed', 'newspaper', '/m/notifications', '#facc15');
    add(m.has('HOMEWORK'), 'Homework', 'book', '/child/homework', '#4dd4c6');
    add(m.has('TIMETABLE'), 'Timetable', 'time', '/child/timetable', '#93c5fd');
    add(m.has('MEETINGS'), 'Meetings', 'videocam', '/m/meetings', '#818cf8');
    add(m.has('FEEDBACK'), 'Feedback', 'chatbox-ellipses', '/m/feedback', '#c084fc');
    add(m.has('TRANSPORT'), 'Track bus', 'bus', '/track-bus', '#86efac');
    add(m.has('TRANSPORT') && m.has('LOGISTICS'), 'My transport', 'speedometer-outline', '/my-transport', '#fde68a');   // Transport Logistics add-on
    add(m.has('TRANSPORT') && this.auth.user()?.role === 'PARENT', 'Home location', 'location-outline', '/home-location', '#c4b5fd');   // confirm the pickup location   // live bus on the map + time to the child's stop
    add(m.has('DAILY_ACTIVITIES'), 'Activities', 'color-palette', '/m/daily-activities', '#fdba74');
    add(this.ai.enabled(), 'AI Learning', 'sparkles', '/m/ai-learning', '#8b5cf6');
    add(true, 'ID card', 'qr-code-outline', '/my-id-card', '#60a5fa');
    add(true, 'Privacy', 'shield-checkmark-outline', '/privacy', '#94a3b8');
    return list;
  });

  protected quick = computed(() => {
    const m = this.mods();
    const list: { label: string; icon: string; url: string; bg: string }[] = [];
    if (this.ai.enabled()) list.push({ label: 'AI Learning', icon: 'sparkles', url: '/m/ai-learning', bg: 'linear-gradient(135deg,#6366f1,#a855f7)' });
    if (m.has('CHAT') && !this.isStudent()) list.push({ label: 'Messages', icon: 'chatbubble-ellipses', url: '/m/chat', bg: 'linear-gradient(135deg,#10b981,#0ea5e9)' });
    if (this.ai.enabled()) {
      list.push({ label: 'Ask Qivi', icon: 'sparkles', url: '/ai', bg: 'linear-gradient(135deg,#7c3aed,#1447e6)' });
      list.push({ label: 'Homework helper', icon: 'bulb', url: '/learn/helper', bg: 'linear-gradient(135deg,#f59e0b,#f97316)' });
    }
    if (m.has('TIMETABLE')) list.push({ label: 'Timetable', icon: 'time', url: '/m/timetable', bg: 'linear-gradient(135deg,#0ea5e9,#1447e6)' });
    if (m.has('LEAVE') && !this.isStudent()) list.push({ label: 'Apply leave', icon: 'calendar-clear', url: '/m/leaves/new', bg: 'linear-gradient(135deg,#14b8a6,#16a34a)' });
    if (m.has('EXAMS')) list.push({ label: 'Exams', icon: 'school', url: '/m/exams', bg: 'linear-gradient(135deg,#ec4899,#be185d)' });
    if (m.has('FEES')) list.push({ label: 'Fees', icon: 'wallet', url: '/m/fee-invoices', bg: 'linear-gradient(135deg,#f97316,#ea580c)' });
    if (m.has('DAILY_ACTIVITIES')) list.push({ label: 'Activities', icon: 'color-palette', url: '/m/daily-activities', bg: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' });
    if (m.has('TRANSPORT')) list.push({ label: 'Transport', icon: 'bus', url: '/m/transport', bg: 'linear-gradient(135deg,#22c55e,#15803d)' });
    return list.slice(0, 10);
  });

  ionViewWillEnter() {
    this.load();
    this.checkConsent();
  }

  /** DPDP Act 2023: parents accept the school's privacy notice once (and again when it changes). */
  private async checkConsent() {
    try {
      if (sessionStorage.getItem('tq-consent-ok')) return;
      const c = (await this.api.get('/school/privacy/consent')).data;
      if (c.required) this.router.navigateByUrl('/consent', { replaceUrl: true });
      else sessionStorage.setItem('tq-consent-ok', c.version);
    } catch { /* older server or offline: do not block */ }
  }

  private async load() {
    const kids = await this.family.load();
    if (!this.family.selectedId() && kids[0]) this.family.select(kids[0]._id);
    const m = this.mods();
    const get = (path: string, key: 'homework' | 'fees' | 'events' | 'notices', query: Record<string, any> = { limit: 50 }) => {
      const cached = this.api.peek(path, query);
      if (cached) this[key].set(cached.data.items);
      return this.api.get(path, query).then((r) => this[key].set(r.data.items)).catch(() => {});
    };
    const jobs: Promise<any>[] = [];
    if (m.has('HOMEWORK')) jobs.push(get('/school/homework', 'homework'));
    if (m.has('FEES')) jobs.push(get('/school/fee-invoices', 'fees'));
    if (m.has('EVENTS')) jobs.push(get('/school/events', 'events'));
    if (m.has('NOTIFICATIONS')) jobs.push(get('/school/notifications', 'notices', { limit: 3 }));
    this.showSavedBrief();
    await Promise.all(jobs);
  }

  /** Today's brief, if it was already made on this phone (no AI call). */
  private showSavedBrief() {
    const c = this.child();
    this.briefErr.set('');
    this.brief.set(c ? getBrief<string>(`${this.auth.user()?.id}:${c._id}`, this.ai.lang()) || '' : '');
  }

  protected briefOpen = signal(false);
  /** Today's brief icon: opens the sheet; makes the brief only if it was not made today. */
  openBrief() { this.briefOpen.set(true); if (!this.brief() && !this.briefBusy()) this.loadBrief(false); }

  /** Made only when the parent taps for it. */
  async loadBrief(refresh: boolean) {
    const c = this.child();
    if (!this.ai.enabled() || !c) return;
    this.briefBusy.set(true);
    this.briefErr.set('');
    try {
      const text = await this.ai.dailySummary(c._id, refresh);
      this.brief.set(text);
      setBrief(`${this.auth.user()?.id}:${c._id}`, this.ai.lang(), text);
    } catch (e: any) {
      this.briefErr.set(e?.message || 'Qivi could not prepare the brief right now.');
    } finally {
      this.briefBusy.set(false);
    }
  }

  pick(id: string) {
    this.family.select(id);
    this.showSavedBrief();
  }

  async toggleLang() {
    await this.ai.setLang(this.ai.lang() === 'ta' ? 'en' : 'ta');
    this.showSavedBrief();
  }

  /** Pull down to refresh: fresh data from the server (the AI brief is not remade – use its own button). */
  async refresh(ev: CustomEvent) {
    try {
      await Promise.all([this.auth.loadModules(), this.family.load(true)]);
      await this.load();
    } finally { (ev.target as HTMLIonRefresherElement).complete(); }
  }
}
