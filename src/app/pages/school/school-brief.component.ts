import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { AiService, BriefPerson, Lang, SchoolBrief } from '../../core/ai.service';
import { AuthService } from '../../core/auth.service';
import { getBrief, setBrief } from '../../core/brief-store';

interface Chip { key: string; label: string; icon: string; count: number; tone: string; sub?: string; url?: string; }
const fmtINR = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

/** Staff Home: "Today at school" – AI summary plus tappable lists (absent, fees, exam absentees, leave, birthdays…). */
@Component({
  selector: 'app-school-brief',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonIcon],
  template: `
    <section class="sb ai-glow">
      <div class="hd">
        <span class="ic"><ion-icon name="sparkles" /></span>
        <div class="tt"><b>Today at school</b><small>{{ b()?.facts?.['scope'] === 'your classes' ? 'Your classes' : 'Whole school' }} · by Qivi AI</small></div>
        <button class="lg" (click)="toggleLang()">{{ lang() === 'en' ? 'தமிழ்' : 'EN' }}</button>
        @if (b()) { <button class="rf" (click)="load(true)" [disabled]="busy()" aria-label="Make a new summary"><ion-icon name="refresh-outline" /></button> }
      </div>
      @if (!busy() && !b() && !err()) {
        <button class="get" (click)="load(false)"><ion-icon name="sparkles" /> Get today’s summary</button>
        <div class="note">Absent students, fees due, leave, birthdays and more – made when you tap.</div>
      } @else if (busy()) {
        <div class="ld"><span class="ai-orb"></span> <span class="ai-shine">Qivi is checking today’s records…</span></div>
      } @else if (err()) {
        <div class="er">{{ err() }}</div> <button class="get" (click)="load(false)">Try again</button>
      } @else if (b(); as d) {
        @if (d.summary) { <div class="sm ai-reveal">{{ d.summary }}</div> }
        @else if (d.aiError) { <div class="note">AI summary not available right now – here are today’s lists.</div> }
        <div class="chips">
          @for (c of chips(); track c.key) {
            <button class="chip" [class.on]="open() === c.key" [class]="'chip ' + c.tone + (open() === c.key ? ' on' : '')" (click)="open.set(open() === c.key ? '' : c.key)">
              <ion-icon [name]="c.icon" /><b>{{ c.count }}</b><span>{{ c.label }}</span>@if (c.sub) {<small>{{ c.sub }}</small>}
            </button>
          }
        </div>
        @if (open()) {
          <div class="list">
            @for (p of rows(); track $index) {
              <div class="row"><b>{{ p.name || p['title'] || p.class }}</b><span>{{ detail(p) }}</span></div>
            } @empty { <div class="row"><span>Nothing here 🎉</span></div> }
          </div>
        }
        <a class="ask" routerLink="/ai">Ask Qivi about today <ion-icon name="arrow-forward-outline" /></a>
      }
    </section>
  `,
  styles: `
    .get { display: inline-flex; align-items: center; gap: 8px; border: 0; border-radius: 14px; padding: 11px 16px; font: inherit; font-weight: 700; font-size: 15px; color: #fff; background: var(--tq-gradient); box-shadow: 0 8px 18px rgba(var(--ion-color-primary-rgb), .25); margin: 4px 0 6px; }
    .sb { margin: 14px 0 6px; padding: 16px; border-radius: 22px; background: linear-gradient(160deg, #ffffff, #f5f3ff); border: 1px solid #ebe5ff; box-shadow: 0 10px 24px rgba(79, 43, 216, 0.08); }
    .hd { display: flex; align-items: center; gap: 10px; }
    .ic { width: 40px; height: 40px; border-radius: 14px; display: grid; place-items: center; color: #fff; font-size: 20px; background: linear-gradient(135deg,#7c3aed,#1447e6); }
    .tt { flex: 1; display: flex; flex-direction: column; } .tt b { font-size: 16px; } .tt small { font-size: 12px; color: var(--tq-muted); }
    .lg, .rf { border: 1px solid #e4defc; background: #fff; color: #5b21b6; border-radius: 12px; height: 34px; padding: 0 10px; font: inherit; font-weight: 700; font-size: 13px; }
    .rf { width: 34px; padding: 0; display: grid; place-items: center; font-size: 17px; }
    .ld, .note { margin-top: 12px; color: var(--tq-muted); font-size: 13.5px; display: flex; gap: 8px; align-items: center; }
    .er { margin-top: 12px; padding: 12px; border-radius: 12px; background: #fff1f2; color: #be123c; font-size: 13.5px; }
    .sm { margin-top: 12px; white-space: pre-wrap; font-size: 14.5px; line-height: 1.55; color: var(--tq-text); }
    .chips { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-top: 14px; }
    .chip { display: grid; grid-template-columns: auto auto 1fr; align-items: center; column-gap: 7px; text-align: left; padding: 10px 11px; border-radius: 14px; border: 1.5px solid transparent; font: inherit; }
    .chip ion-icon { font-size: 17px; } .chip b { font-size: 17px; } .chip span { font-size: 12.5px; font-weight: 650; line-height: 1.2; }
    .chip small { grid-column: 1 / -1; font-size: 11.5px; opacity: .8; margin-top: 2px; }
    .chip.red { background: #fff1f2; color: #be123c; } .chip.amber { background: #fff7e6; color: #b45309; } .chip.blue { background: #eef4ff; color: #1d4ed8; }
    .chip.green { background: #ecfdf3; color: #15803d; } .chip.violet { background: #f3efff; color: #6d28d9; }
    .chip.on { border-color: currentColor; }
    .list { margin-top: 10px; background: #fff; border-radius: 14px; border: 1px solid var(--tq-border); max-height: 320px; overflow: auto; }
    .row { display: flex; justify-content: space-between; gap: 10px; padding: 10px 12px; border-bottom: 1px solid #f1f5f9; font-size: 13.5px; }
    .row:last-child { border-bottom: 0; } .row span { color: var(--tq-muted); text-align: right; }
    .ask { display: inline-flex; align-items: center; gap: 6px; margin-top: 12px; font-weight: 750; font-size: 14px; color: #5b21b6; text-decoration: none; }
  `,
})
export class SchoolBriefComponent {
  private ai = inject(AiService);
  readonly admin = input(false);
  protected b = signal<SchoolBrief | null>(null);
  protected busy = signal(false);
  protected err = signal('');
  protected open = signal('');
  protected lang = signal<Lang>(this.ai.lang());

