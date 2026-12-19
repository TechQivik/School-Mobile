import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButtons, IonContent, IonHeader, IonMenuButton, IonSpinner, IonTitle, IonToolbar, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { FilesService } from '../../core/files.service';
import { UiService } from '../../core/ui.service';
import { fileToBase64, pdfToText } from '../../core/pdf-text';
import { examStyles } from './exam-common';

const TYPES: [string, string][] = [['mcq', 'Multiple choice'], ['fill', 'Fill in the blanks'], ['truefalse', 'True / false'], ['short', 'Short answer'], ['long', 'Long answer']];

/** Teachers: add chapter PDFs, AI writes questions, pick them, save the paper, download paper / answer key. */
@Component({
  selector: 'app-question-papers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>AI question papers</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="pullRefresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <div class="pick"><button class="chip" [class.on]="tab() === 'make'" (click)="tab.set('make')">Make a paper</button><button class="chip" [class.on]="tab() === 'saved'" (click)="openSaved()">Saved papers</button></div>
        @if (tab() === 'make') {
          <div class="two">
            <select class="sel" [ngModel]="classId()" (ngModelChange)="classId.set($event); subjectId.set(''); loadChapters()"><option value="">All classes</option>@for (c of classes(); track c._id) { <option [value]="c._id">{{ c.name }} {{ c.section }}</option> }</select>
            <select class="sel" [ngModel]="subjectId()" (ngModelChange)="subjectId.set($event); loadChapters()"><option value="">All subjects</option>@for (s of subjOpts(); track s._id) { <option [value]="s._id">{{ s.name }}</option> }</select>
          </div>
          <div class="tq-section-title">1. Chapters</div>
          @if (canCreate()) {
            <div class="tq-card tq-pad add">
              <input class="in" maxlength="120" [(ngModel)]="chName" placeholder='Chapter name, e.g. "Chapter 3 – Fractions"' />
              <label class="btn alt">{{ busy() === 'up' ? progress() || 'Adding…' : 'Add chapter PDF' }}<input type="file" accept="application/pdf" hidden (change)="addChapter($event)" /></label>
            </div>
          }
          @if (chapters() === null) { <div class="tq-empty"><ion-spinner /></div> }
          @for (c of chapters() || []; track c._id) {
            <label class="tq-card ch" [class.on]="picked().includes(c._id)">
              <input type="checkbox" [checked]="picked().includes(c._id)" (change)="toggle(c._id)" />
              <span><b>{{ c.chapter }}</b><small>{{ join([c.className, c.subject, c.pages ? c.pages + ' pages' : '']) }}</small></span>
            </label>
          } @empty { @if (chapters()) { <div class="tq-empty">No chapters yet – add a chapter PDF.</div> } }
          <div class="tq-section-title">2. Questions to write</div>
          <div class="tq-card tq-pad counts">
            @for (t of types; track t[0]) { <label><span>{{ t[1] }}</span><input type="number" min="0" max="15" [ngModel]="counts[t[0]]" (ngModelChange)="counts[t[0]] = clamp($event)" /></label> }
            <label><span>Difficulty</span><select [(ngModel)]="difficulty"><option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label>
          </div>
          <button class="btn" [disabled]="!!busy() || !picked().length" (click)="generate()">{{ busy() === 'gen' ? 'Qivi is writing questions…' : picked().length ? '✨ Write questions' : 'Tick chapters first' }}</button>
          @if (qs().length) {
            <div class="tq-section-title">3. Choose questions ({{ chosenCount() }} · {{ total() }} marks)</div>
            @for (q of qs(); track q.id) {
              <div class="tq-card q" [class.off]="!q.on">
                <div class="qh"><input type="checkbox" [checked]="q.on" (change)="edit(q.id, { on: !q.on })" /><small>{{ typeName(q.type) }}</small>
                  <span class="mk">Marks <input type="number" min="0.5" max="50" step="0.5" [ngModel]="q.marks" (ngModelChange)="edit(q.id, { marks: +$event || 1 })" /></span></div>
                <textarea rows="2" [ngModel]="q.question" (ngModelChange)="edit(q.id, { question: $event })"></textarea>
                @if (q.type === 'mcq') { <div class="op">@for (o of q.options; track $index) { <span [class.right]="o === q.answer">({{ 'abcd'[$index] }}) {{ o }}</span> }</div> }
                <small class="ans">Answer: {{ q.answer }}</small>
              </div>
            }
            <div class="tq-card tq-pad fields">
              <input class="in" [(ngModel)]="title" placeholder="Paper title, e.g. Term 1 – Science" />
              <input class="in" type="number" [(ngModel)]="duration" placeholder="Time (minutes)" />
              <input class="in" [(ngModel)]="instructions" placeholder="Instructions" />
            </div>
            <button class="btn" [disabled]="!!busy() || !chosenCount() || title.trim().length < 3" (click)="savePaper()">Save paper</button>
          }
        } @else {
          @if (papers() === null) { <div class="tq-empty"><ion-spinner /></div> }
          @for (p of papers() || []; track p._id) {
            <div class="tq-card tq-pad pp">
              <b>{{ p.title }}</b><small>{{ join([p.className, p.subject, p.questions + ' questions', p.totalMarks + ' marks']) }}</small>
              <div class="two"><button class="btn alt" (click)="pdf(p, false)">Paper PDF</button><button class="btn alt" (click)="pdf(p, true)">Answer key</button></div>
            </div>
          } @empty { @if (papers()) { <div class="tq-empty">No saved papers yet.</div> } }
        }
      </div>
    </ion-content>
  `,
  styles: examStyles + `
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .add { display: flex; flex-direction: column; gap: 2px; }
    .in, .counts input, .counts select { height: 44px; border: 1px solid var(--tq-border); border-radius: 12px; padding: 0 12px; font: inherit; font-size: 15px; width: 100%; }
    .ch { display: flex; gap: 12px; align-items: center; padding: 12px 14px; margin-bottom: 8px; }
    .ch.on { outline: 2px solid #1447e6; } .ch span { display: flex; flex-direction: column; } .ch small { color: var(--tq-muted); font-size: 12px; }
    .counts { display: flex; flex-direction: column; gap: 8px; }
    .counts label { display: grid; grid-template-columns: 1fr 110px; align-items: center; gap: 10px; font-size: 14px; }
    .q { padding: 12px 14px; margin-bottom: 8px; } .q.off { opacity: .55; }
    .qh { display: flex; align-items: center; gap: 8px; } .qh small { color: #4338ca; font-weight: 700; font-size: 12px; flex: 1; }
    .mk { font-size: 12px; color: var(--tq-muted); } .mk input { width: 58px; height: 32px; border: 1px solid var(--tq-border); border-radius: 8px; text-align: center; }
    .q textarea { width: 100%; border: 1px solid var(--tq-border); border-radius: 10px; padding: 8px; font: inherit; font-size: 14.5px; margin: 6px 0; }
    .op { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 10px; font-size: 13.5px; } .op .right { color: #15803d; font-weight: 800; }
    .ans { color: var(--tq-muted); font-size: 12.5px; }
    .fields { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
    .pp { margin-bottom: 10px; display: flex; flex-direction: column; } .pp small { color: var(--tq-muted); font-size: 12.5px; }
  `,
})
export class QuestionPapersPage {
  /** Pull down to refresh. */
  async pullRefresh(ev: any) { try { await this.ionViewWillEnter(); } finally { ev?.target?.complete?.(); } }
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private files = inject(FilesService);
  protected types = TYPES;
  protected tab = signal<'make' | 'saved'>('make');
  protected classes = signal<any[]>([]);
  protected subjects = signal<any[]>([]);
  protected classId = signal('');
  protected subjectId = signal('');
  protected chapters = signal<any[] | null>(null);
  protected picked = signal<string[]>([]);
  protected qs = signal<any[]>([]);
  protected papers = signal<any[] | null>(null);
  protected busy = signal('');
  protected progress = signal('');
  protected chName = '';
  protected counts: Record<string, number> = { mcq: 5, fill: 5, truefalse: 0, short: 4, long: 2 };
  protected difficulty = 'mixed';
  protected title = '';
  protected duration: number | null = 90;
  protected instructions = 'Answer all questions. Write neatly.';
  protected subjOpts = computed(() => this.subjects().filter((s) => !this.classId() || !s.classId || s.classId === this.classId()));
  protected chosenCount = computed(() => this.qs().filter((q) => q.on).length);
  protected total = computed(() => this.qs().filter((q) => q.on).reduce((a, q) => a + Number(q.marks || 0), 0));
  protected canCreate = computed(() => { const p = this.auth.permissions()?.['QUESTION_PAPERS']; return this.auth.user()?.role === 'SCHOOL_ADMIN' ? !p || p.includes('create') : !!p?.includes('create'); });
  join = (a: any[]) => a.filter(Boolean).join(' · ');
  typeName = (t: string) => TYPES.find((x) => x[0] === t)?.[1] || t;
  clamp = (v: any) => Math.max(0, Math.min(15, Number(v) || 0));

  async ionViewWillEnter() {
    if (!this.classes().length) {
      const [c, s] = await Promise.all([this.api.get('/school/classes', { limit: 100 }).catch(() => null), this.api.get('/school/subjects', { limit: 200 }).catch(() => null)]);
      this.classes.set(c?.data?.items || []); this.subjects.set(s?.data?.items || []);
    }
    this.loadChapters();
  }
  async loadChapters() {
    try { const r = await this.api.get('/school/question-bank/chapters', { classId: this.classId() || undefined, subjectId: this.subjectId() || undefined }); this.chapters.set(r.data.items); }
    catch (e) { this.ui.error(e); this.chapters.set([]); }
  }
  toggle(id: string) { this.picked.update((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(0, 6))); }
  edit(id: string, patch: any) { this.qs.update((l) => l.map((q) => (q.id === id ? { ...q, ...patch } : q))); }

  async addChapter(ev: Event) {
    const input = ev.target as HTMLInputElement; const file = input.files?.[0]; input.value = '';
    if (!file) return;
    if (!this.chName.trim()) return this.ui.toast('Type the chapter name first.', 'danger');
    this.busy.set('up');
    try {
      let text = '', pages = 0;
      try { const r = await pdfToText(file, (i, n) => this.progress.set(`Reading page ${i} of ${n}…`)); text = r.text; pages = r.pages; } catch { text = ''; }
      const body: any = { classId: this.classId() || undefined, subjectId: this.subjectId() || undefined, chapter: this.chName.trim(), fileName: file.name, pages, text };
      if (text.length < 300) {
        if (file.size > 8 * 1024 * 1024) throw new Error('This looks like a scanned PDF larger than 8 MB. Please split it into smaller PDFs.');
        this.progress.set('Scanned book – Qivi AI is reading it…');
        body.pdfBase64 = await fileToBase64(file);
      }
      const r = await this.api.post('/school/question-bank/chapters', body);
      this.ui.toast(r.message, 'success'); this.chName = ''; this.loadChapters();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); this.progress.set(''); }
  }
  async generate() {
    this.busy.set('gen');
    try {
      const r = await this.api.post('/school/question-bank/generate', { chapterIds: this.picked(), counts: this.counts, difficulty: this.difficulty });
      this.qs.update((l) => [...r.data.questions.map((q: any) => ({ ...q, on: true })), ...l]);
      this.ui.toast(`Qivi wrote ${r.data.questions.length} questions.`, 'success');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async savePaper() {
    const on = this.qs().filter((q) => q.on);
    const sections = TYPES.map(([k, l]) => ({ title: l, questions: on.filter((q) => q.type === k) })).filter((s) => s.questions.length).map((s, i) => ({ ...s, title: `Section ${'ABCDE'[i]} – ${s.title}` }));
    try {
      const r = await this.api.post('/school/question-papers', { title: this.title, classId: this.classId() || undefined, subjectId: this.subjectId() || undefined, durationMinutes: this.duration, instructions: this.instructions, chapterIds: this.picked(), sections });
      this.ui.toast(r.message, 'success'); this.qs.set([]); this.title = ''; this.openSaved();
    } catch (e) { this.ui.error(e); }
  }
  async openSaved() {
    this.tab.set('saved'); this.papers.set(null);
    try { this.papers.set((await this.api.get('/school/question-papers')).data.items); } catch (e) { this.ui.error(e); this.papers.set([]); }
  }
  async pdf(p: any, answers: boolean) {
    try { const n = await this.files.downloadAndOpen(`/school/question-papers/${p._id}/pdf${answers ? '?answers=1' : ''}`, 'question-paper.pdf', p.title); this.ui.toast(`Saved ${n}`, 'success'); }
    catch (e) { this.ui.error(e); }
  }
}
