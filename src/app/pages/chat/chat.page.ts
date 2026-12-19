import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { LinkTextComponent, copyText } from '../shared/link-text.component';
import { FilesService } from '../../core/files.service';
import { ChatBadgeService } from '../../core/chat-badge.service';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { CHAT_LANGS, chatLangs, dayLabel, langName, saveChatLangs } from './chat-shared';

interface Attach { fileId: string; name: string; mimeType: string; size: number; thumb?: string }
interface Msg {
  _id: string; text: string; mine: boolean; createdAt: string; tr?: string; trLang?: string; showTr?: boolean; trBusy?: boolean;
  replyTo?: { postId: string; text: string; mine: boolean; hasAttachment?: boolean } | null;
  reactions?: { emoji: string; count: number; mine: boolean }[];
  attachment?: Attach | null;
}
const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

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
          <div class="row" [class.me]="m.mine" [class.picked]="picked()?._id === m._id" [attr.id]="'m-' + m._id"
            (pointerdown)="pressStart(m, $event)" (pointerup)="pressEnd()" (pointerleave)="pressEnd()" (pointercancel)="pressEnd()" (contextmenu)="$event.preventDefault(); pick(m)">
            <div class="bub" [class.mine]="m.mine" [class.flash]="flash() === m._id">
              @if (m.replyTo; as q) {
                <button class="quote" type="button" (click)="jumpTo(q.postId)"><b>{{ q.mine ? 'You' : (thread()?.title || 'Them') }}</b><span>{{ q.hasAttachment && !q.text ? '📎 Attachment' : q.text }}</span></button>
              }
              @if (m.attachment; as a) {
                @if (isPhoto(a)) {
                  <button class="photo" type="button" (click)="openFile(m)" aria-label="Open photo">
                    @if (a.thumb) { <img [src]="a.thumb" alt="Photo" /> } @else { <span class="ph">📷 Photo</span> }
                  </button>
                } @else {
                  <button class="file" type="button" (click)="openFile(m)"><span class="fi">PDF</span><span class="fn"><b>{{ a.name }}</b><small>{{ size(a.size) }} · tap to open</small></span></button>
                }
              }
              @if (m.text) { <app-link-text class="txt" [text]="m.showTr && m.tr ? m.tr : m.text" /> }
              <div class="meta">
                @if (m.text && (!m.mine || m.tr)) {
                  <button class="trb" (click)="translate(m)" [disabled]="m.trBusy">{{ m.trBusy ? '…' : m.showTr ? 'Show original' : '🌐 ' + langName(langs().read) }}</button>
                }
                <span>{{ time(m.createdAt) }}</span>
                @if (m.mine && m._id === lastMineId()) { <span class="tick" [class.seen]="seen()">{{ seen() ? '✓✓ Seen' : '✓ Sent' }}</span> }
              </div>
              @if (m.reactions?.length) {
                <div class="reacts">@for (r of m.reactions; track r.emoji) { <button type="button" [class.mine]="r.mine" (click)="react(m, r.emoji)" [disabled]="thread()?.readOnly">{{ r.emoji }}@if (r.count > 1) { <small>{{ r.count }}</small> }</button> }</div>
              }
            </div>
          </div>
        }
      </div>
    </ion-content>
    @if (picked(); as pm) {
      <div class="scrim" (click)="picked.set(null)"></div>
      <div class="actions" role="dialog" aria-label="Message actions">
        @if (!thread()?.readOnly) {
          <div class="emojis">@for (e of reactions; track e) { <button type="button" [class.on]="myReaction(pm) === e" (click)="react(pm, e)" [attr.aria-label]="'React ' + e">{{ e }}</button> }</div>
        }
        <div class="acts">
          @if (!thread()?.readOnly) { <button type="button" (click)="reply(pm)"><ion-icon name="arrow-undo-outline" /> Reply</button> }
          @if (pm.text) { <button type="button" (click)="copy(pm)"><ion-icon name="copy-outline" /> Copy</button> }
          @if (pm.attachment) { <button type="button" (click)="openFile(pm); picked.set(null)"><ion-icon name="open-outline" /> Open</button> }
        </div>
      </div>
    }
    @if (viewer(); as v) {
      <div class="viewer" (click)="closeViewer()"><img [src]="v" alt="Photo" /><button type="button" class="vx" aria-label="Close">✕</button></div>
    }
    @if (!thread()?.readOnly) {
      <ion-footer class="ion-no-border foot">
        @if (replyingTo(); as r) {
          <div class="pre rp"><span class="bar"></span><span class="pt"><b>Replying to {{ r.mine ? 'yourself' : (thread()?.title || 'them') }}</b><small>{{ r.text || (r.attachment ? '📎 ' + r.attachment.name : '') }}</small></span><button type="button" (click)="replyingTo.set(null)" aria-label="Cancel reply">✕</button></div>
        }
        @if (attach(); as a) {
          <div class="pre at">
            @if (a.thumb) { <img [src]="a.thumb" alt="" /> } @else { <span class="fi">PDF</span> }
            <span class="pt"><b>{{ a.name }}</b><small>{{ size(a.size) }} · add a message (optional)</small></span><button type="button" (click)="attach.set(null)" aria-label="Remove attachment">✕</button>
          </div>
        }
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
          <label class="clip" aria-label="Attach a photo or PDF"><input type="file" hidden accept="image/jpeg,image/png,application/pdf" (change)="pickFile($event)" /><ion-icon name="attach-outline" /></label>
          <textarea rows="1" [value]="draft()" (input)="onType($any($event.target))" placeholder="Type a message" maxlength="2000" aria-label="Message"></textarea>
          <button class="send" (click)="send()" [disabled]="(!draft().trim() && !attach()) || busy() === 'send'" aria-label="Send"><ion-icon name="send" /></button>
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
    .row { touch-action: pan-y; -webkit-touch-callout: none; transition: transform .2s; }
    .row.picked .bub { transform: scale(1.03); box-shadow: 0 10px 30px rgba(15,23,42,.18); position: relative; z-index: 31; }
    .bub { transition: transform .2s cubic-bezier(.34,1.56,.64,1), box-shadow .2s; animation: bubIn .35s cubic-bezier(.2,.8,.2,1) both; }
    @keyframes bubIn { from { opacity: 0; transform: translateY(8px) scale(.97); } }
    .bub.flash { animation: flash 1.2s ease; } @keyframes flash { 0%, 100% { box-shadow: 0 1px 2px rgba(15,23,42,.06); } 30% { box-shadow: 0 0 0 4px rgba(var(--ion-color-primary-rgb), .35); } }
    .quote { display: grid; text-align: left; width: 100%; border: 0; border-left: 3px solid var(--tq-blue); background: rgba(15,23,42,.05); border-radius: 8px; padding: 5px 8px; margin-bottom: 5px; font: inherit; }
    .quote b { font-size: 12px; color: var(--tq-blue); } .quote span { font-size: 13px; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .photo { border: 0; padding: 0; background: none; display: block; margin-bottom: 4px; } .photo img { display: block; max-width: 220px; max-height: 260px; border-radius: 12px; object-fit: cover; }
    .ph { display: inline-block; padding: 30px 40px; background: #e2e8f0; border-radius: 12px; }
    .file { display: flex; align-items: center; gap: 10px; border: 0; background: rgba(15,23,42,.05); border-radius: 12px; padding: 8px 10px; font: inherit; text-align: left; margin-bottom: 4px; max-width: 240px; }
    .fi { flex: none; width: 38px; height: 44px; border-radius: 8px; background: #ef4444; color: #fff; font-size: 11px; font-weight: 800; display: grid; place-items: center; }
    .fn { display: grid; min-width: 0; } .fn b { font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .fn small { font-size: 11.5px; color: #64748b; }
    .reacts { display: flex; gap: 4px; margin: 4px 0 -14px; justify-content: flex-end; }
    .reacts button { border: 1px solid #e2e8f0; background: #fff; border-radius: 99px; padding: 1px 7px; font-size: 14px; box-shadow: 0 1px 3px rgba(15,23,42,.1); animation: pop .3s cubic-bezier(.34,1.56,.64,1); }
    .reacts button.mine { border-color: var(--tq-blue); background: #eef3ff; } .reacts small { font-size: 11px; margin-left: 2px; color: #475569; }
    .row:has(.reacts) { margin-bottom: 14px; }
    @keyframes pop { from { transform: scale(0); } }
    .scrim { position: fixed; inset: 0; background: rgba(15,23,42,.35); backdrop-filter: blur(2px); z-index: 30; animation: fade .2s ease; }
    @keyframes fade { from { opacity: 0; } }
    .actions { position: fixed; left: 12px; right: 12px; bottom: calc(20px + env(safe-area-inset-bottom)); z-index: 32; background: #fff; border-radius: 22px; padding: 12px; box-shadow: 0 20px 50px rgba(15,23,42,.3); animation: up .28s cubic-bezier(.2,.8,.2,1); }
    @keyframes up { from { transform: translateY(30px); opacity: 0; } }
    .emojis { display: flex; justify-content: space-between; padding: 4px 4px 10px; border-bottom: 1px solid #f1f5f9; }
    .emojis button { border: 0; background: #f8fafc; width: 46px; height: 46px; border-radius: 50%; font-size: 24px; transition: transform .15s; animation: pop .3s cubic-bezier(.34,1.56,.64,1) both; }
    .emojis button:nth-child(2) { animation-delay: .03s; } .emojis button:nth-child(3) { animation-delay: .06s; } .emojis button:nth-child(4) { animation-delay: .09s; } .emojis button:nth-child(5) { animation-delay: .12s; } .emojis button:nth-child(6) { animation-delay: .15s; }
    .emojis button:active { transform: scale(1.3); } .emojis button.on { background: #e0e7ff; box-shadow: 0 0 0 2px var(--tq-blue); }
    .acts { display: flex; gap: 8px; padding-top: 10px; } .acts button { flex: 1; height: 46px; border: 0; border-radius: 14px; background: #f1f5f9; font: inherit; font-weight: 700; font-size: 14.5px; color: #0f172a; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
    .viewer { position: fixed; inset: 0; z-index: 40; background: rgba(0,0,0,.92); display: grid; place-items: center; animation: fade .2s ease; } .viewer img { max-width: 100%; max-height: 100%; }
    .vx { position: absolute; top: calc(14px + env(safe-area-inset-top)); right: 14px; width: 40px; height: 40px; border-radius: 50%; border: 0; background: rgba(255,255,255,.18); color: #fff; font-size: 18px; }
    .pre { display: flex; align-items: center; gap: 10px; background: #f8fafc; border-radius: 14px; padding: 8px 10px; margin-bottom: 6px; animation: up .22s ease; }
    .pre .bar { width: 3px; align-self: stretch; border-radius: 3px; background: var(--tq-blue); } .pre img { width: 44px; height: 44px; border-radius: 8px; object-fit: cover; }
    .pt { flex: 1; min-width: 0; display: grid; } .pt b { font-size: 12.5px; color: var(--tq-blue); } .pt small { font-size: 13px; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pre button { border: 0; background: #e2e8f0; width: 28px; height: 28px; border-radius: 50%; font-size: 13px; color: #334155; }
    .clip { width: 42px; height: 46px; flex: none; display: grid; place-items: center; font-size: 24px; color: #64748b; cursor: pointer; }
    .ro { background: #fff; border-top: 1px solid var(--tq-border); padding: 12px 14px calc(12px + env(safe-area-inset-bottom)); font-size: 13px; color: var(--tq-muted); text-align: center; }
  `,
})
export class ChatPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private files = inject(FilesService);
  private badge = inject(ChatBadgeService);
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
  ionViewWillLeave() { clearInterval(this.timer); this.badge.refresh(); }

  private scroll(ms = 200) { setTimeout(() => (this.content()?.nativeElement as any)?.scrollToBottom?.(ms), 60); }

  async load() {
    try {
      const d = (await this.api.get(`/school/chat/threads/${this.id}/messages`, { limit: 100 })).data;
      this.thread.set(d.thread); this.msgs.set(d.items); this.otherUnread.set(d.otherUnread || 0);
      if (d.now) this.since = new Date(d.now).toISOString();
      this.scroll(0);
    } catch (e) { this.ui.error(e); } finally { this.loading.set(false); }
  }
  private since = '';
  /** New messages and changed ones (reactions) since the last check; servers without "since" fall back to "after". */
  private async poll() {
    const last = this.msgs().at(-1)?.createdAt;
    try {
      const q = this.since ? { since: this.since } : last ? { after: last } : { limit: 100 };
      const d = (await this.api.request<any>(`/school/chat/threads/${this.id}/messages`, { query: q })).data;
      this.otherUnread.set(d.otherUnread || 0);
      if (d.now) this.since = new Date(d.now).toISOString();
      const items = d.items as Msg[];
      if (!items.length) return;
      const byId = new Map(items.map((m) => [m._id, m]));
      const known = new Set(this.msgs().map((m) => m._id));
      const fresh = items.filter((m) => !known.has(m._id));
      this.msgs.update((l) => [...l.map((m) => (byId.has(m._id) ? { ...m, ...byId.get(m._id)!, tr: m.tr, trLang: m.trLang, showTr: m.showTr } : m)), ...fresh]);
      if (fresh.length) this.scroll();
    } catch { /* offline: try again next tick */ }
  }

  onType(el: HTMLTextAreaElement) {
    this.draft.set(el.value); this.fix.set(null);
    el.style.height = 'auto'; el.style.height = Math.min(120, el.scrollHeight) + 'px';
  }
  async send() {
    const text = this.draft().trim();
    const a = this.attach();
    if ((!text && !a) || this.busy() === 'send') return;
    this.busy.set('send');
    try {
      const body: any = { text };
      if (this.replyingTo()) body.replyToId = this.replyingTo()!._id;
      if (a) body.attachment = { name: a.name, mimeType: a.mimeType, data: a.data, thumb: a.thumb };
      const d = (await this.api.post(`/school/chat/threads/${this.id}/messages`, body)).data;
      this.msgs.update((l) => [...l, d.message]); this.otherUnread.update((n) => n + 1);
      this.draft.set(''); this.fix.set(null); this.replyingTo.set(null); this.attach.set(null);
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

  // ---- long-press a message: react, reply, copy
  protected reactions = REACTIONS;
  protected picked = signal<Msg | null>(null);
  protected replyingTo = signal<Msg | null>(null);
  protected flash = signal('');
  private pressTimer: any = null;
  pressStart(m: Msg, ev: PointerEvent) {
    if ((ev.target as HTMLElement).closest('a, button')) return;
    clearTimeout(this.pressTimer);
    this.pressTimer = setTimeout(() => this.pick(m), 450);
  }
  pressEnd() { clearTimeout(this.pressTimer); }
  pick(m: Msg) { this.picked.set(m); try { (navigator as any).vibrate?.(12); } catch { /* */ } }
  myReaction(m: Msg) { return m.reactions?.find((r) => r.mine)?.emoji || ''; }
  async react(m: Msg, emoji: string) {
    this.picked.set(null);
    if (this.thread()?.readOnly) return;
    // show it at once, then save
    const before = m.reactions || [];
    const mine = before.find((r) => r.mine);
    let next = before.map((r) => (r.mine ? { ...r, count: r.count - 1, mine: false } : r)).filter((r) => r.count > 0);
    if (mine?.emoji !== emoji) {
      const ex = next.find((r) => r.emoji === emoji);
      next = ex ? next.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r)) : [...next, { emoji, count: 1, mine: true }];
    }
    this.patch(m._id, { reactions: next });
    try {
      const d = (await this.api.put(`/school/chat/threads/${this.id}/messages/${m._id}/reaction`, { emoji })).data;
      this.patch(m._id, { reactions: d.message.reactions });
    } catch (e) { this.patch(m._id, { reactions: before }); this.ui.error(e); }
  }
  reply(m: Msg) {
    this.picked.set(null); this.replyingTo.set(m);
    setTimeout(() => (document.querySelector('app-chat textarea') as HTMLTextAreaElement | null)?.focus(), 50);
  }
  async copy(m: Msg) { this.picked.set(null); (await copyText(m.text)) ? this.ui.toast('Message copied', 'success') : this.ui.toast('Could not copy.', 'danger'); }
  jumpTo(id: string) {
    const el = document.getElementById('m-' + id);
    if (!el) { this.ui.toast('That message is further up.'); return; }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    this.flash.set(id); setTimeout(() => this.flash.set(''), 1300);
  }

  // ---- photos & PDFs
  protected attach = signal<{ name: string; mimeType: string; size: number; data: string; thumb?: string } | null>(null);
  protected viewer = signal('');
  protected isPhoto = (a: Attach) => a.mimeType.startsWith('image/');
  protected size = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  async pickFile(ev: Event) {
    const inp = ev.target as HTMLInputElement, f = inp.files?.[0]; inp.value = '';
    if (!f) return;
    try {
      if (f.type === 'application/pdf') {
        if (f.size > 3 * 1048576) { this.ui.toast('PDF is too large (max 3 MB).', 'danger'); return; }
        const data = await readAsDataUrl(f);
        this.attach.set({ name: f.name, mimeType: f.type, size: f.size, data });
      } else if (/^image\/(jpeg|png)$/.test(f.type)) {
        const { full, thumb, size } = await shrinkPhoto(f);
        this.attach.set({ name: f.name.replace(/\.\w+$/, '') + '.jpg', mimeType: 'image/jpeg', size, data: full, thumb });
      } else this.ui.toast('You can send photos (JPG, PNG) and PDF files.', 'danger');
    } catch { this.ui.toast('Could not read that file.', 'danger'); }
  }
  async openFile(m: Msg) {
    const a = m.attachment; if (!a) return;
    try {
      const { blob, name } = await this.api.download(`/school/chat/threads/${this.id}/files/${a.fileId}`, a.name);
      if (this.isPhoto(a)) this.viewer.set(URL.createObjectURL(blob));
      else await this.files.saveBlob(blob, name || a.name, a.name);
    } catch (e) { this.ui.error(e); }
  }
  closeViewer() { const v = this.viewer(); if (v) URL.revokeObjectURL(v); this.viewer.set(''); }

  async pickLangs() {
    const read = await this.ui.choose('Translate messages I receive into', CHAT_LANGS.map(([value, text]) => ({ text, value })));
    if (!read) return;
    const write = await this.ui.choose('Translate my messages into (before sending)', CHAT_LANGS.map(([value, text]) => ({ text, value })));
    const v = { read, write: write || this.langs().write };
    this.langs.set(v); saveChatLangs(v);
    this.msgs.update((l) => l.map((m) => ({ ...m, showTr: false })));
  }
}

function readAsDataUrl(f: Blob): Promise<string> {
  return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(f); });
}
/** Photo → JPEG up to 1600 px (under ~1 MB) + a 320 px preview for the chat bubble. */
async function shrinkPhoto(f: File): Promise<{ full: string; thumb: string; size: number }> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const draw = (max: number, q: number) => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', q);
    };
    let q = 0.82, full = draw(1600, q);
    while (full.length * 0.75 > 1.2 * 1048576 && q > 0.45) { q -= 0.12; full = draw(1600, q); }
    let tq = 0.6, thumb = draw(320, tq);
    while (thumb.length > 38000 && tq > 0.3) { tq -= 0.1; thumb = draw(260, tq); }
    return { full, thumb, size: Math.round(full.length * 0.75) };
  } finally { URL.revokeObjectURL(url); }
}