  protected chips = computed<Chip[]>(() => {
    const d = this.b(); if (!d) return [];
    const L = d.lists || {}, F = d.facts || {};
    const out: Chip[] = [];
    const add = (key: string, label: string, icon: string, tone: string, sub?: string) => { if (L[key]) out.push({ key, label, icon, tone, count: L[key].length, sub }); };
    add('absentToday', 'absent today', 'person-remove-outline', 'red', F['attendance']?.presentPercent != null ? `${F['attendance'].presentPercent}% present` : undefined);
    add('halfDay', 'present half day', 'time-outline', 'amber');
    add('notMarked', 'classes not marked', 'alert-circle-outline', 'amber');
    add('oftenAbsent', 'absent 3+ days', 'warning-outline', 'red');
    if (L['feeOverdue']) out.push({ key: 'feeOverdue', label: 'fees overdue', icon: 'wallet-outline', tone: 'amber', count: L['feeOverdue'].length, sub: F['fees'] ? `${fmtINR(F['fees'].overdueTotal)} · ${fmtINR(F['fees'].collectedToday)} today` : undefined });
    add('examAbsent', 'exam absentees', 'school-outline', 'violet');
    add('lowScores', 'below pass marks', 'trending-down-outline', 'violet');
    add('pendingLeaves', 'leave to approve', 'calendar-clear-outline', 'blue');
    add('homeworkDue', 'homework due', 'book-outline', 'blue');
    add('staffAbsent', 'staff absent', 'people', 'red');
    add('lowStock', 'low stock', 'cube-outline', 'amber');
    add('upcomingExams', 'exams in 14 days', 'calendar-outline', 'blue');
    add('birthdays', 'birthdays 🎂', 'gift-outline', 'green');
    return out;
  });
  protected rows = computed<BriefPerson[]>(() => (this.b()?.lists?.[this.open()] || []) as BriefPerson[]);

  private auth = inject(AuthService);
  private who() { return `${this.auth.user()?.id}:school`; }
  /** Shows today's summary only if it was already made on this phone – no AI call when Home opens. */
  ngOnInit() { this.b.set(getBrief<SchoolBrief>(this.who(), this.lang())); }
  toggleLang() {
    this.lang.set(this.lang() === 'en' ? 'ta' : 'en');
    const saved = getBrief<SchoolBrief>(this.who(), this.lang());
    if (saved) this.b.set(saved); else if (this.b()) this.load(false);
  }

  async load(refresh = false) {
    this.busy.set(true); this.err.set('');
    try { const d = await this.ai.schoolBrief(this.lang(), refresh); this.b.set(d); setBrief(this.who(), this.lang(), d); }
    catch (e: any) { this.err.set(e?.message || 'Could not load today’s summary.'); }
    finally { this.busy.set(false); }
  }

  detail(p: BriefPerson): string {
    switch (this.open()) {
      case 'feeOverdue': return `${p.class} · ${fmtINR(p['balance'])}`;
      case 'oftenAbsent': return `${p.class} · ${p['days']} days`;
      case 'examAbsent': return `${p.class} · ${p['exam']} – ${p['subject']}`;
      case 'lowScores': return `${p.class} · ${p['subject']} ${p['marks']}`;
      case 'pendingLeaves': return `${p['type']}${p.class ? ' · ' + p.class : ''} · ${p['from']}${p['to'] && p['to'] !== p['from'] ? '–' + p['to'] : ''}${p['reason'] ? ' · ' + p['reason'] : ''}`;
      case 'homeworkDue': return `${p.class} · due ${p['due']}`;
      case 'lowStock': return `${p['quantity']} left (min ${p['min']})`;
      case 'upcomingExams': return `${p.class} · ${p['from']}${p['to'] ? '–' + p['to'] : ''}`;
      case 'notMarked': return 'attendance not marked';
      case 'halfDay': return `${p.class} · ${p['session']}`;
      default: return p.class || '';
    }
  }
}
