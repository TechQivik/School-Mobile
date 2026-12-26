import { BULK_KEYS } from '../../core/bulk-import';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonMenuButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent,
  IonRefresher, IonRefresherContent, IonSearchbar, IonSkeletonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { NamesService } from '../../core/names.service';
import { UiService } from '../../core/ui.service';
import { AuthService } from '../../core/auth.service';
import { REF_SOURCES, can, display, findModule, recordTitle, refSourcesOf, formatValue, subtitle } from '../../core/modules';
import { FilesService } from '../../core/files.service';
import { chipClass, initials, tint } from '../../core/format';

@Component({
  selector: 'app-module-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSearchbar, IonFab, IonFabButton, IonIcon,
    IonRefresher, IonRefresherContent, IonInfiniteScroll, IonInfiniteScrollContent, IonSkeletonText],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>{{ mod?.title }}</ion-title>
      </ion-toolbar>
      <ion-toolbar class="tq-sub">
        <ion-searchbar class="tq-search" [placeholder]="'Search ' + (mod?.title || '').toLowerCase()" [debounce]="400" (ionInput)="search($any($event.target).value)" />
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="reload($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (lowStock().length) {
          <a class="lowstock tq-card" routerLink="/m/inventory">
            <ion-icon name="warning-outline" />
            <div class="grow"><b>Low stock alert · {{ lowStock().length }} item{{ lowStock().length === 1 ? '' : 's' }}</b>
              @for (i of lowStock().slice(0, 4); track i._id) { <small>{{ i.name }}: {{ i.quantity }}{{ i.unit ? ' ' + i.unit : '' }} left (min {{ i.minStock }})</small> }
              @if (lowStock().length > 4) { <small>+ {{ lowStock().length - 4 }} more</small> }</div>
            <ion-icon name="chevron-forward" />
          </a>
        }
        @if ((mod?.filters?.length && isStaff) || listActs().length) {
          <div class="filters">
            @for (fl of mod!.filters || []; track fl.key) {
              <select class="fsel" [class.on]="!!filter()[fl.key]" (change)="setFilter(fl.key, $any($event.target).value)" [attr.aria-label]="fl.label">
                <option value="">{{ fl.label }}</option>
                @if (fl.ref) { @for (o of filterRefs()[fl.ref] || []; track o._id) { <option [value]="o._id" [selected]="filter()[fl.key] === o._id">{{ refText(fl.ref, o) }}</option> } }
                @for (o of fl.options || []; track o[0]) { <option [value]="o[0]" [selected]="filter()[fl.key] === o[0]">{{ o[1] }}</option> }
              </select>
            }
            @for (a of listActs(); track a.key) {
              <button class="fbtn" (click)="listAction(a.key)"><ion-icon [name]="a.icon" /> {{ a.label }}</button>
            }
          </div>
        }
        @if (loading() && !items().length) {
          @for (i of [1, 2, 3, 4, 5]; track i) {
            <div class="row tq-card"><ion-skeleton-text animated class="sk-av" /><div class="grow"><ion-skeleton-text animated style="width: 60%" /><ion-skeleton-text animated style="width: 40%" /></div></div>
          }
        } @else if (error()) {
          <div class="tq-card tq-empty">
            <div class="ico err"><ion-icon name="alert-circle-outline" /></div>
            <h3>Couldn’t load {{ mod?.title?.toLowerCase() }}</h3>
            <p>{{ error() }}</p>
          </div>
        } @else if (!items().length) {
          <div class="tq-card tq-empty">
            <div class="ico"><ion-icon [name]="mod?.icon || 'document-text-outline'" /></div>
            <h3>{{ q ? 'No results' : 'Nothing here yet' }}</h3>
            <p>{{ q ? 'Try a different search.' : canAdd() || canRun() ? 'Tap + to add the first one.' : 'New items will appear here.' }}</p>
          </div>
        } @else {
          <div class="count">{{ total() }} {{ total() === 1 ? 'record' : 'records' }}</div>
          @for (it of items(); track it._id) {
            <a class="row tq-card" [routerLink]="['/m', mod!.key, it._id]">
              @if (it.photoUrl) { <img class="tq-avatar pic" [src]="it.photoUrl" alt="" loading="lazy" /> }
              @else { <div class="tq-avatar" [style.background]="tintOf(it).bg" [style.color]="tintOf(it).fg">{{ ini(it) }}</div> }
              <div class="grow">
                <div class="title" [class.unread]="unread(it)">{{ unread(it) ? '● ' : '' }}{{ title(it) }}</div>
                @if (sub(it)) { <div class="subt">{{ sub(it) }}</div> }
              </div>
              @if (mod!.badgeField && it[mod!.badgeField] !== undefined) {
                <span class="tq-chip" [class]="'tq-chip ' + chip(it[mod!.badgeField])">{{ badge(it) }}</span>
              } @else {
                <ion-icon name="chevron-forward-outline" class="chev" />
              }
            </a>
          }
          <ion-infinite-scroll [disabled]="!hasMore()" (ionInfinite)="more($event)"><ion-infinite-scroll-content /></ion-infinite-scroll>
        }
      </div>

      @if (canRun()) {
        <ion-fab slot="fixed" vertical="bottom" horizontal="end">
          <ion-fab-button (click)="run()" [attr.aria-label]="mod!.runAction!.label"><ion-icon name="play-outline" /></ion-fab-button>
        </ion-fab>
      } @else if (canAdd()) {
        <ion-fab slot="fixed" vertical="bottom" horizontal="end">
          @if (mod!.createChoices?.length) { <ion-fab-button (click)="addChoice()" aria-label="Add"><ion-icon name="add-outline" /></ion-fab-button> }
          @else { <ion-fab-button [routerLink]="['/m', mod!.key, 'new']" aria-label="Add"><ion-icon name="add-outline" /></ion-fab-button> }
        </ion-fab>
      }
    </ion-content>
  `,
  styles: `
    .lowstock { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 12px; border: 1px solid #f5c2c2; background: #fffafa; color: #b42318; text-decoration: none; }
    .lowstock > ion-icon:first-child { font-size: 22px; flex: none; }
    .lowstock b { display: block; font-size: 14px; margin-bottom: 2px; }
    .lowstock small { display: block; color: #64748b; font-size: 12px; }
    .lowstock .grow { flex: 1; min-width: 0; }
    .pic { object-fit: cover; padding: 0; }
    .title.unread { font-weight: 800; color: var(--tq-blue); }
    .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .fsel { flex: 1 1 140px; min-width: 0; height: 38px; border-radius: 999px; border: 1.5px solid var(--tq-border); background: #fff; padding: 0 12px; font: inherit; font-size: 13.5px; font-weight: 600; color: #334155; }
    .fsel.on { border-color: var(--tq-blue); color: var(--tq-blue); background: #eef3ff; }
    .fbtn { display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px; border-radius: 999px; border: 1.5px solid var(--tq-blue); background: #fff; color: var(--tq-blue); font: inherit; font-size: 13.5px; font-weight: 700; }
    .count { font-size: 13px; color: var(--tq-muted); font-weight: 600; margin: 2px 4px 10px; }
    .row { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 10px; text-decoration: none; color: var(--tq-text); }
    .row:active { background: #f8fafc; }
    .grow { flex: 1; min-width: 0; }
    .title { font-weight: 650; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .subt { font-size: 13px; color: var(--tq-muted); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chev { color: #cbd5e1; font-size: 18px; }
    .sk-av { width: 42px; height: 42px; border-radius: 12px; margin: 0; }
    .ico.err { background: #fdecec; color: #dc2626; }
  `,
})
export class ModuleListPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private router = inject(Router);
  protected mod = findModule(inject(ActivatedRoute).snapshot.paramMap.get('key'));
  protected namesSvc = inject(NamesService);
  /** Record title with names instead of ids (class, subject …). */
  protected title(it: any) {
    return this.mod ? recordTitle(this.mod, it, this.namesSvc.names()) : '';
  }
  /** Parents / students see the bottom tab bar on the Notices tab. */
  protected familyTabs = computed(() => this.mod?.key === 'notifications' && ['PARENT', 'STUDENT'].includes(this.auth.user()?.role || ''));

  protected items = signal<any[]>([]);
  /** Notifications page (school admin): inventory items at or below their minimum stock. */
  protected lowStock = signal<any[]>([]);
  protected loading = signal(false);
  protected error = signal('');
  protected total = signal(0);
  private page = 1;
  private pages = 1;
  protected q = '';

  protected hasMore = computed(() => this.items().length < this.total());
  /** + button: allowed by the role settings, and the module has an add form. */
  protected canAdd = computed(() => !!this.mod && !this.mod.noCreate && !!this.mod.fields.length && can(this.auth.user()?.role, this.auth.permissions(), this.mod, 'create'));
  /** Server actions like "Run payroll" are School Admin only. */
  protected canRun = computed(() => !!this.mod?.runAction && this.auth.user()?.role === 'SCHOOL_ADMIN');
  protected fmt = formatValue;
  protected chip = chipClass;
  private files = inject(FilesService);
  /** Notifications not opened yet by this login (the server keeps who has read each one). */
  protected unread(it: any) { const me = this.auth.user()?.id; return this.mod?.key === 'notifications' && !!me && Array.isArray(it.readBy) && !it.readBy.map(String).includes(String(me)); }
  protected isStaff = ['SCHOOL_ADMIN', 'TEACHER'].includes(this.auth.user()?.role || '');
  protected filter = signal<Record<string, string>>({});
  protected filterRefs = signal<Record<string, any[]>>({});
  protected refText = (src: any, o: any) => (REF_SOURCES as any)[src].label(o);
  protected badge(it: any) {
    return this.mod?.badgeField ? display(this.mod, this.mod.badgeField, it, this.namesSvc.names()) : '';
  }
  setFilter(key: string, value: string) {
    this.filter.update((f) => ({ ...f, [key]: value }));
    this.load(true);
  }
  /** Buttons above the list (certificates: bulk generate / bulk PDF). */
  protected listActs = computed(() => {
    const m = this.mod, role = this.auth.user()?.role, perms = this.auth.permissions();
    const out: { key: string; label: string; icon: string }[] = [];
    // Bulk CSV upload (same modules and CSV as the website) – people who can add records.
    if (m && BULK_KEYS.has(m.key) && can(role, perms, m, 'create')) out.push({ key: 'bulk-csv', label: 'Bulk upload', icon: 'cloud-upload-outline' });
    const exportDisabled = new Set(['student-attendance', 'staff-attendance', 'marks', 'fee-structures', 'admissions', 'id-cards', 'report-card-design', 'feature-settings', 'reports', 'roles']);
    if (m && can(role, perms, m, 'view') && !exportDisabled.has(m.key)) {
      out.push({ key: 'export-excel', label: 'Excel', icon: 'download-outline' });
      out.push({ key: 'export-pdf', label: 'PDF', icon: 'document-text-outline' });
    }
    if (!m?.listActions) return out;
    if (m.listActions.includes('cert-bulk') && role === 'SCHOOL_ADMIN' && can(role, perms, m, 'create')) out.push({ key: 'cert-bulk', label: 'Generate for many', icon: 'copy-outline' });
    if (m.listActions.includes('cert-bulk-pdf') && can(role, perms, m, 'view')) out.push({ key: 'cert-bulk-pdf', label: 'Bulk PDF', icon: 'download-outline' });
    if (m.listActions.includes('low-stock') && can(role, perms, m, 'view')) out.push({ key: 'low-stock', label: 'Low stock', icon: 'alert-circle-outline' });
    return out;
  });
  async listAction(key: string) {
    if (key === 'bulk-csv') { this.router.navigateByUrl(`/m/${this.mod!.key}/import`); return; }
    if (key === 'export-excel' || key === 'export-pdf') { await this.exportRecords(key === 'export-excel'); return; }
    if (key === 'low-stock') {
      try {
        const r = await this.api.get('/school/inventory/low-stock');
        const rows = r.data.items || [];
        await this.ui.alert(rows.length ? `${rows.length} item(s) running low` : 'Stock is fine', rows.length
          ? rows.map((x: any) => `${x.name}: ${x.quantity ?? 0}${x.unit ? ' ' + x.unit : ''} left (minimum ${x.minStock ?? 0})`).join('\n') : 'No item is below its minimum stock.');
      } catch (e) { this.ui.error(e); }
      return;
    }
    const classes = (await this.api.get('/school/classes', { limit: 100 }).catch(() => null))?.data?.items || [];
    if (!classes.length) return this.ui.toast(REF_SOURCES.classes.empty, 'danger');
    const classId = await this.ui.choose('Which class?', classes.map((c: any) => ({ text: REF_SOURCES.classes.label(c), value: c._id })));
    if (!classId) return;
    const typeField = this.mod!.fields.find((f) => f.key === 'type')!;
    const type = await this.ui.choose('Which certificate?', (typeField.options || []).map((o) => ({ text: typeField.labels?.[o] || o, value: o })));
    if (!type) return;
    try {
      if (key === 'cert-bulk') {
        // Whole class, or tick several students of the class (sheet 24 Dec #55)
        const scope = await this.ui.choose('Generate for', [{ text: 'Choose students', value: 'pick' }, { text: 'Whole class', value: 'all' }]);
        if (!scope) return;
        let studentIds: string[] = [];
        if (scope === 'pick') {
          const kids = (await this.api.get('/school/students', { classId, status: 'ACTIVE', limit: 100 })).data.items || [];
          if (!kids.length) return this.ui.toast('No active students in this class.', 'danger');
          const ticked = await this.ui.pickMany('Choose students', kids.map((k: any) => ({ text: `${k.name}${k.admissionNo ? ' (' + k.admissionNo + ')' : ''}`, value: String(k._id) })), 'Next');
          if (!ticked) return;
          if (!ticked.length) return this.ui.toast('Tick at least one student.', 'danger');
          studentIds = ticked;
        }
        const v = await this.ui.form('Generate certificates', [{ name: 'remark', label: 'Purpose / remarks (optional)' }, { name: 'issuedOn', label: 'Issue date', type: 'date', value: new Date().toISOString().slice(0, 10) }],
          'Generate', studentIds.length ? `One certificate for each of the ${studentIds.length} chosen student(s).` : 'One certificate for every active student in the class.');
        if (!v) return;
        const r = await this.api.post('/school/certificates/bulk', { classId, type, ...(studentIds.length ? { studentIds } : {}), ...(v['remark'] ? { remark: v['remark'] } : {}), ...(v['issuedOn'] ? { issuedOn: v['issuedOn'] } : {}) });
        await this.ui.toast(r?.message || 'Certificates generated', 'success');
        this.load(true);
      } else {
        const name = await this.files.downloadAndOpen(`/school/certificates/bulk-pdf?classId=${classId}&type=${type}`, 'certificates.pdf', 'Certificates');
        await this.ui.toast(`Saved ${name}`, 'success');
      }
    } catch (e) {
      this.ui.error(e);
    }
  }

  ionViewWillEnter() {
    for (const fl of this.mod?.filters || []) {
      if (fl.ref && !this.filterRefs()[fl.ref]) this.api.get(REF_SOURCES[fl.ref].path, { limit: 100 }).then((r) => this.filterRefs.update((x) => ({ ...x, [fl.ref!]: r.data.items || [] }))).catch(() => {});
    }
    if (this.mod) {
      this.namesSvc.refresh(); // names may have changed since last visit
      this.namesSvc.ensure(refSourcesOf(this.mod));
    }
    this.load(true);
  }

  protected sub(it: any) {
    return this.mod ? subtitle(this.mod, it, this.namesSvc.names()) : '';
  }
  protected ini(it: any) {
    return initials(this.title(it));
  }
  protected tintOf(it: any) {
    return tint(this.title(it));
  }

  protected async exportRecords(excel: boolean) {
    if (!this.mod) return;
    try {
      const excluded = /(photo|image|picture|certificate|gallery|document|attachment|upload|signature|logo|media|file|scan|action)/i;
      const fields = (this.mod.fields || []).filter((f: any) => !excluded.test(f.key) && !excluded.test(f.label) && !['photo', 'gallery', 'certs'].includes(f.type));
      const headers = ['S.No', this.mod.titleField ? this.mod.titleField : 'Name', ...(fields.map((f: any) => f.label)).slice(0, 8)];
      const all: any[] = [];
      let page = 1;
      const query = { limit: 100, q: this.q, ...Object.fromEntries(Object.entries(this.filter()).filter(([, v]) => v)) };
      while (page > 0) {
        const r = await this.api.get(`/school/${this.mod.path}`, { ...query, page });
        all.push(...(r.data.items || []));
        const pages = r.data.pagination?.pages || 1;
        if (page >= pages) break;
        page++;
      }
      const rows = all.map((it: any, index: number) => [String(index + 1), this.title(it), ...fields.slice(0, 8).map((f: any) => {
        const v = it[f.key];
        return Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v);
      })]);
      if (excel) {
        const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const csv = [headers.map(escape).join(','), ...rows.map(row => row.map(escape).join(','))].join('\n');
        await this.files.saveBlob(new Blob(['\uFEFF' + csv], { type: 'application/vnd.ms-excel;charset=utf-8' }), `${this.mod.key}-report.xls`, this.mod.title);
      } else {
        const popup = window.open('', '_blank');
        if (!popup) return this.ui.toast('Allow pop-ups to open the PDF print view.', 'danger');
        const table = `<table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(v => `<td>${String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
        popup.document.write(`<html><head><title>${this.mod.title}</title><style>@page{margin:12mm}body{font-family:Arial}h1{font-size:18px}table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #aaa;padding:5px;text-align:left}th{background:#eef3fa}</style></head><body><h1>${this.mod.title}</h1>${table}<script>window.onload=()=>window.print()<\/script></body></html>`);
        popup.document.close();
      }
    } catch (e: any) {
      this.ui.error(e);
    }
  }

  async load(reset: boolean) {
    if (!this.mod) return this.error.set('Unknown module.');
    if (reset && this.mod.key === 'notifications' && this.auth.user()?.role === 'SCHOOL_ADMIN' && this.auth.modules().has('INVENTORY') && (this.auth.permissions()?.['INVENTORY'] || ['view']).includes('view'))
      this.api.get('/school/inventory/low-stock').then((r) => this.lowStock.set(r.data?.items || [])).catch(() => this.lowStock.set([]));
    if (reset) this.page = 1;
    const query = { page: this.page, limit: 20, q: this.q, ...Object.fromEntries(Object.entries(this.filter()).filter(([, v]) => v)) };
    // Show the last loaded list straight away, then refresh it quietly.
    const cached = reset ? this.api.peek(`/school/${this.mod.path}`, query) : undefined;
    if (cached) {
      this.items.set(cached.data.items);
      this.total.set(cached.data.pagination.total);
      this.pages = cached.data.pagination.pages;
    }
    this.loading.set(!cached);
    this.error.set('');
    try {
      const r = await this.api.get(`/school/${this.mod.path}`, query);
      const { items, pagination } = r.data;
      this.items.set(reset ? items : [...this.items(), ...items]);
      this.total.set(pagination.total);
      this.pages = pagination.pages;
    } catch (e: any) {
      this.error.set(e.message);
      if (reset) this.items.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  /** Server action behind the + button (e.g. run payroll for a month). */
  /** + on Staff: "Teaching staff or Office staff?" – the answer is prefilled in the form. */
  async addChoice() {
    const list = this.mod!.createChoices!;
    const pickIdx = await this.ui.choose(`Add to ${this.mod!.title}`, list.map((c, i) => ({ text: c.label, value: String(i) })));
    if (pickIdx === null || pickIdx === undefined || pickIdx === '') return;
    this.router.navigate(['/m', this.mod!.key, 'new'], { queryParams: list[Number(pickIdx)].values });
  }
  async run() {
    const a = this.mod?.runAction;
    if (!a) return;
    const v = await this.ui.prompt(a.prompt, a.placeholder, a.hint);
    if (!v) return;
    if (a.pattern && !a.pattern.test(v)) return this.ui.toast(`Please enter ${a.placeholder}`, 'danger');
    try {
      const r = await this.api.post(`/school/${a.path}`, { [a.bodyKey]: v });
      await this.ui.toast(r.message || 'Done', 'success');
      this.load(true);
    } catch (e) {
      this.ui.error(e);
    }
  }

  search(v: string) {
    this.q = v || '';
    this.load(true);
  }

  async reload(ev: CustomEvent) {
    await this.load(true);
    (ev.target as HTMLIonRefresherElement).complete();
  }

  async more(ev: CustomEvent) {
    if (this.page < this.pages) {
      this.page++;
      await this.load(false);
    }
    (ev.target as HTMLIonInfiniteScrollElement).complete();
  }
}
