import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { FamilyService } from '../../core/family.service';
import { ChildSwitchComponent } from './child-common';

const RING = ['#d9867f', '#6b8fd6', '#5fb08a', '#c78ad1', '#e3a14b', '#4fb2c9'];

/** Parent / student: homework of the child's class, newest first, grouped by day, with subject and search filters. */
@Component({
  selector: 'app-child-homework',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent, ChildSwitchComponent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Homework<small class="sub">{{ family.selected()?.name }}</small></ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <app-child-switch (changed)="load()" />
        <div class="search"><ion-icon name="search-outline" /><input placeholder="Search" [value]="q()" (input)="q.set($any($event.target).value)" aria-label="Search homework" /></div>
        <div class="filters">
          @if (subjects().length) { <select [value]="subject()" (change)="subject.set($any($event.target).value)" aria-label="Subject"><option value="">All subjects</option>@for (s of subjects(); track s[0]) { <option [value]="s[0]">{{ s[1] }}</option> }</select> }
          <select [value]="when()" (change)="when.set($any($event.target).value)" aria-label="Show"><option value="">All</option><option value="due">Due from today</option><option value="unsigned">Not signed yet</option></select>
        </div>
        @if (loading() && !items().length) { <div class="tq-empty"><ion-spinner /></div> }
        @for (g of groups(); track g.day) {
          <div class="day">{{ g.label }}</div>
          @for (h of g.items; track h._id; let i = $index) {
            <a class="hw tq-card" [routerLink]="['/m/homework', h._id]">
              <span class="ring" [style.border-color]="ring(h)" [style.color]="ring(h)">{{ abbr(h) }}</span>
              <div class="tx"><b>{{ subjectOf(h) }}</b><span class="tt">{{ h.title }}</span>
                <small>{{ family.selected()?.className ? 'Class: ' + family.selected()?.className : '' }}{{ h.dueDate ? ' · due ' + short(h.dueDate) : '' }}</small>
                @if (h.description) { <span class="ds">{{ h.description }}</span> }</div>
              <div class="side"><span class="hwk">HW</span>@if (signed(h)) { <ion-icon name="checkmark-circle" class="ok" aria-label="Signed" /> }</div>
            </a>
          }
        } @empty { @if (!loading()) { <div class="tq-card tq-empty"><div class="ico"><ion-icon name="book-outline" /></div><p>No homework here.</p></div> } }
        @if (err()) { <div class="tq-card tq-empty">{{ err() }}</div> }
      </div>
    </ion-content>
  `,
  styles: `
    .sub { display: block; font-size: 12px; font-weight: 500; opacity: .85; }
    .search { display: flex; align-items: center; gap: 8px; height: 46px; border: 1.5px solid #a5b4fc; border-radius: 12px; background: #fff; padding: 0 12px; margin-bottom: 10px; }
    .search input { flex: 1; border: 0; outline: 0; font: inherit; font-size: 15px; background: none; } .search ion-icon { color: #64748b; font-size: 19px; }
    .filters { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 8px; }
    select { height: 44px; border: 1.5px solid #a5b4fc; border-radius: 12px; background: #fff; padding: 0 10px; font: inherit; font-size: 14px; color: #334155; }
    .day { background: #e8ebf1; border-radius: 8px; text-align: center; font-weight: 700; padding: 6px; margin: 14px 0 8px; color: #1e293b; }
    .hw { display: flex; gap: 12px; padding: 14px; margin-bottom: 10px; text-decoration: none; color: inherit; animation: fxUp .35s var(--ease-out) both; }
    .ring { width: 58px; height: 58px; border-radius: 50%; border: 2.5px solid; display: grid; place-items: center; font-size: 20px; font-weight: 600; flex: none; }
    .tx { flex: 1; display: grid; gap: 2px; min-width: 0; } .tx b { font-size: 16px; text-transform: uppercase; } .tt { font-weight: 600; } .tx small { color: #64748b; font-size: 12.5px; }
    .ds { color: #64748b; font-size: 13px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .side { display: grid; justify-items: end; align-content: start; gap: 8px; } .hwk { font-size: 10.5px; font-weight: 800; color: #fff; background: #e11d48; border-radius: 4px; padding: 2px 5px; } .ok { color: #16a34a; font-size: 20px; }
  `,
})
export class ChildHomeworkPage {
  private api = inject(ApiService);
  protected family = inject(FamilyService);
  protected items = signal<any[]>([]);
  protected names = signal<Record<string, string>>({});
  protected loading = signal(false);
  protected err = signal('');
  protected q = signal('');
  protected subject = signal('');
  protected when = signal('');
  protected subjects = computed(() => [...new Set(this.items().map((h) => String(h.subjectId || '')).filter(Boolean))].filter((id) => this.names()[id]).map((id) => [id, this.names()[id]] as [string, string]));
  protected subjectOf = (h: any) => this.names()[String(h.subjectId)] || 'Homework';
  protected abbr = (h: any) => this.subjectOf(h).replace(/[^A-Za-z ]/g, '').trim().slice(0, 2).toUpperCase() || 'HW';
  protected ring = (h: any) => RING[[...String(h.subjectId || 'x')].reduce((a, c) => a + c.charCodeAt(0), 0) % RING.length];
  protected short = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  protected signed = (h: any) => (h.signatures || []).some((s: any) => String(s.studentId) === String(this.family.selected()?._id));
  protected groups = computed(() => {
    const today = new Date(new Date().toDateString()).getTime(), q = this.q().toLowerCase();
    const list = this.items().filter((h) => (!this.subject() || String(h.subjectId) === this.subject())
      && (!q || `${h.title} ${h.description || ''} ${this.subjectOf(h)}`.toLowerCase().includes(q))
      && (this.when() !== 'due' || (h.dueDate && new Date(h.dueDate).getTime() >= today))
      && (this.when() !== 'unsigned' || !this.signed(h)));
    const by = new Map<string, any[]>();
    for (const h of list) { const k = new Date(h.createdAt || h.dueDate).toDateString(); by.set(k, [...(by.get(k) || []), h]); }
    return [...by.entries()].map(([day, items]) => ({ day, items, label: new Date(day).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) }));
  });

  ionViewWillEnter() { this.load(); }
  async load() {
    const kids = await this.family.load();
    const child = this.family.selected() || kids[0];
    if (!child) { this.err.set('No student is linked to this account yet.'); return; }
    this.loading.set(true); this.err.set('');
    const q = { classId: child.classId, limit: 100 };
    const cached = this.api.peek('/school/homework', q);
    if (cached) this.items.set(cached.data.items || []);
    try {
      const r = await this.api.get('/school/homework', q);
      this.items.set([...(r.data.items || [])].sort((a, b) => +new Date(b.createdAt || 0) - +new Date(a.createdAt || 0)));
    } catch (e: any) { this.err.set(e.message || 'Could not load homework.'); }
    finally { this.loading.set(false); }
    // subject names: from the class timetable (parents cannot list subjects)
    if (child.classId) this.api.get(`/school/timetable/class/${child.classId}`).then((r) => {
      const m: Record<string, string> = {};
      for (const i of r.data.items || []) if (i.subjectName) m[String(i.subjectId)] = i.subjectName;
      this.names.set(m);
    }).catch(() => {});
  }
}
