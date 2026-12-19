import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { FilesService } from '../../core/files.service';
import { UiService } from '../../core/ui.service';
import { findModule } from '../../core/modules';
import { BULK_CFG, BULK_FIELDS, groupAttendance, isAttendanceKey, BULK_REFS, BulkField, confirmText, csvHeader, parseCsv, parseField, refKeys, sampleCsv, toBody, validateRow } from '../../core/bulk-import';

/** Bulk CSV upload for a module (same CSV as the website's "Bulk upload"). */
@Component({
  selector: 'app-bulk-import',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button [defaultHref]="att ? (key === 'staff-attendance' ? '/attendance/staff' : '/attendance') : '/m/' + key" text="" /></ion-buttons><ion-title>Bulk upload · {{ mod?.title }}</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        @if (!fields.length) { <div class="tq-empty">Bulk upload is not available for this screen.</div> }
        @else {
          <section class="tq-card box hero fx-up">
            <span class="hi"><ion-icon name="cloud-upload-outline" /></span>
            <div><b>Add many {{ mod?.title?.toLowerCase() }} at once</b>
              <p>1. Download the sample CSV · 2. Fill it in Excel or Google Sheets and save as CSV · 3. Choose the file here. Up to 500 rows.</p></div>
          </section>

          <section class="tq-card box fx-up d1">
            <div class="lh"><b>Columns</b><small>* = required</small></div>
            <div class="cols">@for (f of fields; track f[0]) { <span class="col" [class.req]="f[4] === '*'">{{ head(f) }}{{ f[4] === '*' ? ' *' : '' }}</span> }</div>
            <p class="tip">For linked records (class, teacher, route…) type the exact name shown in the app, or its ID. Separate several values with |.@if (hasLines) { Repeating rows (schedule, fee components) go in as JSON, e.g. [{{ '{' }}"title":"Tuition","amount":30000{{ '}' }}]. }</p>
            <button class="btn alt" (click)="sample()"><ion-icon name="download-outline" /> Download sample CSV</button>
          </section>

          @if (showBranch()) {
            <section class="tq-card box fx-up d2">
              <label class="f"><span>Branch for imported records</span>
                <select [value]="branchId()" (change)="branchId.set($any($event.target).value)">
                  @for (b of branches(); track b._id) { <option [value]="b._id" [selected]="b._id === branchId()">{{ b.name }}</option> }
                </select></label>
            </section>
          }

          <label class="btn go fx-up d2" [class.dis]="busy() || refsBusy() || !!refsErr()">
            <input type="file" hidden accept=".csv,text/csv" (change)="pick($event)" [disabled]="busy() || refsBusy() || !!refsErr()" />
            @if (busy() || refsBusy()) { <ion-spinner name="crescent" /> } @else { <ion-icon name="document-attach-outline" /> }
            {{ refsBusy() ? 'Loading linked records…' : busy() ? 'Importing…' : 'Choose CSV file' }}
          </label>
          @if (refsErr()) { <div class="err">Could not load linked records: {{ refsErr() }}</div> }

          @if (total()) {
            <div class="prog"><i [style.width.%]="(done() / total()) * 100"></i></div>
          }
          @if (msg()) { <div class="msg tq-card fx-pop" [class.good]="!fails().length && added() > 0"><b>{{ msg() }}</b></div> }
          @if (fails().length) {
            <div class="fails tq-card">@for (x of fails(); track $index) { <div>{{ x }}</div> }</div>
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .box { padding: 14px; margin-bottom: 12px; }
    .hero { display: flex; gap: 12px; align-items: flex-start; } .hero p { margin: 4px 0 0; font-size: 13.5px; color: #475569; line-height: 1.45; }
    .hi { flex: none; width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 24px; color: #fff; background: var(--tq-gradient); animation: hiBob 3s ease-in-out infinite; }
    @keyframes hiBob { 50% { transform: translateY(-3px); } }
    .lh { display: flex; justify-content: space-between; align-items: baseline; } .lh small { color: #64748b; }
    .cols { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
    .col { font-size: 12.5px; padding: 4px 10px; border-radius: 99px; background: #f1f5f9; color: #334155; }
    .col.req { background: #eef3ff; color: var(--tq-blue); font-weight: 700; }
    .tip { font-size: 12.5px; color: #64748b; margin: 0 0 12px; line-height: 1.45; }
    .btn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 48px; border-radius: 14px; border: 0; font: inherit; font-weight: 800; font-size: 15px; cursor: pointer; }
    .btn.alt { background: #eef3ff; color: var(--tq-blue); }
    .btn.go { color: #fff; background: var(--tq-gradient); box-shadow: 0 10px 24px rgba(var(--ion-color-primary-rgb), .3); margin-bottom: 12px; }
    .btn.dis { opacity: .55; box-shadow: none; } ion-spinner { width: 18px; height: 18px; }
    .f { display: grid; gap: 4px; } .f span { font-size: 12.5px; color: #475569; font-weight: 600; }
    select { width: 100%; height: 46px; border-radius: 12px; border: 1px solid #e2e8f0; padding: 0 12px; font: inherit; background: #f8fafc; }
    .prog { height: 8px; border-radius: 99px; background: #e2e8f0; overflow: hidden; margin-bottom: 12px; } .prog i { display: block; height: 100%; background: var(--tq-gradient); transition: width .25s ease; }
    .msg { padding: 12px 14px; margin-bottom: 10px; border-left: 4px solid #f59e0b; } .msg.good { border-left-color: #22c55e; }
    .fails { padding: 10px 14px; max-height: 260px; overflow-y: auto; color: #b42318; font-size: 13px; display: grid; gap: 4px; }
    .err { color: #b42318; font-size: 13px; margin-bottom: 10px; }
  `,
})
export class BulkImportPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private files = inject(FilesService);
  private ui = inject(UiService);
  protected key = inject(ActivatedRoute).snapshot.paramMap.get('key') || '';
  protected att = isAttendanceKey(this.key);
  protected mod = this.att ? { title: this.key === 'student-attendance' ? 'Student attendance' : 'Staff attendance', key: this.key } as any : findModule(this.key);
  protected fields: BulkField[] = BULK_FIELDS[this.key] || [];
  private cfg = this.att ? { post: '/school/attendance/mark', branch: (this.key === 'staff-attendance' ? 'pick' : 'none') as 'pick' | 'none' } : BULK_CFG[this.key];
  private people: any[] = [];
  protected hasLines = this.fields.some((f) => f[2] === 'lines');
  protected branches = signal<any[]>([]);
  protected branchId = signal('');
  protected showBranch = computed(() => this.cfg?.branch === 'pick' && this.branches().length > 1);
  private lists: Record<string, any[]> = {};
  protected refsBusy = signal(false);
  protected refsErr = signal('');
  protected busy = signal(false);
  protected msg = signal('');
  protected fails = signal<string[]>([]);
  protected total = signal(0);
  protected done = signal(0);
  protected added = signal(0);
  protected head = csvHeader;

  constructor() {
    if (!this.fields.length) return;
    if (this.auth.user()?.role === 'SCHOOL_ADMIN') {
      this.api.get('/branches').then((r) => {
        const b = (r.data.items || []).filter((x: any) => x.isActive !== false);
        this.branches.set(b);
        this.branchId.set((b.find((x: any) => x.isMain) || b[0])?._id || '');
      }).catch(() => {});
    }
    this.loadRefs();
  }

  private async loadRefs() {
    const keys = refKeys(this.key);
    if (this.att) {
      // people for this attendance type (active students / all staff), like the website
      this.refsBusy.set(true);
      try {
        const path = this.key === 'student-attendance' ? '/school/students' : '/school/teachers';
        for (let page = 1; page <= 50; page++) {
          const d = (await this.api.get(path, { limit: 100, page, ...(this.key === 'student-attendance' ? { status: 'ACTIVE' } : {}) })).data;
          this.people.push(...(d.items || []));
          if (page >= (d.pagination?.pages || 1)) break;
        }
      } catch (e: any) { this.refsErr.set(e?.message || 'Network error'); this.refsBusy.set(false); return; }
    }
    if (!keys.length) return;
    this.refsBusy.set(true); this.refsErr.set('');
    try {
      const entries = await Promise.all(keys.map(async (k) => {
        const s = BULK_REFS[k], out: any[] = [];
        for (let page = 1; page <= 50; page++) {
          const d = (await this.api.get(s.path, { ...(s.query || {}), limit: 100, page })).data;
          out.push(...(d.items || []));
          if (page >= (d.pagination?.pages || 1)) break;
        }
        return [k, out] as const;
      }));
      this.lists = Object.fromEntries(entries);
    } catch (e: any) { this.refsErr.set(e?.message || 'Network error'); }
    finally { this.refsBusy.set(false); }
  }

  async sample() {
    try {
      const name = await this.files.saveBlob(new Blob([sampleCsv(this.key)], { type: 'text/csv;charset=utf-8' }), `${this.key}-sample.csv`, 'Sample CSV');
      this.ui.toast(`Saved ${name}`, 'success');
    } catch (e) { this.ui.error(e); }
  }

  async pick(ev: Event) {
    const inp = ev.target as HTMLInputElement, file = inp.files?.[0]; inp.value = '';
    if (!file) return;
    this.busy.set(true); this.msg.set(''); this.fails.set([]); this.total.set(0); this.done.set(0); this.added.set(0);
    try {
      const rows = parseCsv(await file.text(), this.fields);
      if (!rows.length) throw new Error('Add at least one data row below the CSV headers.');
      if (rows.length > 500) throw new Error('Upload up to 500 records at a time.');
      const prepared = rows.map(({ line, values }) => {
        const body: any = {};
        for (const f of this.fields) {
          let v: any;
          try { v = parseField(values[f[0]], f, this.lists); } catch (e: any) { throw new Error(`Row ${line}: ${e.message}`); }
          if (v !== undefined) body[f[0]] = v;
        }
        const missing = this.fields.find((f) => f[4] === '*' && (body[f[0]] === undefined || body[f[0]] === '' || (Array.isArray(body[f[0]]) && !body[f[0]].length)));
        if (missing) throw new Error(`Row ${line}: ${missing[1]} is required.`);
        const bad = validateRow(this.key, body);
        if (bad) throw new Error(`Row ${line}: ${bad}`);
        const payload = toBody(this.key, { ...body });
        if (this.cfg.branch === 'pick' && this.branches().length) {
          if (!this.branchId()) throw new Error('Choose a branch before importing.');
          payload.branchId = this.branchId();
        }
        return { line, payload };
      });
      const ask = confirmText(this.key, prepared);
      if (ask && !(await this.ui.confirm(this.att ? 'Replace attendance sheets' : 'Confirm bulk import', ask, this.att ? 'Import attendance' : 'Continue'))) { this.msg.set('Import was cancelled.'); return; }
      if (this.att) {
        prepared.forEach((r) => delete r.payload.branchId);
        const { failures, groups } = groupAttendance(this.key, prepared, this.people, this.lists['classes'] || [], this.branchId());
        if (failures.length) { this.fails.set(failures); this.msg.set('Import finished: 0 added, ' + failures.length + ' failed.'); return; }
        this.total.set(groups.length);
        const errs: string[] = [];
        for (const g of groups) {
          try {
            await this.api.post('/school/attendance/mark', { type: g.type, date: g.date, classId: g.classId || undefined, branchId: g.branchId || undefined, records: g.rows.map((x) => x.value) });
            this.added.update((n) => n + g.rows.length);
          } catch (e: any) { errs.push(...g.rows.map((x) => `Row ${x.line}: ${e?.message || 'Failed'}`)); }
          this.done.update((n) => n + 1);
        }
        this.fails.set(errs);
        this.msg.set(`Import finished: ${this.added()} added, ${errs.length} failed.`);
        if (this.added()) this.ui.toast('Attendance CSV imported.', 'success');
        return;
      }
      this.total.set(prepared.length);
      const errs: string[] = [];
      for (const r of prepared) {
        try { await this.api.post(this.cfg.post, r.payload); this.added.update((n) => n + 1); }
        catch (e: any) { errs.push(`Row ${r.line}: ${e?.message || 'Failed'}`); }
        this.done.update((n) => n + 1);
        this.msg.set(`Imported ${this.added()} of ${prepared.length} records…`);
      }
      this.fails.set(errs);
      this.msg.set(`Import finished: ${this.added()} added, ${errs.length} failed.`);
      if (this.added()) this.ui.toast(`${this.added()} ${this.mod?.title?.toLowerCase() || 'records'} added`, 'success');
    } catch (e: any) {
      this.fails.set([e?.message || 'Could not read the file.']);
      this.msg.set('Import was not started.');
    } finally { this.busy.set(false); }
  }
}
