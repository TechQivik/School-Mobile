import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

/** Super Admin: Module master – create modules, rename, switch on/off, delete, and manage their screens (same as the website). */
@Component({
  selector: 'app-modules-master',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonFab, IonFabButton, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Module master</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <p class="hint">Create modules, then manage their screens. Add active modules to a plan and school subscription before setting their User roles access.</p>
        @if (loading()) { <div class="tq-empty"><ion-spinner /></div> }
        @for (m of items(); track m._id; let i = $index) {
          <section class="mod tq-card" [style.animation-delay]="(i < 12 ? i * 30 : 0) + 'ms'">
            <div class="top">
              <span class="ic"><ion-icon name="cube-outline" /></span>
              <span class="grow"><b>{{ m.name }}</b><code>{{ m.key }}</code></span>
              <span [class]="'tq-chip ' + (m.isActive ? 'on' : 'off')">{{ m.isActive ? 'Active' : 'Inactive' }}</span>
            </div>
            <div class="meta">{{ activeScreens(m) }} active screen(s)</div>
            <div class="acts">
              <button (click)="edit(m)"><ion-icon name="create-outline" /> Edit</button>
              <a [routerLink]="['/admin/modules', m._id]"><ion-icon name="apps-outline" /> Screens</a>
              <button (click)="toggle(m)"><ion-icon [name]="m.isActive ? 'pause-circle-outline' : 'play-circle-outline'" /> {{ m.isActive ? 'Deactivate' : 'Activate' }}</button>
              <button class="del" (click)="remove(m)" aria-label="Delete module"><ion-icon name="trash-outline" /></button>
            </div>
          </section>
        } @empty { @if (!loading()) { <div class="tq-card tq-empty">No modules found.</div> } }
      </div>
      <ion-fab slot="fixed" vertical="bottom" horizontal="end"><ion-fab-button (click)="create()" aria-label="Create module"><ion-icon name="add" /></ion-fab-button></ion-fab>
    </ion-content>
  `,
  styles: `
    .hint { color: #64748b; font-size: 13.5px; margin: 4px 2px 12px; }
    .mod { padding: 14px; margin-bottom: 10px; animation: fxUp .4s var(--ease-out) both; }
    .top { display: flex; align-items: center; gap: 10px; }
    .ic { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; color: #fff; font-size: 20px; background: var(--tq-gradient); flex: none; }
    .grow { flex: 1; display: grid; min-width: 0; } .grow b { font-size: 15.5px; } code { font-size: 12px; color: #64748b; }
    .meta { font-size: 12.5px; color: #64748b; margin: 8px 0; }
    .acts { display: flex; gap: 6px; flex-wrap: wrap; }
    .acts button, .acts a { display: inline-flex; align-items: center; gap: 5px; height: 36px; padding: 0 12px; border-radius: 10px; border: 0; background: #f1f5f9; color: #0f172a; font: inherit; font-size: 13px; font-weight: 700; text-decoration: none; }
    .acts .del { color: #b91c1c; background: #fee2e2; margin-left: auto; }
  `,
})
export class ModulesMasterPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected items = signal<any[]>([]);
  protected loading = signal(true);
  protected activeScreens = (m: any) => (m.screens || []).filter((s: any) => s.isActive).length;

  ionViewWillEnter() { this.load(); }
  async load() {
    try { this.items.set((await this.api.get('/modules')).data.items || []); }
    catch (e) { this.ui.error(e); } finally { this.loading.set(false); }
  }
  async create() {
    const v = await this.ui.form('Create module', [{ name: 'name', label: 'Module name' }, { name: 'key', label: 'Module key (e.g. LIBRARY)' }], 'Save module',
      'Start the key with a letter; use only letters, numbers and underscores.');
    if (!v) return;
    const key = String(v['key'] || '').trim().toUpperCase(), name = String(v['name'] || '').trim();
    if (!name || !/^[A-Z][A-Z0-9_]*$/.test(key)) { this.ui.toast('Enter a name and a key that starts with a letter (letters, numbers, _).', 'danger'); return; }
    try { await this.api.post('/modules', { key, name }); this.ui.toast('Module created.', 'success'); this.load(); } catch (e) { this.ui.error(e); }
  }
  async edit(m: any) {
    const v = await this.ui.form('Edit module', [{ name: 'name', label: 'Module name', value: m.name }], 'Save module', `Key: ${m.key} (cannot be changed)`);
    if (!v || !String(v['name'] || '').trim()) return;
    try { await this.api.patch(`/modules/${m._id}`, { name: String(v['name']).trim() }); this.ui.toast('Module updated.', 'success'); this.load(); } catch (e) { this.ui.error(e); }
  }
  async toggle(m: any) {
    try { await this.api.patch(`/modules/${m._id}`, { isActive: !m.isActive }); this.ui.toast(`${m.name} ${m.isActive ? 'deactivated' : 'activated'}.`, 'success'); this.load(); } catch (e) { this.ui.error(e); }
  }
  async remove(m: any) {
    if (!(await this.ui.confirm('Delete module', `Delete ${m.name}? Its saved plan, subscription and role assignments will also be removed.`, 'Delete module'))) return;
    try { await this.api.delete(`/modules/${m._id}`); this.ui.toast('Module deleted.', 'success'); this.load(); } catch (e) { this.ui.error(e); }
  }
}
