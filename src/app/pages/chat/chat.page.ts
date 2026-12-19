import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { LinkTextComponent } from '../shared/link-text.component';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { CHAT_LANGS, chatLangs, dayLabel, langName, saveChatLangs } from './chat-shared';

interface Msg { _id: string; text: string; mine: boolean; createdAt: string; tr?: string; trLang?: string; showTr?: boolean; trBusy?: boolean; }

/**
 * One parent ↔ teacher conversation. New messages arrive every few seconds while the screen is open (and by push
 * notification when it is not). ✨ Check English fixes grammar before sending; 🌐 translates your message or any received one.
 */
@Component({
  selector: 'app-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LinkTextComponent, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonFooter, IonIcon, IonSpinner],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/m/chat" text="" /></ion-buttons>
        <ion-title><div class="tt">{{ thread()?.title || 'Chat' }}</div><div class="ts">{{ thread() ? 'About ' + thread().studentName + (thread().className ? ' · ' + thread().className : '') : '' }}</div></ion-title>
        <ion-buttons slot="end"><button class="lng" (click)="pickLangs()" aria-label="Translation languages">🌐 {{ shortLang(langs().read) }}</button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content #content class="chatbg">
      <div class="thread">
        @if (loading() && !msgs().length) { <div class="center"><ion-spinner /></div> }
        @if (!loading() && !msgs().length) {
          <div class="hello"><div class="big">👋</div><b>Start the conversation</b><small>Messages are private between you and {{ thread()?.title || 'them' }}. The school office can view them if needed.</small></div>
        }
        @for (m of msgs(); track m._id; let i = $index) {
          @if (i === 0 || day(m.createdAt) !== day(msgs()[i - 1].createdAt)) { <div class="day"><span>{{ day(m.createdAt) }}</span></div> }
          <div class="row" [class.me]="m.mine">
            <div class="bub" [class.mine]="m.mine">
              <app-link-text class="txt" [text]="m.showTr && m.tr ? m.tr : m.text" />
              <div class="meta">
                @if (!m.mine || m.tr) {
                  <button class="trb" (click)="translate(m)" [disabled]="m.trBusy">{{ m.trBusy ? '…' : m.showTr ? 'Show original' : '🌐 ' + langName(langs().read) }}</button>
                }
                <span>{{ time(m.createdAt) }}</span>
                @if (m.mine && m._id === lastMineId()) { <span class="tick" [class.seen]="seen()">{{ seen() ? '✓✓ Seen' : '✓ Sent' }}</span> }
              </div>
            </div>
          </div>
        }
      </div>
    </ion-content>
    @if (!thread()?.readOnly) {
      <ion-footer class="ion-no-border foot">
        @if (fix(); as f) {
          <div class="fix ai-reveal ai-glow">
            <div class="fh">✨ Suggested correction</div>
            <div class="ft">{{ f.corrected }}</div>
            @if (f.changes.length) { <div class="fc">@for (c of f.changes; track $index) { <span><s>{{ c.from }}</s> → <b>{{ c.to }}</b>{{ c.why ? ' · ' + c.why : '' }}</span> }</div> }
            <div class="fb"><button class="ghost" (click)="fix.set(null)">Keep mine</button><button class="use" (click)="useFix()">Use this</button></div>
          </div>
        }
        <div class="tools">
          <button (click)="check()" [disabled]="!draft().trim() || !!busy()">{{ busy() === 'check' ? 'Checking…' : '✨ Check English' }}</button>
          <button (click)="translateDraft()" [disabled]="!draft().trim() || !!busy()">{{ busy() === 'tr' ? 'Translating…' : '🌐 To ' + langName(langs().write) }}</button>
        </div>
        <div class="composer">
          <textarea rows="1" [value]="draft()" (input)="onType($any($event.target))" placeholder="Type a message" maxlength="2000" aria-label="Message"></textarea>
          <button class="send" (click)="send()" [disabled]="!draft().trim() || busy() === 'send'" aria-label="Send"><ion-icon name="send" /></button>
        </div>
      </ion-footer>
    } @else {
      <ion-footer class="ion-no-border ro"><span>👁️ Read-only: only the parent and the teacher can send messages.</span></ion-footer>
    }
  `,
  styles: `
    .tt { font-size: 16px; font-weight: 700; line-height: 1.2; } .ts { font-size: 12px; opacity: .85; font-weight: 500; }
    .lng { border: 1px solid rgba(255,255,255,.35); background: rgba(255,255,255,.15); color: #fff; border-radius: 99px; padding: 6px 10px; font: inherit; font-size: 12.5px; font-weight: 650; margin-right: 8px; }
    .chatbg { --background: #f1f5f9; }
    .thread { padding: 12px 12px 18px; display: grid; gap: 6px; }
    .center { display: grid; place-items: center; padding: 40px; }
    .hello { margin: 40px auto; max-width: 300px; text-align: center; display: grid; gap: 6px; } .hello .big { font-size: 44px; } .hello small { color: var(--tq-muted); line-height: 1.45; }
    .day { text-align: center; margin: 10px 0 4px; } .day span { background: #e2e8f0; color: #475569; font-size: 12px; font-weight: 650; padding: 4px 10px; border-radius: 99px; }
    .row { display: flex; } .row.me { justify-content: flex-end; }
    .bub { max-width: 80%; background: #fff; border-radius: 18px 18px 18px 5px; padding: 9px 12px 6px; box-shadow: 0 1px 2px rgba(15,23,42,.06); }
    .bub.mine { background: #dcf3ff; border-radius: 18px 18px 5px 18px; }
    .txt { font-size: 15.5px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; color: #0f172a; }
    .meta { display: flex; gap: 8px; justify-content: flex-end; align-items: center; margin-top: 3px; font-size: 11.5px; color: #64748b; }
    .trb { border: 0; background: none; padding: 0; color: var(--tq-blue); font: inherit; font-weight: 650; margin-right: auto; }
    .tick { color: #94a3b8; } .tick.seen { color: #0284c7; font-weight: 650; }
    .foot { background: #fff; border-top: 1px solid var(--tq-border); padding: 6px 10px calc(8px + env(safe-area-inset-bottom)); }
    .tools { display: flex; gap: 6px; margin-bottom: 6px; }
    .tools button { border: 1px solid #e0e7ff; background: #f5f7ff; color: #3730a3; border-radius: 99px; padding: 6px 12px; font: inherit; font-size: 12.5px; font-weight: 650; }
    .tools button:disabled { opacity: .45; }
    .composer { display: flex; gap: 8px; align-items: flex-end; }
    textarea { flex: 1; resize: none; border: 1px solid var(--tq-border); border-radius: 20px; padding: 10px 14px; font: inherit; font-size: 15.5px; max-height: 120px; outline: 0; background: #f8fafc; }
    .send { width: 46px; height: 46px; flex: none; border: 0; border-radius: 50%; background: var(--tq-blue, #1447e6); color: #fff; font-size: 19px; display: grid; place-items: center; }
    .send:disabled { opacity: .4; }
    .fix { border: 1px solid #c7d2fe; background: #f5f7ff; border-radius: 16px; padding: 10px 12px; margin-bottom: 8px; display: grid; gap: 6px; }
    .fh { font-size: 12.5px; font-weight: 750; color: #4338ca; } .ft { font-size: 15px; line-height: 1.45; }
    .fc { display: flex; flex-wrap: wrap; gap: 6px; font-size: 12px; color: #475569; } .fc span { background: #fff; border-radius: 8px; padding: 3px 7px; } .fc s { color: #dc2626; } .fc b { color: #15803d; }
    .fb { display: flex; gap: 8px; justify-content: flex-end; } .fb button { border: 0; border-radius: 10px; padding: 8px 14px; font: inherit; font-weight: 700; font-size: 13.5px; }
    .ghost { background: #e2e8f0; color: #334155; } .use { background: #4f46e5; color: #fff; }
    .ro { background: #fff; border-top: 1px solid var(--tq-border); padding: 12px 14px calc(12px + env(safe-area-inset-bottom)); font-size: 13px; color: var(--tq-muted); text-align: center; }
  `,
})
export class ChatPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  private content = viewChild<ElementRef>('content');
  protected thread = signal<any>(null);
  protected msgs = signal<Msg[]>([]);
  protected loading = signal(true);
  protected draft = signal('');
  protected busy = signal<'' | 'send' | 'check' | 'tr'>('');
  protected fix = signal<{ corrected: string; changes: any[] } | null>(null);
  protected otherUnread = signal(0);
  protected langs = signal(chatLangs());
  protected langName = langName;
  protected day = dayLabel;
  protected time = (d: any) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  protected shortLang = (k: string) => ({ en: 'EN', ta: 'தமிழ்', hi: 'हिं', te: 'తె', ml: 'മ', kn: 'ಕ' } as Record<string, string>)[k] || k;
  protected lastMineId = computed(() => [...this.msgs()].reverse().find((m) => m.mine)?._id);
  /** My last message is "seen" once the other side has no unread messages left. */
  protected seen = computed(() => this.otherUnread() === 0);
  private timer: any;

  async ionViewWillEnter() {
    await this.load();
    this.timer = setInterval(() => this.poll(), 5000);
  }
  ionViewWillLeave() { clearInterval(this.timer); }

  private scroll(ms = 200) { setTimeout(() => (this.content()?.nativeElement as any)?.scrollToBottom?.(ms), 60); }

  async load() {
    try {
      const d = (await this.api.get(`/school/chat/threads/${this.id}/messages`, { limit: 100 })).data;
      this.thread.set(d.thread); this.msgs.set(d.items); this.otherUnread.set(d.otherUnread || 0);
      this.scroll(0);
    } catch (e) { this.ui.error(e); } finally { this.loading.set(false); }
  }
  private async poll() {
    const last = this.msgs().at(-1)?.createdAt;
    try {
      const d = (await this.api.get(`/school/chat/threads/${this.id}/messages`, last ? { after: last } : { limit: 100 })).data;
      this.otherUnread.set(d.otherUnread || 0);
      const known = new Set(this.msgs().map((m) => m._id));
      const fresh = (d.items as Msg[]).filter((m) => !known.has(m._id));
      if (fresh.length) { this.msgs.update((l) => [...l, ...fresh]); this.scroll(); }
    } catch { /* offline: try again next tick */ }
  }

  onType(el: HTMLTextAreaElement) {
    this.draft.set(el.value); this.fix.set(null);
    el.style.height = 'auto'; el.style.height = Math.min(120, el.scrollHeight) + 'px';
  }
  async send() {
    const text = this.draft().trim();
    if (!text || this.busy() === 'send') return;
    this.busy.set('send');
    try {
      const d = (await this.api.post(`/school/chat/threads/${this.id}/messages`, { text })).data;
      this.msgs.update((l) => [...l, d.message]); this.otherUnread.update((n) => n + 1);
      this.draft.set(''); this.fix.set(null);
      const ta = document.querySelector('app-chat textarea') as HTMLTextAreaElement | null; if (ta) { ta.value = ''; ta.style.height = 'auto'; }
      this.scroll();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async check() {
    this.busy.set('check');
    try {
      const d = (await this.api.post('/school/chat/assist', { action: 'grammar', text: this.draft() })).data;
      if (!d.isEnglish) this.ui.toast('Grammar check works for English messages. Use 🌐 to translate.');
      else if (!d.hasMistakes) this.ui.toast('Looks good – no mistakes found 👍', 'success');
      else this.fix.set({ corrected: d.corrected, changes: d.changes || [] });
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  useFix() { const f = this.fix(); if (f) { this.draft.set(f.corrected); this.setBox(f.corrected); this.fix.set(null); } }
  private setBox(v: string) { const ta = document.querySelector('app-chat textarea') as HTMLTextAreaElement | null; if (ta) ta.value = v; }
  async translateDraft() {
    this.busy.set('tr');
    try {
      const d = (await this.api.post('/school/chat/assist', { action: 'translate', text: this.draft(), target: this.langs().write })).data;
      this.draft.set(d.translation); this.setBox(d.translation); this.fix.set(null);
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async translate(m: Msg) {
    const target = this.langs().read;
    if (m.tr && m.trLang === target) { this.patch(m._id, { showTr: !m.showTr }); return; }
    this.patch(m._id, { trBusy: true });
    try {
      const d = (await this.api.post('/school/chat/assist', { action: 'translate', text: m.text, target })).data;
      this.patch(m._id, { tr: d.translation, trLang: target, showTr: true, trBusy: false });
    } catch (e) { this.patch(m._id, { trBusy: false }); this.ui.error(e); }
  }
  private patch(id: string, p: Partial<Msg>) { this.msgs.update((l) => l.map((m) => (m._id === id ? { ...m, ...p } : m))); }

  async pickLangs() {
    const read = await this.ui.choose('Translate messages I receive into', CHAT_LANGS.map(([value, text]) => ({ text, value })));
    if (!read) return;
    const write = await this.ui.choose('Translate my messages into (before sending)', CHAT_LANGS.map(([value, text]) => ({ text, value })));
    const v = { read, write: write || this.langs().write };
    this.langs.set(v); saveChatLangs(v);
    this.msgs.update((l) => l.map((m) => ({ ...m, showTr: false })));
  }
}
