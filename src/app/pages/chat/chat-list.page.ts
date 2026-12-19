import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar, NavController } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { initials, tint } from '../../core/format';
import { ago } from './chat-shared';

/** Parent ↔ teacher messages: list of chats, and "New message" to pick a teacher (parents) or a parent (teachers). */
@Component({
  selector: 'app-chat-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Messages</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().then(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (canWrite) {
          <div class="seg">
            <button [class.on]="view() === 'chats'" (click)="view.set('chats')">Chats{{ unreadTotal() ? ' (' + unreadTotal() + ')' : '' }}</button>
            <button [class.on]="view() === 'new'" (click)="openNew()">+ New message</button>
          </div>
        } @else {
          <p class="note">Parents’ messages to the <b>School office</b> come here – open one to reply. You can also read every parent–teacher chat (only they can write in those).</p>
          @if (settings(); as cs) {
            <details class="tq-card sets">
              <summary><ion-icon name="settings-outline" /> Chat settings <small>{{ !cs.enabled ? 'Chat is off' : (cs.parentTeacherEnabled ? 'Parent–teacher on' : 'Parent–teacher off') + ' · ' + (cs.parentSchoolEnabled ? 'Office on' : 'Office off') }}</small></summary>
              <label class="sw"><span><b>Chat</b><small>Turn all messaging on or off</small></span><input type="checkbox" [checked]="cs.enabled" (change)="saveSetting('enabled', $any($event.target).checked)" /></label>
              <label class="sw" [class.dim]="!cs.enabled"><span><b>Parent ↔ teacher</b><small>Parents and teachers message each other</small></span><input type="checkbox" [disabled]="!cs.enabled" [checked]="cs.parentTeacherEnabled" (change)="saveSetting('parentTeacherEnabled', $any($event.target).checked)" /></label>
              <label class="sw" [class.dim]="!cs.enabled"><span><b>Parent ↔ School office</b><small>Parents message the school admin</small></span><input type="checkbox" [disabled]="!cs.enabled" [checked]="cs.parentSchoolEnabled" (change)="saveSetting('parentSchoolEnabled', $any($event.target).checked)" /></label>
            </details>
          }
        }
        @if (err()) { <div class="tq-card tq-pad err">{{ err() }}</div> }

        @if (view() === 'chats') {
          @if (threads() === null) { <div class="tq-empty"><ion-spinner /></div> }
          @for (t of threads(); track t._id) {
            <button class="tq-card row" (click)="go(t._id)">
              <span class="tq-avatar" [style.background]="tone(t.title).bg" [style.color]="tone(t.title).fg">{{ t.office && isParent ? '🏫' : ini(t.title) }}</span>
              <span class="grow">
                <span class="l1"><b>{{ t.title }}</b>@if (t.readOnly) { <small class="ro">view only</small> }<small>{{ when(t.lastAt) }}</small></span>
                <span class="l2">About {{ t.studentName }}{{ t.className ? ' · ' + t.className : '' }}</span>
                <span class="l3" [class.bold]="t.unread">{{ t.lastMine ? 'You: ' : '' }}{{ t.lastText || 'No messages yet – say hello 👋' }}</span>
              </span>
              @if (t.unread) { <span class="badge">{{ t.unread }}</span> }
            </button>
          } @empty {
            @if (threads() !== null) {
              <div class="tq-card tq-empty"><div class="ico"><ion-icon name="chatbubbles-outline" /></div><h3>No messages yet</h3>
                <p>{{ isParent ? 'Message your child’s class teacher or subject teachers.' : isTeacher ? 'Message the parents of students in your classes.' : 'Parent–teacher chats will appear here.' }}</p>
                @if (canWrite) { <button class="btn" (click)="openNew()">Start a chat</button> }</div>
            }
          }
        } @else {
          <input class="sel search" type="search" [placeholder]="isParent ? 'Search teacher or subject' : 'Search student, parent or class'" [value]="q()" (input)="q.set($any($event.target).value)" />
          @if (contacts() === null) { <div class="tq-empty"><ion-spinner /></div> }
          @for (g of groups(); track g.label) {
            <div class="tq-section-title">{{ g.label }}</div>
            @for (c of g.items; track c.key) {
              <button class="tq-card row" (click)="start(c)" [disabled]="busy()">
                <span class="tq-avatar" [style.background]="tone(c.name).bg" [style.color]="tone(c.name).fg">{{ c.raw.office ? '🏫' : ini(c.name) }}</span>
                <span class="grow"><span class="l1"><b>{{ c.name }}</b></span><span class="l2">{{ c.sub }}</span></span>
                <ion-icon name="chevron-forward-outline" />
              </button>
            }
          } @empty {
            @if (contacts() !== null) { <div class="tq-card tq-pad muted">{{ isParent ? 'No contacts yet. Please ask the school office to add your child’s class teacher and subject teachers (with app logins).' : 'No parents with an app login in your classes yet.' }}</div> }
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .sets { padding: 4px 14px; margin-bottom: 12px; } .sets summary { display: flex; align-items: center; gap: 8px; padding: 10px 0; font-weight: 700; cursor: pointer; }
    .sets summary small { margin-left: auto; color: var(--tq-muted); font-weight: 500; font-size: 12px; }
    .sw { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-top: 1px solid #f1f5f9; }
    .sw span { display: grid; gap: 2px; } .sw small { color: var(--tq-muted); font-size: 12.5px; } .sw.dim { opacity: .5; }
    .sw input { width: 44px; height: 26px; appearance: none; border-radius: 99px; background: #cbd5e1; position: relative; transition: background .2s; flex: none; }
    .sw input::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.2); transition: transform .2s; }
    .sw input:checked { background: #16a34a; } .sw input:checked::after { transform: translateX(18px); }
    .seg { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; background: #eef2f7; padding: 4px; border-radius: 14px; margin-bottom: 12px; }
    .seg button { border: 0; background: none; border-radius: 11px; padding: 10px; font: inherit; font-weight: 650; color: #475569; }
    .seg button.on { background: #fff; color: var(--tq-blue); box-shadow: 0 2px 6px rgba(15,23,42,.08); }
    .row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 8px; border: 0; text-align: left; font: inherit; color: inherit; }
    .grow { flex: 1; min-width: 0; display: grid; gap: 2px; }
    .l1 { display: flex; justify-content: space-between; gap: 8px; } .l1 b { font-size: 15.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .l1 small { color: var(--tq-muted); font-size: 12px; white-space: nowrap; }
    .l2 { font-size: 12.5px; color: var(--tq-blue); font-weight: 600; } .l3 { font-size: 14px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .l3.bold { color: #0f172a; font-weight: 650; }
    .badge { min-width: 22px; height: 22px; padding: 0 6px; border-radius: 99px; background: #16a34a; color: #fff; font-size: 12px; font-weight: 750; display: grid; place-items: center; }
    .sel { width: 100%; height: 44px; border: 1px solid var(--tq-border); border-radius: 12px; padding: 0 12px; font: inherit; font-size: 15px; background: #fff; }
    .btn { margin-top: 12px; height: 44px; padding: 0 20px; border: 0; border-radius: 12px; background: var(--tq-blue); color: #fff; font: inherit; font-weight: 700; }
    .ro { background: #f1f5f9; color: #64748b !important; padding: 1px 6px; border-radius: 6px; }
    .note { font-size: 13.5px; color: var(--tq-muted); margin: 0 4px 12px; } .muted { color: var(--tq-muted); font-size: 14px; } .err { color: #b45309; }
  `,
})
export class ChatListPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private nav = inject(NavController);
  protected isParent = this.auth.user()?.role === 'PARENT';
  protected isTeacher = this.auth.user()?.role === 'TEACHER';
  protected canWrite = this.isParent || this.isTeacher;
  protected view = signal<'chats' | 'new'>('chats');
  protected threads = signal<any[] | null>(null);
  protected contacts = signal<any[] | null>(null);
  protected err = signal('');
  protected busy = signal(false);
  protected q = signal('');
  protected tone = tint;
  protected ini = initials;
  protected when = ago;
  protected unreadTotal = computed(() => (this.threads() || []).reduce((a, t) => a + (t.unread || 0), 0));
  protected groups = computed(() => {
    const q = this.q().trim().toLowerCase();
    const list = (this.contacts() || []).map((c) => this.isParent
      ? { key: c.studentId + c.teacherUserId, raw: c, name: c.name, sub: c.subjects.join(', '), group: `${c.studentName}${c.className ? ' · ' + c.className : ''}` }
      : { key: c.studentId + c.parentUserId, raw: c, name: c.name, sub: `Parent of ${c.studentName}${c.rollNo ? ' (Roll ' + c.rollNo + ')' : ''}`, group: c.className || 'Students' })
      .filter((c) => !q || `${c.name} ${c.sub} ${c.group}`.toLowerCase().includes(q));
    const by = new Map<string, any[]>();
    for (const c of list) by.set(c.group, [...(by.get(c.group) || []), c]);
    return [...by.entries()].map(([label, items]) => ({ label, items }));
  });

  protected settings = signal<any>(null);
  ionViewWillEnter() {
    this.load();
    if (this.auth.user()?.role === 'SCHOOL_ADMIN') this.api.get('/school/chat/settings').then((r) => this.settings.set(r.data.settings)).catch(() => {});
  }
  async saveSetting(key: string, value: boolean) {
    const before = this.settings();
    this.settings.set({ ...before, [key]: value });
    try {
      const r = await this.api.put('/school/chat/settings', { [key]: value });
      this.settings.set(r.data.settings);
      this.ui.toast('Chat settings saved', 'success');
    } catch (e) { this.settings.set(before); this.ui.error(e); }
  }
  async load() {
    try { this.threads.set((await this.api.get('/school/chat/threads')).data.items || []); this.err.set(''); }
    catch (e: any) { this.threads.set([]); this.err.set(e?.message || 'Could not load messages.'); }
  }
  async openNew() {
    this.view.set('new');
    if (this.contacts() !== null) return;
    try { this.contacts.set((await this.api.get('/school/chat/contacts')).data.items || []); }
    catch (e: any) { this.contacts.set([]); this.err.set(e?.message); }
  }
  go(id: string) { this.nav.navigateForward(['/chat', id]); }
  async start(c: any) {
    this.busy.set(true);
    try {
      const body = this.isParent ? { studentId: c.raw.studentId, teacherUserId: c.raw.teacherUserId } : { studentId: c.raw.studentId, parentUserId: c.raw.parentUserId };
      const t = (await this.api.post('/school/chat/threads', body)).data.thread;
      this.view.set('chats');
      this.go(t._id);
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
