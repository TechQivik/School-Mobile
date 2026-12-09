import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonInput, IonItem, IonList, IonSelect,
  IonSelectOption, IonSpinner, IonTextarea, IonIcon, IonTitle, IonToolbar, NavController,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { Field, REF_SOURCES, RefSource, findModule, singular } from '../../core/modules';

import { FamilyService } from '../../core/family.service';

@Component({
  selector: 'app-module-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonList, IonItem, IonInput, IonTextarea,
    IonSelect, IonSelectOption, IonCheckbox, IonButton, IonSpinner, IonIcon],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button [defaultHref]="'/m/' + mod?.key" text="" /></ion-buttons>
        <ion-title>{{ editId ? 'Edit' : 'New' }} {{ one }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (mod) {
        <form class="tq-page" (ngSubmit)="save()">
          <div class="intro">
            <div class="ico"><ion-icon [name]="mod.icon" /></div>
            <div><h2>{{ editId ? 'Edit' : 'Add' }} {{ one }}</h2><p>{{ loadingItem() ? 'Loading…' : 'Fields marked * are required.' }}</p></div>
          </div>
          <div class="tq-card tq-pad">
          @if (isAdmin && !editId && branches().length > 1) {
            <ion-select class="tq-input" fill="outline" label="Branch" labelPlacement="floating" interface="action-sheet" [(ngModel)]="branchId" name="branchId">
              @for (b of branches(); track b._id) { <ion-select-option [value]="b._id">{{ b.name }}</ion-select-option> }
            </ion-select>
          }
          @if (parentLeave) {
            @if (family.loaded() && !family.children().length) {
              <div class="warn"><ion-icon name="alert-circle-outline" /> Your account isn’t linked to a child yet. Please ask the school office to link it.</div>
            } @else {
              <ion-select class="tq-input" fill="outline" label="Child *" labelPlacement="floating" interface="action-sheet" placeholder="Choose your child"
                [(ngModel)]="childId" name="childId">
                @for (c of family.children(); track c._id) { <ion-select-option [value]="c._id">{{ c.name }}{{ c.className ? ' · ' + c.className : '' }}</ion-select-option> }
              </ion-select>
            }
          }
          @for (f of fields; track f.key) {
            @switch (f.type) {
              @case ('ref') {
                @if (refs()[f.ref!] === undefined) {
                  <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" disabled placeholder="Loading…" />
                } @else if (refs()[f.ref!]!.length) {
                  <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                    [(ngModel)]="model[f.key]" [name]="f.key">
                    @for (o of refs()[f.ref!]; track o._id) { <ion-select-option [value]="o._id">{{ refLabel(f, o) }}</ion-select-option> }
                  </ion-select>
                } @else {
                  <div class="warn small"><ion-icon name="alert-circle-outline" /><span><b>{{ f.label }}{{ f.required ? ' *' : '' }}:</b> {{ refEmpty(f) }}</span></div>
                }
              }
              @case ('lines') {
                <div class="lines">
                  <div class="lh"><b>{{ f.label }}</b><span>{{ (model[f.key] || []).length }} row(s)</span></div>
                  @for (row of model[f.key] || []; track $index; let ri = $index) {
                    <div class="row">
                      <div class="rh"><span>#{{ ri + 1 }}</span><ion-button fill="clear" size="small" color="danger" (click)="removeRow(f, ri)" [attr.aria-label]="'Remove row ' + (ri + 1)"><ion-icon slot="icon-only" name="trash-outline" /></ion-button></div>
                      @for (c of f.sub; track c.key) {
                        @if (c.type === 'ref') {
                          <ion-select class="tq-input" fill="outline" [label]="c.label + (c.required ? ' *' : '')" labelPlacement="floating" interface="action-sheet" placeholder="Choose"
                            [(ngModel)]="row[c.key]" [name]="f.key + ri + c.key">
                            @for (o of refs()[c.ref!] || []; track o._id) { <ion-select-option [value]="o._id">{{ refLabel(c, o) }}</ion-select-option> }
                          </ion-select>
                        } @else {
                          <ion-input class="tq-input" fill="outline" [label]="c.label + (c.required ? ' *' : '')" labelPlacement="stacked"
                            [type]="c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text'" [inputmode]="c.type === 'number' ? 'decimal' : 'text'"
                            [(ngModel)]="row[c.key]" [name]="f.key + ri + c.key" />
                        }
                      }
                    </div>
                  }
                  <ion-button fill="outline" size="small" class="addrow" (click)="addRow(f)"><ion-icon slot="start" name="add-outline" />Add row</ion-button>
                </div>
              }
              @case ('select') {
                <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" interface="action-sheet"
                  [(ngModel)]="model[f.key]" [name]="f.key">
                  @for (o of f.options; track o) { <ion-select-option [value]="o">{{ o }}</ion-select-option> }
                </ion-select>
              }
              @case ('textarea') {
                <ion-textarea class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" [autoGrow]="true" rows="3"
                  [(ngModel)]="model[f.key]" [name]="f.key" />
              }
              @case ('checkbox') {
                <ion-list><ion-item lines="none"><ion-checkbox [(ngModel)]="model[f.key]" [name]="f.key">{{ f.label }}</ion-checkbox></ion-item></ion-list>
              }
              @default {
                <ion-input class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="stacked"
                  [type]="f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'"
                  [inputmode]="f.type === 'number' ? 'decimal' : 'text'" [(ngModel)]="model[f.key]" [name]="f.key" />
              }
            }
          }
          </div>
          <ion-button expand="block" type="submit" [disabled]="busy()" class="submit tq-btn tq-btn-gradient">
            @if (busy()) { <ion-spinner name="crescent" /> } @else { Save }
          </ion-button>
        </form>
      }
    </ion-content>
  `,
  styles: `
    .intro { display: flex; gap: 12px; align-items: center; margin: 4px 2px 14px; }
    .intro .ico { width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 22px; background: #eef3ff; color: var(--tq-blue); }
    .intro h2 { margin: 0; font-size: 18px; font-weight: 750; letter-spacing: -0.3px; }
    .intro p { margin: 2px 0 0; font-size: 13px; color: var(--tq-muted); }
    .tq-card ion-input:last-child, .tq-card ion-textarea:last-child, .tq-card ion-select:last-child { margin-bottom: 0; }
    .submit { margin-top: 16px; }
    .warn { display: flex; gap: 10px; align-items: flex-start; padding: 12px; margin-bottom: 14px; border-radius: 12px; background: #fff8eb; color: #92400e; font-size: 13.5px; }
    .warn ion-icon { font-size: 20px; flex: 0 0 20px; }
    .warn.small { font-size: 13px; }
    .lines { margin: 4px 0 14px; padding: 12px; border: 1px dashed #cbd5e1; border-radius: 14px; background: #f8fafc; }
    .lh { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; font-size: 14px; }
    .lh span { font-size: 12px; color: var(--tq-muted); }
    .row { background: #fff; border: 1px solid var(--tq-border); border-radius: 12px; padding: 6px 10px 2px; margin-bottom: 10px; }
    .rh { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 700; color: var(--tq-muted); }
    .addrow { --border-radius: 10px; }
  `,
})
export class ModuleFormPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private nav = inject(NavController);
  private route = inject(ActivatedRoute);
  protected mod = findModule(this.route.snapshot.paramMap.get('key'));
  /** Set when editing an existing record (route m/:key/:id/edit). */
  protected editId = this.route.snapshot.paramMap.get('id');
  protected loadingItem = signal(!!this.editId);
  protected isAdmin = this.auth.user()?.role === 'SCHOOL_ADMIN';
  protected model: Record<string, any> = {};
  protected branches = signal<any[]>([]);
  protected branchId = this.auth.user()?.branchId || '';
  protected busy = signal(false);
  protected one = singular(this.mod);
  protected family = inject(FamilyService);
  /** Parents applying for leave pick their child; the applicant fields are filled in for them. */
  protected parentLeave = this.mod?.key === 'leaves' && this.auth.user()?.role === 'PARENT';
  protected fields: Field[] = (this.editId && this.mod?.editFields ? this.mod.editFields : this.mod?.fields || [])
    .filter((f) => !(this.parentLeave && (f.key === 'applicantType' || f.key === 'applicantId')));
  protected childId = '';
  protected refs = signal<Partial<Record<RefSource, any[]>>>({});
  protected refLabel = (f: Field, o: any) => REF_SOURCES[f.ref!].label(o);
  protected refEmpty = (f: Field) => REF_SOURCES[f.ref!].empty;

  constructor() {
    // Load every pick-list this form needs (shown instantly from cache when available).
    const refFields = this.fields.flatMap((f) => (f.type === 'lines' ? f.sub || [] : [f])).filter((f) => f.type === 'ref');
    for (const src of new Set(refFields.map((f) => f.ref!))) {
      const q = { limit: 100 };
      const cached = this.api.peek(REF_SOURCES[src].path, q);
      if (cached) this.refs.update((r) => ({ ...r, [src]: cached.data.items }));
      this.api.get(REF_SOURCES[src].path, q).then((r) => this.refs.update((x) => ({ ...x, [src]: r.data.items || [] }))).catch(() => this.refs.update((x) => ({ ...x, [src]: x[src] || [] })));
    }
    if (this.parentLeave) {
      this.family.load().then((kids) => {
        if (kids.length === 1) this.childId = kids[0]._id;
      });
    }
    if (this.isAdmin) {
      this.api.get('/branches').then((r) => {
        this.branches.set(r.data.items || []);
        if (!this.branchId && r.data.items?.length) this.branchId = r.data.items[0]._id;
      }).catch(() => {});
    }
    for (const f of this.fields) if (f.type === 'checkbox') this.model[f.key] = false;
    for (const f of this.fields) if (f.type === 'lines') this.model[f.key] = [];
    if (this.editId) this.loadItem();
  }

  /** Edit: fill the form from the saved record (dates as YYYY-MM-DD for the date inputs). */
  private async loadItem() {
    try {
      const r = await this.api.get(`/school/${this.mod!.path}/${this.editId}`);
      const it = r.data.item || {};
      const val = (f: Field, v: any) => (v === null || v === undefined ? (f.type === 'checkbox' ? false : '') : f.type === 'date' && typeof v === 'string' ? v.slice(0, 10) : f.type === 'ref' && typeof v === 'object' ? v._id : v);
      for (const f of this.fields) {
        if (f.type === 'lines') this.model[f.key] = (it[f.key] || []).map((row: any) => Object.fromEntries((f.sub || []).map((c) => [c.key, val(c, row[c.key])])));
        else this.model[f.key] = val(f, it[f.key]);
      }
      this.model = { ...this.model };
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loadingItem.set(false);
    }
  }

  addRow(f: Field) {
    this.model[f.key] = [...(this.model[f.key] || []), {}];
  }
  removeRow(f: Field, i: number) {
    this.model[f.key] = (this.model[f.key] || []).filter((_: any, j: number) => j !== i);
  }

  async save() {
    if (!this.mod) return;
    if (this.parentLeave && !this.childId) return this.ui.toast('Please choose your child', 'danger');
    const missing = this.fields.find((f) => f.required && (this.model[f.key] === undefined || this.model[f.key] === ''));
    if (missing) return this.ui.toast(`${missing.label} is required`, 'danger');
    for (const f of this.fields.filter((x) => x.type === 'lines')) {
      for (const [i, row] of (this.model[f.key] || []).entries()) {
        const miss = (f.sub || []).find((c) => c.required && (row[c.key] === undefined || row[c.key] === ''));
        if (miss) return this.ui.toast(`${f.label} row ${i + 1}: ${miss.label} is required`, 'danger');
      }
    }

    const body: Record<string, any> = {};
    if (this.parentLeave) Object.assign(body, { applicantType: 'STUDENT', applicantId: this.childId });
    for (const f of this.fields) {
      const v = this.model[f.key];
      if (f.type === 'lines') {
        body[f.key] = (v || []).map((row: any) =>
          Object.fromEntries((f.sub || []).filter((c) => row[c.key] !== undefined && row[c.key] !== '').map((c) => [c.key, c.type === 'number' ? Number(row[c.key]) : row[c.key]])));
        continue;
      }
      if (v === undefined || v === '') {
        if (this.editId && f.type !== 'checkbox') body[f.key] = null; // clearing a field while editing
        continue;
      }
      body[f.key] = f.type === 'number' ? Number(v) : v;
    }
    if (this.isAdmin && !this.editId) body['branchId'] = this.branchId;

    this.busy.set(true);
    try {
      if (this.editId) await this.api.patch(`/school/${this.mod.path}/${this.editId}`, body);
      else await this.api.post(`/school/${this.mod.path}`, body);
      await this.ui.toast('Saved', 'success');
      this.nav.back();
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }
}
