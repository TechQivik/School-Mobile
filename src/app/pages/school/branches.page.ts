import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { AuthService } from '../../core/auth.service';
import { initials, tint } from '../../core/format';

/** School Admin: campuses of the school (needs the Multi-branch module to add more). */
@Component({
  selector: 'app-branches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonFab, IonFabButton, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Branches</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().then(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <p class="hint">Your main branch and its sub branches. Sub branches belong to the same school, so they need no separate school account. Tap a branch to edit it or add a sub branch.</p>
        @if (loading()) { <div class="tq-empty"><ion-spinner /></div> }
        @for (b of tree(); track b._id) {
          <button class="row tq-card" [class.sub]="!!b.parentBranchId" (click)="open(b)">
            <span class="tq-avatar" [style.background]="tone(b.name).bg" [style.color]="tone(b.name).fg">{{ ini(b.name) }}</span>
            <span class="grow"><b>{{ b.name }}</b><small>{{ b.code }}{{ b.parentBranchId ? ' · sub branch of ' + nameOf(b.parentBranchId) : subsOf(b._id).length ? ' · ' + subsOf(b._id).length + ' sub branch(es)' : '' }}{{ b.incharge ? ' · ' + b.incharge : '' }}{{ b.city ? ' · ' + b.city : '' }}</small></span>
            @if (!b.parentBranchId) { <span class="tq-chip">Main</span> }
            <span [class]="'tq-chip ' + (b.isActive === false ? 'off' : 'on')">{{ b.isActive === false ? 'Inactive' : 'Active' }}</span>
          </button>
        }
      </div>
      @if (may('create')) {
        <ion-fab slot="fixed" vertical="bottom" horizontal="end">
          <ion-fab-button (click)="add()" aria-label="Add sub branch"><ion-icon name="add-outline" /></ion-fab-button>
        </ion-fab>
      }
    </ion-content>
  `,
  styles: `
    .row.sub { margin-left: 22px; background: #fafcff; }
    .hint { font-size: 13.5px; color: var(--tq-muted); margin: 0 2px 12px; }
    .row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 10px; text-align: left; font: inherit; color: var(--tq-text); }
    .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .grow small { font-size: 12.5px; color: var(--tq-muted); }
    .tq-chip.on { background: #e8f8ee; color: #15803d; } .tq-chip.off { background: #f1f5f9; color: #64748b; }
  `,
})
export class BranchesPage {
  private auth = inject(AuthService);
  /** View / create / edit / delete for Branches (the Super Admin can narrow these for the School Admin). */
  protected may(a: string) { const p = this.auth.permissions()?.['MULTI_BRANCH']; return !Array.isArray(p) || p.includes(a); }
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected items = signal<any[]>([]);
  protected loading = signal(true);
  protected ini = initials;
  protected tone = tint;

  ionViewWillEnter() {
    this.load();
  }
  async load() {
    try {
      this.items.set((await this.api.get('/branches')).data.items || []);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  /** Main branches first, each followed by its sub branches (same as the website). */
  protected mains = computed(() => this.items().filter((b) => !b.parentBranchId).sort((a, b) => (Number(!!b.isMain) - Number(!!a.isMain)) || String(a.name).localeCompare(String(b.name))));
  protected subsOf = (id: string) => this.items().filter((b) => String(b.parentBranchId) === String(id));
  protected tree = computed(() => this.mains().flatMap((m) => [m, ...this.subsOf(m._id)]));
  protected nameOf = (id: string) => this.items().find((b) => String(b._id) === String(id))?.name || '—';

  async add(parent?: any) {
    let main = parent;
    if (!main) {
      const mains = this.mains();
      main = mains.length === 1 ? mains[0] : await this.ui.choose('Add a sub branch under which main branch?', mains.map((m) => ({ text: m.name, value: m })));
      if (!main) return;
    }
    const v = await this.ui.form('Add sub branch', [
      { name: 'name', label: 'Sub branch name *' }, { name: 'code', label: 'Branch code *' }, { name: 'incharge', label: 'In-charge (principal / coordinator)' },
      { name: 'phone', label: 'Phone' }, { name: 'city', label: 'City' }, { name: 'address', label: 'Address' },
    ], 'Create', `Created inside your school, under ${main.name}.`);
    if (!v) return;
    if (!v['name'] || !v['code']) return this.ui.toast('Branch name and code are required', 'danger');
    try {
      await this.api.post('/school/branches', { ...v, parentBranchId: main._id });
      await this.ui.toast('Sub branch created under its main branch', 'success');
      this.load();
    } catch (e) {
      this.ui.error(e);
    }
  }

  async open(b: any) {
    const opts: { text: string; value: string; role?: 'destructive' }[] = [];
    if (this.may('edit')) opts.push({ text: 'Edit', value: 'edit' });
    if (!b.parentBranchId && this.may('create')) opts.push({ text: 'Add sub branch', value: 'sub' });
    if (!b.isMain && this.may('edit')) opts.push({ text: b.isActive === false ? 'Activate' : 'Deactivate', value: 'toggle' });
    if (!b.isMain && this.may('delete')) opts.push({ text: 'Delete', value: 'delete', role: 'destructive' });
    if (!opts.length) return;
    const a = await this.ui.choose(b.name, opts);
    if (a === 'sub') return this.add(b);
    try {
      if (a === 'edit') {
        const v = await this.ui.form(`Edit ${b.name}`, [{ name: 'name', label: 'Branch name *', value: b.name }, { name: 'incharge', label: 'In-charge', value: b.incharge || '' }, { name: 'phone', label: 'Phone', value: b.phone || '' },
          { name: 'city', label: 'City', value: b.city || '' }, { name: 'address', label: 'Address', value: b.address || '' }], 'Save', `Code ${b.code} cannot be changed.`);
        if (!v) return;
        if (!v['name']) return this.ui.toast('Branch name is required', 'danger');
        await this.api.patch(`/branches/${b._id}`, v);
        await this.ui.toast('Branch updated', 'success');
      } else if (a === 'toggle') {
        await this.api.patch(`/branches/${b._id}`, { isActive: b.isActive === false });
        await this.ui.toast(b.isActive === false ? 'Branch activated' : 'Branch deactivated', 'success');
      } else if (a === 'delete') {
        if (!(await this.ui.confirm(`Delete ${b.name}?`, 'Only possible when the branch has no records.', 'Delete'))) return;
        await this.api.delete(`/branches/${b._id}`);
        await this.ui.toast('Branch deleted', 'success');
      } else return;
      this.load();
    } catch (e) {
      this.ui.error(e);
    }
  }
}
