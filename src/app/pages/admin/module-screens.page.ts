import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar, NavController } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

const TYPES: [string, string][] = [['text', 'Text'], ['number', 'Number'], ['date', 'Date'], ['textarea', 'Textarea'], ['select', 'Select'], ['checkbox', 'Checkbox'], ['radio', 'Radio']];
const keyOf = (label: string) => label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
const normName = (n: string) => { const x = n.trim().toLowerCase().replace(/[^a-z0-9]/g, ''); return x.endsWith('ies') ? `${x.slice(0, -3)}y` : x.endsWith('s') && !x.endsWith('ss') ? x.slice(0, -1) : x; };
const move = <T,>(list: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= list.length) return list; const n = [...list]; [n[i], n[j]] = [n[j], n[i]]; return n; };
const blankField = () => ({ key: '', label: '', type: 'text', required: false, placeholder: '', options: [] as { label: string; value: string }[], min: '', max: '', rows: 4 });

/** Super Admin: screens of one module and the fields of each screen (website: Module master → Manage screens). */
@Component({
  selector: 'app-module-screens',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/admin/modules" text="" /></ion-buttons><ion-title>Screens · {{ mod()?.name }}</ion-title>
        <ion-buttons slot="end"><button class="hsave" [disabled]="busy()" (click)="save()">Save</button></ion-buttons></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        <p class="hint">Active screens appear in the school menu. Their fields show as an entry form when the screen is opened.</p>

        <section class="tq-card box">
          <b class="h">Add a screen</b>
          <div class="row2">
            <input placeholder="Screen name" maxlength="80" [value]="sName()" (input)="setName($any($event.target).value)" />
            <input placeholder="KEY" maxlength="60" [value]="sKey()" (input)="sKey.set($any($event.target).value.toUpperCase()); sKeyEdited = true" />
          </div>
          <button class="btn alt" (click)="addScreen()"><ion-icon name="add" /> Add screen</button>
        </section>

        @for (s of screens(); track s.key; let i = $index) {
          <section class="tq-card box scr" [class.sel]="sel() === s.key">
            <div class="sh">
              <input class="nm" [value]="s.name" maxlength="80" (input)="patchScreen(s.key, { name: $any($event.target).value })" aria-label="Screen name" />
              <span [class]="'tq-chip ' + (s.isActive ? 'on' : 'off')">{{ s.isActive ? 'Active' : 'Inactive' }}</span>
            </div>
            <code>{{ s.key }}</code>
            <div class="acts">
              <button (click)="sel.set(sel() === s.key ? '' : s.key)" [class.on]="sel() === s.key"><ion-icon name="list-outline" /> Fields ({{ s.fields?.length || 0 }})</button>
              <button (click)="patchScreen(s.key, { isActive: !s.isActive })">{{ s.isActive ? 'Deactivate' : 'Activate' }}</button>
              <button [disabled]="i === 0" (click)="screens.set(mv(screens(), i, -1))" aria-label="Move screen up"><ion-icon name="arrow-up" /></button>
              <button [disabled]="i === screens().length - 1" (click)="screens.set(mv(screens(), i, 1))" aria-label="Move screen down"><ion-icon name="arrow-down" /></button>
              <button class="del" (click)="removeScreen(i)" aria-label="Remove screen"><ion-icon name="trash-outline" /></button>
            </div>

            @if (sel() === s.key) {
              <div class="fields">
                @for (f of s.fields || []; track $index; let j = $index) {
                  <div class="fld">
                    <div class="fh"><b>{{ f.label }}</b><small>{{ f.key }} · {{ typeName(f.type) }}{{ f.required ? ' · required' : '' }}</small></div>
                    <div class="mini">
                      <button [disabled]="j === 0" (click)="setFields(s.key, mv(s.fields, j, -1))" aria-label="Move field up"><ion-icon name="arrow-up" /></button>
                      <button [disabled]="j === s.fields.length - 1" (click)="setFields(s.key, mv(s.fields, j, 1))" aria-label="Move field down"><ion-icon name="arrow-down" /></button>
                      <button (click)="editField(s.key, j)" aria-label="Edit field"><ion-icon name="create-outline" /></button>
                      <button class="del" (click)="delField(s.key, j)" aria-label="Delete field"><ion-icon name="close" /></button>
                    </div>
                  </div>
                } @empty { <div class="empty">No fields configured for this screen.</div> }

                <div class="add">
                  <b class="h">{{ editIdx() >= 0 ? 'Edit field' : 'Add a field' }}</b>
                  <input placeholder="Field label (e.g. Admission number)" maxlength="80" [value]="draft().label" (input)="setLabel($any($event.target).value)" />
                  <input placeholder="FIELD_NAME" maxlength="50" [value]="draft().key" (input)="d({ key: $any($event.target).value.toUpperCase() })" />
                  <select [value]="draft().type" (change)="d({ type: $any($event.target).value })">@for (t of types; track t[0]) { <option [value]="t[0]" [selected]="t[0] === draft().type">{{ t[1] }}</option> }</select>
                  <input placeholder="Placeholder (optional)" maxlength="120" [value]="draft().placeholder" (input)="d({ placeholder: $any($event.target).value })" />
                  @if (draft().type === 'number') {
                    <div class="row2"><input type="number" placeholder="Minimum" [value]="draft().min" (input)="d({ min: $any($event.target).value })" /><input type="number" placeholder="Maximum" [value]="draft().max" (input)="d({ max: $any($event.target).value })" /></div>
                  }
                  @if (draft().type === 'textarea') { <input type="number" min="2" max="12" placeholder="Rows" [value]="draft().rows" (input)="d({ rows: +$any($event.target).value })" /> }
                  @if (draft().type === 'select' || draft().type === 'radio') {
                    <div class="opts"><small>Options</small>
                      @for (o of draft().options; track $index; let k = $index) {
                        <div class="row3"><input placeholder="Label" [value]="o.label" (input)="opt(k, { label: $any($event.target).value })" /><input placeholder="Value" [value]="o.value" (input)="opt(k, { value: $any($event.target).value })" />
                          <button (click)="delOpt(k)" aria-label="Remove option"><ion-icon name="close" /></button></div>
                      }
                      <button class="btn alt sm" (click)="d({ options: [...draft().options, { label: '', value: '' }] })"><ion-icon name="add" /> Add option</button>
                    </div>
                  }
                  <label class="ck"><input type="checkbox" [checked]="draft().required" (change)="d({ required: $any($event.target).checked })" /> Required</label>
                  <div class="row2">
                    @if (editIdx() >= 0) { <button class="btn alt" (click)="cancelEdit()">Cancel</button> }
                    <button class="btn go" (click)="saveField(s.key)"><ion-icon [name]="editIdx() >= 0 ? 'checkmark' : 'add'" /> {{ editIdx() >= 0 ? 'Update field' : 'Add field' }}</button>
                  </div>
                </div>
              </div>
            }
          </section>
        } @empty { <div class="tq-card tq-empty">No screens added yet.</div> }
        <button class="btn go big savebtn" [disabled]="busy()" (click)="save()">@if (busy()) { <ion-spinner name="crescent" /> } @else { <ion-icon name="save-outline" /> } Save screens</button>
      </div>
    </ion-content>
  `,
  styles: `
    .hint { color: #64748b; font-size: 13.5px; margin: 4px 2px 12px; }
    .box { padding: 14px; margin-bottom: 10px; display: grid; gap: 8px; animation: fxUp .35s var(--ease-out) both; }
    .h { font-size: 14px; }
    input, select { width: 100%; height: 44px; border: 1px solid #e2e8f0; border-radius: 12px; background: #f8fafc; padding: 0 12px; font: inherit; font-size: 14.5px; }
    .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .row3 { display: grid; grid-template-columns: 1fr 1fr 40px; gap: 6px; margin-bottom: 6px; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 44px; border-radius: 12px; border: 0; font: inherit; font-weight: 800; font-size: 14px; }
    .btn.alt { background: #eef3ff; color: var(--tq-blue); } .btn.go { color: #fff; background: var(--tq-gradient); } .btn.sm { height: 36px; }
    .scr.sel { box-shadow: 0 0 0 2px var(--tq-blue), 0 10px 24px rgba(15,23,42,.08); }
    .sh { display: flex; gap: 8px; align-items: center; } .nm { font-weight: 700; } code { font-size: 12px; color: #64748b; }
    .acts { display: flex; gap: 6px; flex-wrap: wrap; }
    .acts button, .mini button, .row3 button { display: inline-flex; align-items: center; gap: 4px; height: 34px; padding: 0 10px; border-radius: 10px; border: 0; background: #f1f5f9; font: inherit; font-size: 12.5px; font-weight: 700; color: #0f172a; }
    .acts button.on { background: var(--tq-blue); color: #fff; } .del { color: #b91c1c !important; background: #fee2e2 !important; } button:disabled { opacity: .4; }
    .fields { border-top: 1px solid #f1f5f9; padding-top: 10px; display: grid; gap: 8px; animation: fxUp .3s var(--ease-out) both; }
    .fld { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px; background: #f8fafc; }
    .fh { flex: 1; display: grid; min-width: 0; } .fh small { color: #64748b; font-size: 12px; } .mini { display: flex; gap: 4px; }
    .empty { color: #64748b; font-size: 13px; }
    .add { display: grid; gap: 8px; padding: 12px; border: 1px dashed #cbd5e1; border-radius: 14px; }
    .opts { display: grid; gap: 4px; } .opts small { color: #475569; font-weight: 600; }
    .ck { display: flex; gap: 8px; align-items: center; font-weight: 600; font-size: 14px; } .ck input { width: 20px; height: 20px; }
    .foot { background: #fff; padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); box-shadow: 0 -8px 24px rgba(15,23,42,.06); }
    .savebtn { margin: 6px 0 90px; } .hsave { border: 0; background: rgba(255,255,255,.2); color: #fff; font: inherit; font-weight: 800; padding: 8px 14px; border-radius: 10px; margin-right: 8px; }
    .big { width: 100%; height: 50px; font-size: 15px; } ion-spinner { width: 18px; height: 18px; }
  `,
})
export class ModuleScreensPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private nav = inject(NavController);
  private id = inject(ActivatedRoute).snapshot.paramMap.get('id') || '';
  protected mod = signal<any>(null);
  protected screens = signal<any[]>([]);
  protected sel = signal('');
  protected sName = signal('');
  protected sKey = signal('');
  protected sKeyEdited = false;
  protected draft = signal(blankField());
  protected editIdx = signal(-1);
  protected busy = signal(false);
  protected types = TYPES;
  protected mv = move;
  protected typeName = (t: string) => TYPES.find((x) => x[0] === t)?.[1] || t;

  constructor() { this.load(); }
  async load() {
    try {
      const m = ((await this.api.get('/modules')).data.items || []).find((x: any) => x._id === this.id);
      if (!m) { this.ui.toast('Module not found.', 'danger'); return; }
      this.mod.set(m);
      this.screens.set((m.screens || []).map((s: any) => ({ ...s, fields: [...(s.fields || [])] })));
      this.sel.set(m.screens?.[0]?.key || '');
    } catch (e) { this.ui.error(e); }
  }
  setName(v: string) { this.sName.set(v); if (!this.sKeyEdited) this.sKey.set(keyOf(v)); }
  addScreen() {
    const key = this.sKey().trim().toUpperCase(), name = this.sName().trim();
    if (!/^[A-Z][A-Z0-9_]*$/.test(key) || !name) { this.ui.toast('Enter a screen name and a key starting with a letter (letters, numbers and _ only).', 'danger'); return; }
    if (this.screens().some((s) => s.key === key || normName(s.name) === normName(name))) { this.ui.toast('A screen with that key or name already exists in this module.', 'danger'); return; }
    this.screens.update((l) => [...l, { key, name, isActive: true, fields: [] }]);
    this.sel.set(key); this.sName.set(''); this.sKey.set(''); this.sKeyEdited = false;
  }
  patchScreen(key: string, p: any) { this.screens.update((l) => l.map((s) => (s.key === key ? { ...s, ...p } : s))); }
  setFields(key: string, fields: any[]) { this.patchScreen(key, { fields }); this.cancelEdit(); }
  async removeScreen(i: number) {
    const s = this.screens()[i];
    if (!(await this.ui.confirm('Remove screen', `Remove “${s.name}” and its fields? Nothing is saved until you tap Save screens.`, 'Remove'))) return;
    this.screens.update((l) => l.filter((_, x) => x !== i));
    if (this.sel() === s.key) this.sel.set(this.screens()[0]?.key || '');
  }
  d(p: any) { this.draft.update((x) => ({ ...x, ...p, ...(p.type && !['select', 'radio'].includes(p.type) ? { options: [] } : {}) })); }
  setLabel(v: string) { this.draft.update((x) => ({ ...x, label: v, key: this.editIdx() >= 0 || (x.key && x.key !== keyOf(x.label)) ? x.key : keyOf(v) })); }
  opt(k: number, p: any) { this.draft.update((x) => ({ ...x, options: x.options.map((o, i) => (i === k ? { ...o, ...p } : o)) })); }
  editField(sKey: string, j: number) {
    const f = this.screens().find((s) => s.key === sKey)?.fields?.[j];
    if (!f) return;
    this.editIdx.set(j);
    this.draft.set({ ...blankField(), ...f, options: [...(f.options || [])].map((o: any) => ({ ...o })) });
  }
  delField(sKey: string, j: number) { const s = this.screens().find((x) => x.key === sKey); if (s) this.setFields(sKey, s.fields.filter((_: any, x: number) => x !== j)); }
  delOpt(k: number) { this.draft.update((x) => ({ ...x, options: x.options.filter((_, i) => i !== k) })); }
  cancelEdit() { this.editIdx.set(-1); this.draft.set(blankField()); }
  saveField(sKey: string) {
    const s = this.screens().find((x) => x.key === sKey); if (!s) return;
    const f = this.draft(), key = f.key.trim().toUpperCase(), label = f.label.trim();
    if (!/^[A-Z][A-Z0-9_]{0,49}$/.test(key) || !label) { this.ui.toast('Enter a field label and a field name starting with a letter.', 'danger'); return; }
    if ((s.fields || []).some((x: any, i: number) => x.key === key && i !== this.editIdx())) { this.ui.toast('That field name already exists in this screen.', 'danger'); return; }
    if (['select', 'radio'].includes(f.type) && !f.options.filter((o) => o.label.trim() && o.value.trim()).length) { this.ui.toast('Add at least one option (label and value) for Select and Radio fields.', 'danger'); return; }
    const field = { ...f, key, label, options: ['select', 'radio'].includes(f.type) ? f.options.filter((o) => o.label.trim() && o.value.trim()) : [] };
    const list = [...(s.fields || [])];
    if (this.editIdx() >= 0) list[this.editIdx()] = field; else list.push(field);
    this.setFields(sKey, list);
  }
  async save() {
    this.busy.set(true);
    try {
      await this.api.put(`/modules/${this.id}/screens`, { screens: this.screens() });
      this.ui.toast(`Screens updated for ${this.mod()?.name}.`, 'success');
      this.nav.navigateBack('/admin/modules');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
