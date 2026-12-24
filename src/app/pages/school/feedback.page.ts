import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { capWords } from '../../core/modules';
import { examStyles } from '../exams/exam-common';

const CATEGORIES: [string, string][] = [['ACADEMIC', 'Academic'], ['TEACHING', 'Teaching'], ['FACILITIES', 'Facilities'], ['TRANSPORT', 'Transport'], ['OTHER', 'Other']];
const STATUS: Record<string, string> = { OPEN: 'Open', REVIEWED: 'Reviewed', RESOLVED: 'Resolved' };

/**
 * Feedback (same as the website): parents, students and teachers send feedback with a 1–5 rating;
 * the School Admin reads it, replies and marks it Reviewed / Resolved (the sender gets a notification).
 */
@Component({
  selector: 'app-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonSpinner, IonIcon, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Feedback</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (err()) { <div class="err">{{ err() }}</div> }
        @if (!isAdmin) {
          <section class="tq-card tq-pad form">
            <h3>Send feedback</h3>
            <p class="muted">Only you and the School Admin can see it.</p>
            @if (needsStudent && children().length > 1) {
              <label class="lbl">For student
                <select class="sel" (change)="f.studentId = $any($event.target).value">
                  @for (c of children(); track c._id) { <option [value]="c._id" [selected]="c._id === f.studentId">{{ name(c.name) }}{{ c.className ? ' · ' + c.className : '' }}</option> }
                </select>
              </label>
            }
            <div class="lbl">Rate each area <small class="muted">Tap a tab, give stars and a remark. Rate as many as you like.</small>
              <div class="pick">@for (c of cats; track c[0]) { <button class="chip" [class.on]="cat() === c[0]" (click)="cat.set(c[0])">{{ c[1] }}@if (rates()[c[0]].rating) { · {{ rates()[c[0]].rating }}★ }</button> }</div>
            </div>
            <div class="ratebox">
              <div class="stars" role="radiogroup" [attr.aria-label]="catText(cat()) + ' rating'">
                <b>{{ catText(cat()) }}</b>
                @for (n of [1, 2, 3, 4, 5]; track n) { <button [class.on]="n <= rates()[cat()].rating" (click)="setRate(cat(), n)" [attr.aria-label]="n + ' of 5'">★</button> }
                <span>{{ rates()[cat()].rating ? words[rates()[cat()].rating] : 'Not rated' }}</span>
              </div>
              <textarea class="sel ta sm" maxlength="500" rows="2" [placeholder]="'Remarks about ' + catText(cat()).toLowerCase() + ' (optional)'" [value]="rates()[cat()].remark" (input)="setRemark(cat(), $any($event.target).value)"></textarea>
            </div>
            <small class="muted">{{ ratedText() || 'No area rated yet.' }}</small>
            <label class="lbl">Subject (optional) <input class="sel" maxlength="120" placeholder="Briefly describe your feedback" [value]="subject()" (input)="subject.set($any($event.target).value)" /></label>
            <label class="lbl">Overall comments (optional) <textarea class="sel ta" maxlength="2000" rows="3" placeholder="Anything else the school should know" [value]="message()" (input)="message.set($any($event.target).value)"></textarea></label>
            <button class="btn" [disabled]="busy() || !valid()" (click)="send()">{{ busy() ? 'Sending…' : 'Send feedback' }}</button>

          </section>
        }

        <div class="bar">
          <b>{{ isAdmin ? 'Feedback inbox' : 'Your feedback' }}</b>
          @if (isAdmin) {
            <span class="pick">@for (s of ['', 'OPEN', 'REVIEWED', 'RESOLVED']; track s) { <button class="chip" [class.on]="status() === s" (click)="setStatus(s)">{{ s ? st(s) : 'All' }}</button> }</span>
          }
        </div>
        @if (items() === null) { <div class="tq-empty"><ion-spinner /></div> }
        @for (it of items(); track it._id) {
          <div class="tq-card item">
            <div class="top">
              <span class="tq-chip" [class]="'tq-chip ' + (it.status === 'RESOLVED' ? 'green' : it.status === 'OPEN' ? 'amber' : 'blue')">{{ st(it.status) }}</span>
              <span class="rate">{{ '★'.repeat(it.rating) }}<i>{{ '★'.repeat(5 - it.rating) }}</i>@if (it.ratings?.length > 1) { <small>avg</small> }</span>
            </div>
            <div class="subj">{{ it.subject }}</div>
            @if (it.ratings?.length) {
              <div class="parts">@for (r of it.ratings; track r.category) {
                <div class="part"><b>{{ catText(r.category) }}</b><span class="rate">{{ '★'.repeat(r.rating) }}<i>{{ '★'.repeat(5 - r.rating) }}</i></span>@if (r.remark) { <small>{{ r.remark }}</small> }</div>
              }</div>
            }
            @if (it.message) { <p class="msg">{{ it.message }}</p> }
            <div class="meta">@if (!it.ratings?.length) { {{ catText(it.category) }} · }@if (isAdmin) { {{ it.reporterUserId?.name || 'Unknown' }} ({{ roleText(it.reporterRole) }}) }@if (it.studentId?.name) { · {{ name(it.studentId.name) }} } · {{ date(it.createdAt) }}</div>
            @if (it.adminReply) { <div class="reply"><b>School reply</b>{{ it.adminReply }}</div> }
            @if (isAdmin && it.status !== 'RESOLVED') { <button class="btn alt sm" (click)="review(it)">{{ it.status === 'OPEN' ? 'Reply' : 'Update reply' }}</button> }
            @if (isAdmin && it.status === 'RESOLVED') { <small class="muted">Resolved – view only.</small> }
          </div>
        } @empty {
          @if (items() !== null) { <div class="tq-card tq-empty"><div class="ico"><ion-icon name="chatbubbles-outline" /></div><h3>No feedback yet</h3><p>{{ isAdmin ? 'Feedback from families and teachers appears here.' : 'Your feedback and the school’s replies appear here.' }}</p></div> }
        }
      </div>
    </ion-content>
  `,
  styles: examStyles + `
    .form { display: grid; gap: 12px; margin-bottom: 14px; } .form h3 { margin: 0; } .muted { color: var(--tq-muted); font-size: 12.5px; margin: 0; }
    .lbl { display: grid; gap: 6px; font-size: 13px; font-weight: 650; color: #334155; }
    .ta { min-height: 96px; padding-top: 10px; resize: vertical; }
    .stars { display: flex; align-items: center; gap: 2px; } .stars button { background: none; border: 0; font-size: 30px; color: #cbd5e1; padding: 0 2px; line-height: 1; }
    .stars button.on { color: #f59e0b; } .stars span { margin-left: 8px; font-size: 13px; color: var(--tq-muted); font-weight: 500; }
    .bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 6px 0 10px; } .bar .pick { padding: 0; }
    .item { padding: 14px; margin-bottom: 10px; display: grid; gap: 6px; }
    .top { display: flex; justify-content: space-between; align-items: center; }
    .rate { color: #f59e0b; letter-spacing: 1px; } .rate i { color: #e2e8f0; font-style: normal; }
    .subj { font-weight: 700; font-size: 15.5px; } .msg { margin: 0; font-size: 14px; color: #334155; white-space: pre-wrap; }
    .meta { font-size: 12px; color: var(--tq-muted); }
    .reply { background: #f0f7ff; border-radius: 12px; padding: 10px; font-size: 13.5px; display: grid; gap: 2px; } .reply b { font-size: 12px; color: var(--tq-primary, #1447e6); }
    .btn.sm { height: 38px; font-size: 14px; }
    .ratebox { display: grid; gap: 8px; border: 1px solid var(--tq-border, #e3e9f3); border-radius: 14px; padding: 10px 12px; background: #fbfcfe; }
    .ratebox .stars b { font-size: 14px; margin-right: 6px; } .ta.sm { min-height: 64px; }
    .parts { display: grid; gap: 4px; background: #f8fafd; border-radius: 12px; padding: 8px 10px; }
    .part { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; font-size: 13px; } .part b { min-width: 74px; } .part small { width: 100%; color: #475569; }
    .rate small { color: var(--tq-muted); font-size: 11px; margin-left: 4px; }
  `,
})
export class FeedbackPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  protected cats = CATEGORIES;
  protected name = capWords;
  protected isAdmin = this.auth.user()?.role === 'SCHOOL_ADMIN';
  protected needsStudent = ['PARENT', 'STUDENT'].includes(this.auth.user()?.role || '');
  protected items = signal<any[] | null>(null);
  protected children = signal<any[]>([]);
  protected status = signal('');
  protected err = signal('');
  protected busy = signal(false);
  protected cat = signal('ACADEMIC');
  /** Each category (tab) has its own stars + remark; only the rated ones are sent (sheet 24 Dec, mobile #8). */
  private blank = () => Object.fromEntries(CATEGORIES.map(([k]) => [k, { rating: 0, remark: '' }])) as Record<string, { rating: number; remark: string }>;
  protected rates = signal(this.blank());
  protected words = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  protected subject = signal('');
  protected message = signal('');
  protected f = { studentId: '' };
  protected rated = computed(() => CATEGORIES.filter(([k]) => this.rates()[k].rating > 0));
  protected ratedText = computed(() => this.rated().map(([k, l]) => `${l} ${this.rates()[k].rating}★`).join(' · '));
  protected valid = computed(() => this.rated().length > 0 && (!this.needsStudent || !!this.f.studentId || this.children().length === 1));
  setRate(k: string, n: number) { this.rates.update((r) => ({ ...r, [k]: { ...r[k], rating: r[k].rating === n ? 0 : n } })); }
  setRemark(k: string, v: string) { this.rates.update((r) => ({ ...r, [k]: { ...r[k], remark: v } })); }
  protected st = (s: string) => STATUS[s] || s;
  protected catText = (c: string) => CATEGORIES.find(([k]) => k === c)?.[1] || (c === 'GENERAL' ? 'Several areas' : c);
  protected roleText = (r: string) => ({ PARENT: 'Parent', STUDENT: 'Student', TEACHER: 'Teacher' } as Record<string, string>)[r] || r;
  protected date = (d: any) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  ionViewWillEnter() {
    this.load();
    if (this.needsStudent) this.api.get('/school/my-children').then((r) => { this.children.set(r.data.items || []); this.f.studentId ||= r.data.items?.[0]?._id || ''; }).catch(() => {});
  }
  async load(ev?: any) {
    try {
      this.items.set((await this.api.get('/school/feedback', { limit: 100, ...(this.status() ? { status: this.status() } : {}) })).data.items || []);
      this.err.set('');
    } catch (e: any) { this.items.set([]); this.err.set(e.message); } finally { ev?.target?.complete?.(); }
  }
  setStatus(s: string) { this.status.set(s); this.items.set(null); this.load(); }
  async send() {
    if (!this.valid()) return;
    this.busy.set(true);
    try {
      const r = await this.api.post('/school/feedback', { subject: this.subject().trim(), message: this.message().trim(), studentId: this.f.studentId || undefined,
        ratings: this.rated().map(([k]) => ({ category: k, rating: this.rates()[k].rating, remark: this.rates()[k].remark.trim() })) });
      this.subject.set(''); this.message.set(''); this.rates.set(this.blank()); this.cat.set('ACADEMIC');
      this.ui.toast(r.message || 'Feedback sent', 'success');
      await this.load();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async review(it: any) {
    const status = await this.ui.choose('Mark this feedback as', [{ text: 'Reviewed', value: 'REVIEWED' }, { text: 'Resolved', value: 'RESOLVED' }]);
    if (!status) return;
    const parts = (it.ratings || []).map((r: any) => `${this.catText(r.category)} ${r.rating}★${r.remark ? ' – ' + r.remark : ''}`).join('\n');
    const v = await this.ui.form('Reply to the sender', [{ name: 'adminReply', label: 'Your reply *', value: it.adminReply || '' }], 'Send reply', `${it.subject} · ${it.rating}/5${parts ? '\n' + parts : ''}`);
    if (!v) return;
    if (!String(v['adminReply'] || '').trim()) return this.ui.toast('Add a reply before saving.', 'danger');
    try {
      const r = await this.api.patch(`/school/feedback/${it._id}/review`, { status, adminReply: String(v['adminReply']).trim() });
      this.ui.toast(r.message || 'Reply saved', 'success');
      await this.load();
    } catch (e) { this.ui.error(e); }
  }
}
