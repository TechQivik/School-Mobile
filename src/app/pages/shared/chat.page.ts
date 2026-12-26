import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonSpinner, IonTitle,
  IonToggle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';

interface ChatSettings { enabled: boolean; parentTeacherEnabled: boolean; parentSchoolEnabled: boolean; }
interface ChatThread {
  _id: string; title: string; studentId: string; studentName: string; className?: string; office?: boolean;
  unread: number; lastText?: string; lastAt?: string; lastMine?: boolean; readOnly?: boolean;
}
interface Contact {
  studentId: string; studentName: string; className?: string; name: string; office?: boolean; subjects?: string[];
  teacherUserId?: string; parentUserId?: string;
}
interface ChatMessage { _id: string; text: string; senderUserId: string; senderRole: string; mine: boolean; createdAt: string; }

@Component({
  selector: 'app-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonButton, IonIcon,
    IonItem, IonSpinner, IonToggle,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar class="chat-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons>
        <ion-title>School messages</ion-title>
        <ion-buttons slot="end"><ion-button aria-label="Refresh messages" (click)="refresh()"><ion-icon name="refresh-outline" /></ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content #content class="chat-content">
      <div class="chat-body">
        @if (isAdmin() && settings(); as s) {
          <section class="settings-card">
            <div class="section-title"><span class="settings-icon"><ion-icon name="options-outline" /></span><div><b>Chat access</b><small>Manage communication for your school.</small></div></div>
            <ion-item lines="none"><ion-toggle [checked]="s.enabled" (ionChange)="changeSetting('enabled', $event.detail.checked)">Chat module</ion-toggle></ion-item>
            <ion-item lines="none"><ion-toggle [checked]="s.parentTeacherEnabled" (ionChange)="changeSetting('parentTeacherEnabled', $event.detail.checked)">Parent–Teacher chat</ion-toggle></ion-item>
            <ion-item lines="none"><ion-toggle [checked]="s.parentSchoolEnabled" (ionChange)="changeSetting('parentSchoolEnabled', $event.detail.checked)">Parent–School Administration chat</ion-toggle></ion-item>
            <ion-button expand="block" (click)="saveSettings()" [disabled]="savingSettings()">@if (savingSettings()) { Saving… } @else { Save chat settings }</ion-button>
          </section>
        }

        @if (error()) { <div class="chat-error">{{ error() }}</div> }
        @if (!settings() && !error()) { <div class="chat-center"><ion-spinner name="crescent" /> Checking chat access…</div> }
        @if (settings(); as s) {
          @if (!canChat()) {
            <div class="chat-disabled"><ion-icon name="chatbubbles-outline" /><b>Chat is unavailable</b><span>{{ !s.enabled ? 'Chat has been disabled by your School Admin.' : 'Chat for your account is currently disabled by your School Admin.' }}</span></div>
          } @else if (activeThread(); as thread) {
            <section class="message-view">
              <button class="back-list" (click)="closeThread()"><ion-icon name="arrow-back-outline" /> All conversations</button>
              <div class="active-contact"><span class="avatar">{{ initials(thread.title) }}</span><div><b>{{ thread.title }}</b><small>{{ thread.studentName }}{{ thread.className ? ' · ' + thread.className : '' }}</small></div><span class="live"><i></i> Live</span></div>
              @if (thread.readOnly) { <div class="read-only"><ion-icon name="shield-checkmark-outline" /> Administration can review this conversation; only its participants can reply.</div> }
              <div class="message-list" #messageList>
                @if (canLoadOlder()) { <button class="older-button" (click)="loadOlder()" [disabled]="loadingOlder()">{{ loadingOlder() ? 'Loading earlier messages…' : 'Load earlier messages' }}</button> }
                @if (loadingMessages() && !messages().length) { <div class="chat-center"><ion-spinner name="crescent" /> Loading messages…</div> }
                @if (!loadingMessages() && !messages().length) { <div class="chat-center"><ion-icon name="chatbubble-ellipses-outline" /><b>Start the conversation</b><span>Messages stay in sync between web and mobile.</span></div> }
                @for (message of messages(); track message._id) {
                  <article class="message" [class.mine]="message.mine">
                    @if (!message.mine) { <small>{{ roleName(message.senderRole) }}</small> }
                    <div class="bubble">{{ message.text }}</div>
                    <time>{{ time(message.createdAt) }} @if (message.mine) { <ion-icon name="checkmark-done-outline" /> }</time>
                  </article>
                }
              </div>
              @if (!thread.readOnly) {
                <form class="compose" (ngSubmit)="send()">
                  <textarea name="draft" [(ngModel)]="draft" maxlength="2000" rows="2" placeholder="Write a message…" [disabled]="sending()"></textarea>
                  <ion-button type="submit" [disabled]="!draft.trim() || sending()">@if (sending()) { Sending… } @else { <ion-icon slot="start" name="send-outline" /> Send }</ion-button>
                </form>
              }
            </section>
          } @else {
            <section class="list-view">
              @if (!isAdmin()) {
                <div class="list-title">{{ isParent() ? 'Teachers for your children' : 'Parents in your classes' }}</div>
                @for (contact of contacts(); track contact.studentId + (contact.teacherUserId || contact.parentUserId)) {
                  <button class="contact-row" (click)="openContact(contact)">
                    <span class="avatar" [class.office]="contact.office">{{ contact.office ? 'S' : initials(contact.name) }}</span>
                    <span class="row-copy"><b>{{ contact.name }}</b><small>{{ contact.studentName }}{{ contact.className ? ' · ' + contact.className : '' }}</small><small class="row-note">{{ contact.office ? 'School Administration' : (contact.subjects || []).join(', ') || 'Teacher' }}</small></span>
                    <ion-icon name="chatbubble-ellipses-outline" />
                  </button>
                } @empty { <div class="no-contacts">No chat contacts are enabled for your account.</div> }
              }
              <div class="list-title">{{ isAdmin() ? 'Inbox' : 'Recent conversations' }}</div>
              @for (thread of threads(); track thread._id) {
                <button class="thread-row" (click)="selectThread(thread._id)">
                  <span class="avatar">{{ initials(thread.title) }}</span><span class="row-copy"><b>{{ thread.title }}</b><small>{{ thread.lastText || (thread.studentName + ' · ' + (thread.className || '')) }}</small><small class="row-note">{{ thread.studentName }}{{ thread.className ? ' · ' + thread.className : '' }}</small></span>
                  @if (thread.unread) { <span class="unread">{{ thread.unread > 9 ? '9+' : thread.unread }}</span> }
                </button>
              } @empty { <div class="no-contacts">{{ isAdmin() ? 'Parent office conversations will appear here.' : 'Choose a contact above to start a conversation.' }}</div> }
            </section>
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .chat-toolbar { --background: var(--tq-blue); --color: #fff; }
    .chat-content { --background: #f5f7fb; }
    .chat-body { max-width: 760px; min-height: 100%; margin: 0 auto; padding: 14px; }
    .settings-card,.list-view,.message-view { border: 1px solid var(--tq-border); border-radius: 18px; background: #fff; box-shadow: 0 6px 20px rgba(15,23,42,.05); overflow: hidden; }
    .settings-card { padding: 12px 14px; margin-bottom: 14px; }
    .section-title { display: flex; align-items: center; gap: 10px; padding: 4px 2px 9px; }
    .settings-icon { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; color: #665bd4; background: #f0efff; font-size: 19px; }
    .section-title div,.row-copy,.active-contact div { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
    .section-title b { font-size: 14px; } .section-title small { font-size: 11px; color: var(--tq-muted); }
    .settings-card ion-item { --padding-start: 4px; --inner-padding-end: 4px; font-size: 13px; }
    .settings-card ion-button { margin-top: 6px; }
    .list-title { padding: 13px 15px 8px; color: var(--tq-muted); font-weight: 750; font-size: 11px; letter-spacing: .45px; text-transform: uppercase; }
    .contact-row,.thread-row { display: flex; width: 100%; align-items: center; gap: 11px; padding: 11px 14px; border: 0; border-top: 1px solid #eef0f5; background: #fff; text-align: left; color: var(--tq-text); }
    .contact-row:active,.thread-row:active { background: #f7f6ff; }
    .avatar { display: grid; place-items: center; flex: 0 0 40px; width: 40px; height: 40px; border-radius: 14px; color: #5b52c6; background: #efedff; font-weight: 800; font-size: 12px; }
    .avatar.office { color: #2574a9; background: #e8f4ff; }
    .row-copy { flex: 1; }
    .row-copy b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
    .row-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--tq-muted); }
    .row-copy .row-note { font-size: 10px; color: #9da2af; }
    .contact-row > ion-icon { color: #7469d8; font-size: 20px; }
    .unread { min-width: 21px; padding: 4px; border-radius: 12px; color: #fff; background: #655bd3; font-size: 10px; text-align: center; }
    .no-contacts { padding: 8px 15px 17px; color: #9399a8; font-size: 12px; line-height: 1.5; }
    .message-view { min-height: min(76vh,740px); display: flex; flex-direction: column; }
    .back-list { display: flex; align-items: center; gap: 6px; padding: 10px 13px; border: 0; background: #fafaff; color: #665bd4; font: inherit; font-size: 12px; }
    .active-contact { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-top: 1px solid #eef0f5; border-bottom: 1px solid #eef0f5; }
    .active-contact div { flex: 1; }
    .active-contact b { font-size: 13px; }
    .active-contact small { color: var(--tq-muted); font-size: 10px; }
    .live { display: flex; align-items: center; gap: 5px; font-size: 10px; color: #278568; }
    .live i { width: 7px; height: 7px; border-radius: 50%; background: #2bb38a; }
    .read-only { display: flex; align-items: center; gap: 7px; padding: 9px 13px; color: #92733b; background: #fff8e9; font-size: 10px; }
    .message-list { flex: 1; min-height: 270px; max-height: 58vh; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 14px; background: linear-gradient(#fbfbff,#fff); }
    .older-button { align-self: center; padding: 7px 12px; border: 0; border-radius: 20px; color: #665bd4; background: #f0efff; font: inherit; font-size: 10px; font-weight: 700; }
    .message { display: flex; max-width: 86%; flex-direction: column; align-items: flex-start; gap: 4px; align-self: flex-start; }
    .message.mine { align-items: flex-end; align-self: flex-end; }
    .message > small { padding: 0 4px; color: #9499a8; font-size: 9px; }
    .bubble { padding: 10px 12px; border: 1px solid #eaecf3; border-radius: 4px 14px 14px 14px; background: #fff; color: #34394f; font-size: 13px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
    .message.mine .bubble { border-color: #e1deff; border-radius: 14px 4px 14px 14px; background: #efedff; color: #363260; }
    .message time { display: flex; align-items: center; gap: 3px; color: #a0a5b2; font-size: 9px; }
    .compose { display: flex; align-items: flex-end; gap: 8px; padding: 10px; border-top: 1px solid #eef0f5; }
    .compose textarea { flex: 1; min-width: 0; max-height: 120px; resize: vertical; padding: 10px; border: 1px solid #e6e8f0; border-radius: 12px; font: inherit; font-size: 13px; outline: 0; }
    .compose textarea:focus { border-color: #aaa4ed; }
    .compose ion-button { margin: 0; }
    .chat-center,.chat-disabled { display: flex; min-height: 220px; align-items: center; justify-content: center; flex-direction: column; gap: 9px; color: #9399a8; text-align: center; font-size: 12px; }
    .chat-center ion-icon,.chat-disabled ion-icon { font-size: 27px; color: #766bdb; }
    .chat-disabled { min-height: 55vh; padding: 28px; }
    .chat-disabled b { color: var(--tq-text); font-size: 15px; }
    .chat-disabled span { max-width: 280px; line-height: 1.5; }
    .chat-error { margin-bottom: 12px; padding: 11px 13px; border: 1px solid #f1d3d0; border-radius: 12px; color: #a33d3d; background: #fff3f1; font-size: 12px; }
  `,
})
export class ChatPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  protected settings = signal<ChatSettings | null>(null);
  protected error = signal('');
  protected savingSettings = signal(false);
  protected threads = signal<ChatThread[]>([]);
  protected contacts = signal<Contact[]>([]);
  protected activeId = signal('');
  protected activeThread = computed(() => this.threads().find((thread) => thread._id === this.activeId()) || null);
  protected messages = signal<ChatMessage[]>([]);
  protected canLoadOlder = signal(false);
  protected loadingOlder = signal(false);
  protected loadingMessages = signal(false);
  protected sending = signal(false);
  protected isAdmin = computed(() => this.auth.user()?.role === 'SCHOOL_ADMIN');
  protected isParent = computed(() => this.auth.user()?.role === 'PARENT');
  protected canChat = computed(() => {
    const config = this.settings();
    const role = this.auth.user()?.role;
    return !!config?.enabled && (role !== 'TEACHER' || config.parentTeacherEnabled)
      && (role !== 'PARENT' || config.parentTeacherEnabled || config.parentSchoolEnabled);
  });
  protected draft = '';
  private listTimer?: ReturnType<typeof setInterval>;
  private messageTimer?: ReturnType<typeof setInterval>;
  private messageCursor = '';
  private messageBusy = false;
  private listBusy = false;
  private pageActive = false;
  private pendingThreadId = '';

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const threadId = params.get('threadId') || '';
      this.pendingThreadId = threadId;
      if (threadId && this.threads().some((thread) => thread._id === threadId)) this.selectThread(threadId);
    });
  }

  ionViewWillEnter() {
    this.pageActive = true;
    this.loadSettings();
  }

  ionViewWillLeave() {
    this.pageActive = false;
    this.clearPolling();
  }

  protected initials(name: string) {
    return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  }

  protected roleName(role: string) {
    return role === 'PARENT' ? 'Parent' : role === 'SCHOOL_ADMIN' ? 'School office' : 'Teacher';
  }

  protected time(value: string) {
    return value ? new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  }

  private async loadSettings() {
    this.error.set('');
    try {
      const response = await this.api.request<any>('/school/chat/settings');
      this.settings.set(response.data.settings);
      if (this.canChat()) await this.startPolling();
      else this.clearPolling();
    } catch (cause: any) {
      this.error.set(cause?.message || 'Could not load chat settings.');
    }
  }

  protected async refresh() {
    await this.loadSettings();
    if (this.canChat()) await this.refreshLists();
    if (this.activeId()) await this.pollMessages();
  }

  private async startPolling() {
    await this.refreshLists();
    this.clearPolling();
    this.listTimer = setInterval(() => { void this.refreshLists(); }, 5000);
    if (this.activeId()) this.startMessagePolling();
  }

  private clearPolling() {
    if (this.listTimer) clearInterval(this.listTimer);
    if (this.messageTimer) clearInterval(this.messageTimer);
    this.listTimer = undefined;
    this.messageTimer = undefined;
  }

  private async refreshLists() {
    if (!this.pageActive || !this.canChat() || this.listBusy) return;
    this.listBusy = true;
    try {
      const [threadResult, contactResult] = await Promise.all([
        this.api.request<any>('/school/chat/threads'),
        this.isAdmin() ? Promise.resolve(null) : this.api.request<any>('/school/chat/contacts'),
      ]);
      if (!this.pageActive) return;
      this.threads.set(threadResult.data.items || []);
      if (contactResult) this.contacts.set(contactResult.data.items || []);
      const requested = this.pendingThreadId && this.threads().some((thread) => thread._id === this.pendingThreadId) ? this.pendingThreadId : '';
      if (requested) this.selectThread(requested);
      else if (this.activeId() && !this.threads().some((thread) => thread._id === this.activeId())) this.closeThread();
      this.error.set('');
    } catch (cause: any) {
      if (this.pageActive) this.error.set(cause?.message || 'Could not refresh conversations.');
    } finally { this.listBusy = false; }
  }

  protected async openContact(contact: Contact) {
    this.error.set('');
    try {
      const body = this.isParent()
        ? { studentId: contact.studentId, teacherUserId: contact.teacherUserId }
        : { studentId: contact.studentId, parentUserId: contact.parentUserId };
      const response = await this.api.post<any>('/school/chat/threads', body);
      const thread = response.data.thread as ChatThread;
      this.threads.update((items) => [thread, ...items.filter((item) => item._id !== thread._id)]);
      this.pendingThreadId = '';
      this.selectThread(thread._id);
    } catch (cause: any) { this.error.set(cause?.message || 'Could not open the conversation.'); }
  }

  protected selectThread(id: string) {
    this.activeId.set(id);
    this.messages.set([]);
    this.canLoadOlder.set(false);
    this.messageCursor = '';
    this.draft = '';
    void this.pollMessages();
    this.startMessagePolling();
  }

  protected closeThread() {
    this.activeId.set('');
    this.messages.set([]);
    this.messageCursor = '';
    if (this.messageTimer) clearInterval(this.messageTimer);
    this.messageTimer = undefined;
  }

  private startMessagePolling() {
    if (this.messageTimer) clearInterval(this.messageTimer);
    if (!this.activeId() || !this.pageActive || !this.canChat()) return;
    this.messageTimer = setInterval(() => { void this.pollMessages(); }, 2500);
  }

  private async pollMessages() {
    const threadId = this.activeId();
    if (!threadId || !this.pageActive || !this.canChat() || this.messageBusy) return;
    this.messageBusy = true;
    const cursor = this.messageCursor;
    this.loadingMessages.set(!cursor);
    try {
      const response = await this.api.request<any>(`/school/chat/threads/${threadId}/messages`, {
        query: cursor ? { afterId: cursor } : { limit: 50 },
      });
      if (!this.pageActive || threadId !== this.activeId()) return;
      const incoming = response.data.items as ChatMessage[];
      if (cursor) {
        this.messages.update((items) => {
          const known = new Set(items.map((message) => message._id));
          return [...items, ...incoming.filter((message) => !known.has(message._id))];
        });
      } else {
        this.messages.set(incoming);
        this.canLoadOlder.set(incoming.length === 50);
      }
      const last = incoming[incoming.length - 1];
      if (last) this.messageCursor = last._id;
      this.threads.update((items) => items.map((thread) => thread._id === threadId ? { ...thread, unread: 0 } : thread));
      this.error.set('');
    } catch (cause: any) {
      if (threadId === this.activeId()) this.error.set(cause?.message || 'Could not load messages.');
    } finally {
      this.messageBusy = false;
      this.loadingMessages.set(false);
    }
  }

  protected async loadOlder() {
    const first = this.messages()[0];
    const threadId = this.activeId();
    if (!first || !threadId || this.loadingOlder()) return;
    this.loadingOlder.set(true);
    this.error.set('');
    try {
      const response = await this.api.request<any>(`/school/chat/threads/${threadId}/messages`, {
        query: { beforeId: first._id, limit: 50 },
      });
      if (threadId !== this.activeId()) return;
      const older = response.data.items as ChatMessage[];
      const known = new Set(this.messages().map((message) => message._id));
      this.messages.update((items) => [...older, ...items.filter((message) => !known.has(message._id))]);
      this.canLoadOlder.set(older.length === 50);
    } catch (cause: any) { this.error.set(cause?.message || 'Earlier messages could not be loaded.'); }
    finally { this.loadingOlder.set(false); }
  }

  protected async send() {
    const thread = this.activeThread();
    const text = this.draft.trim();
    if (!thread || thread.readOnly || !text || this.sending()) return;
    this.sending.set(true);
    this.error.set('');
    try {
      const response = await this.api.post<any>(`/school/chat/threads/${thread._id}/messages`, { text });
      const message = response.data.message as ChatMessage;
      this.messages.update((items) => [...items.filter((item) => item._id !== message._id), message]);
      this.messageCursor = message._id;
      this.draft = '';
      this.threads.update((items) => items.map((item) => item._id === thread._id
        ? { ...item, lastText: message.text, lastAt: message.createdAt, lastMine: true }
        : item));
    } catch (cause: any) { this.error.set(cause?.message || 'Message could not be sent.'); }
    finally { this.sending.set(false); }
  }

  protected changeSetting(key: keyof ChatSettings, value: boolean) {
    this.settings.update((current) => current ? { ...current, [key]: value } : current);
  }

  protected async saveSettings() {
    const config = this.settings();
    if (!config || !this.isAdmin()) return;
    this.savingSettings.set(true);
    this.error.set('');
    try {
      const response = await this.api.put<any>('/school/chat/settings', config);
      this.settings.set(response.data.settings);
      if (this.canChat()) await this.startPolling();
      else { this.clearPolling(); this.threads.set([]); this.contacts.set([]); this.closeThread(); }
    } catch (cause: any) { this.error.set(cause?.message || 'Chat settings could not be saved.'); }
    finally { this.savingSettings.set(false); }
  }
}
