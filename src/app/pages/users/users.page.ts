import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSearchbar,
  IonSegment, IonSegmentButton, IonSkeletonText, IonTitle, IonToggle, IonToolbar, ModalController, AlertController,
} from '@ionic/angular';
import { StudentPickerComponent } from './student-picker.component';
import { ApiService } from '../../core/api.service';
import { REF_SOURCES } from '../../core/modules';
import { UiService } from '../../core/ui.service';
import { initials, roleLabel, tint } from '../../core/format';
import { FilesService } from '../../core/files.service';

/** School Admin: list and enable/disable the login accounts of teachers, parents and students. */
@Component({
  selector: 'app-users',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSearchbar, IonSegment, IonSegmentButton,
    IonIcon, IonToggle, IonFab, IonFabButton, IonRefresher, IonRefresherContent, IonSkeletonText],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>User logins</ion-title>
      </ion-toolbar>
      <ion-toolbar class="tq-sub">
        <ion-searchbar class="tq-search" placeholder="Search by name or email" [debounce]="200" (ionInput)="q.set(($any($event.target).value || '').toLowerCase())" />
        <div class="seg">
          <div class="export-actions"><button type="button" (click)="exportUsers(true)"><ion-icon name="download-outline" /> Excel</button><button type="button" (click)="exportUsers(false)"><ion-icon name="document-text-outline" /> PDF</button></div>
          <ion-segment class="tq-segment" [value]="role()" (ionChange)="role.set($any($event.detail.value)); load()">
            <ion-segment-button value="TEACHER">Teachers</ion-segment-button>
            <ion-segment-button value="PARENT">Parents</ion-segment-button>
            <ion-segment-button value="STUDENT">Students</ion-segment-button>
            <ion-segment-button value="DRIVER">Drivers</ion-segment-button>
          </ion-segment>
        </div>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (loading()) {
          @for (i of [1, 2, 3]; track i) {
            <div class="row tq-card"><ion-skeleton-text animated class="sk" /><div class="grow"><ion-skeleton-text animated style="width: 55%" /><ion-skeleton-text animated style="width: 75%" /></div></div>
          }
        } @else if (!shown().length) {
          <div class="tq-card tq-empty">
            <div class="ico"><ion-icon name="people-outline" /></div>
            <h3>{{ q() ? 'No matches' : 'No ' + plural() + ' yet' }}</h3>
            <p>{{ q() ? 'Try another search.' : 'Tap + to create a login so they can sign in to the app.' }}</p>
          </div>
        } @else {
          <div class="count">{{ shown().length }} {{ shown().length === 1 ? singular() : plural() }} · {{ activeCount() }} active</div>
          @for (u of shown(); track u._id) {
            <div class="row tq-card" [class.off]="u.isActive === false">
              <div class="tq-avatar" [style.background]="tone(u.name).bg" [style.color]="tone(u.name).fg">{{ ini(u.name) }}</div>
              <button type="button" class="grow info" (click)="openUser(u)">
                <div class="t">{{ u.name }}</div>
                <div class="st">{{ u.email }}{{ u.lastLoginAt ? ' · last sign-in ' + fmtDate(u.lastLoginAt) : '' }}</div>
                @if (role() === 'TEACHER') {
                  <div class="kids" [class.none]="!u.classIds?.length"><ion-icon name="grid-outline" /> {{ u.classIds?.length ? classNames(u) : 'No assigned classes · tap to assign' }}</div>
                } @else {
                  @if (u.children?.length) {
                    <div class="kids"><ion-icon name="people-outline" /> {{ kidNames(u) }}</div>
                  } @else {
                    <div class="kids none"><ion-icon name="alert-circle-outline" /> Not linked to a student · tap to link</div>
                  }
                }
              </button>
              <ion-toggle [checked]="u.isActive !== false" (ionChange)="setActive(u, $event.detail.checked)" [attr.aria-label]="'Login enabled for ' + u.name" />
            </div>
          }
          <p class="hint">Tap a name to edit, reset the password{{ role() === 'TEACHER' ? '' : ', link children' }} or delete the login. Turn the switch off to block a user from signing in.</p>
        }
      </div>

      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button routerLink="/users/new" [queryParams]="{ role: role() }" aria-label="Create login"><ion-icon name="add-outline" /></ion-fab-button>
      </ion-fab>
    </ion-content>
  `,
  styles: `
    .seg { padding: 0 12px 10px; }
    .export-actions { display: flex; gap: 8px; padding: 8px 0 2px; }
    .export-actions button { flex: 1; height: 38px; border: 1.5px solid var(--tq-blue); border-radius: 999px; background: #fff; color: var(--tq-blue); display: flex; align-items: center; justify-content: center; gap: 6px; font: inherit; font-size: 13.5px; font-weight: 700; }
    .count { font-size: 13px; color: var(--tq-muted); font-weight: 600; margin: 2px 4px 10px; }
    .row { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 10px; }
    .row.off { opacity: 0.55; }
    .grow { flex: 1; min-width: 0; }
    .t { font-weight: 650; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .st { font-size: 13px; color: var(--tq-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .info { background: none; border: 0; padding: 0; text-align: left; font: inherit; color: inherit; }
    .kids { display: flex; align-items: center; gap: 5px; margin-top: 6px; font-size: 12.5px; font-weight: 600; color: var(--tq-blue); }
    .kids.none { color: #b45309; }
    .sk { width: 42px; height: 42px; border-radius: 12px; margin: 0; }
    .hint { text-align: center; font-size: 12px; color: #94a3b8; padding-bottom: 70px; }
  `,
})
export class UsersPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private modals = inject(ModalController);
  private alerts = inject(AlertController);
  private files = inject(FilesService);
  protected role = signal<'TEACHER' | 'PARENT' | 'STUDENT' | 'DRIVER'>('TEACHER');
  protected items = signal<any[]>([]);
  protected loading = signal(true);
  protected q = signal('');

  protected async exportUsers(excel: boolean) {
    const headers = ['Name', 'Email', 'Role', 'Classes / linked children', 'Status'];
    const rows = this.shown().map((u: any) => [u.name || '', u.email || '', roleLabel(u.role), u.role === 'TEACHER' ? this.classNames(u) : this.kidNames(u), u.isActive !== false ? 'ACTIVE' : 'INACTIVE']);
    if (excel) {
      const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [headers.map(escape).join(','), ...rows.map(row => row.map(escape).join(','))].join('\n');
      await this.files.saveBlob(new Blob(['\uFEFF' + csv], { type: 'application/vnd.ms-excel;charset=utf-8' }), `user-accounts-${this.role().toLowerCase()}.xls`, 'User accounts');
      return;
    }
    const popup = window.open('', '_blank');
    if (!popup) return this.ui.toast('Allow pop-ups to open the PDF print view.', 'danger');
    const table = `<table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(v => `<td>${String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    popup.document.write(`<html><head><title>User accounts</title><style>@page{margin:12mm}body{font-family:Arial}table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #aaa;padding:5px;text-align:left}th{background:#eef3fa}</style></head><body><h1>User accounts</h1>${table}<script>window.onload=()=>window.print()<\/script></body></html>`);
    popup.document.close();
  }
  protected ini = initials;
  protected tone = tint;

  protected shown = computed(() => {
    const q = this.q();
    return this.items().filter((u) => !q || u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q));
  });
  protected activeCount = computed(() => this.shown().filter((u) => u.isActive !== false).length);
  protected singular = computed(() => roleLabel(this.role()).toLowerCase());
  protected plural = computed(() => this.singular() + 's');

  ionViewWillEnter() {
    this.load();
  }

  async load() {
    this.loading.set(true);
    try {
      // the server pages this list (20 by default): ask for 100 at a time and follow the pages
      const all: any[] = [];
      for (let page = 1; page <= 20; page++) {
        const rp = await this.api.get('/school/users', { role: this.role(), limit: 100, page });
        all.push(...(rp.data.items || []));
        if (!rp.data.pagination || page >= (rp.data.pagination.pages || 1)) break;
      }
      const r = { data: { items: all } };
      this.items.set((r.data.items || []).sort((a: any, b: any) => String(a.name).localeCompare(String(b.name))));
    } catch (e) {
      this.ui.error(e);
      this.items.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  async refresh(ev: CustomEvent) {
    await this.load();
    (ev.target as HTMLIonRefresherElement).complete();
  }

  protected kidNames(u: any) {
    return (u.children || []).map((c: any) => c.name).join(', ');
  }

  protected fmtDate = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

  /** Everything you can do with one login. */
  async openUser(u: any) {
    const opts: { text: string; value: string; role?: 'destructive' }[] = [];
    if (u.role === 'PARENT' || u.role === 'STUDENT') opts.push({ text: u.role === 'PARENT' ? 'Link / change children' : 'Link student record', value: 'children' });
    if (u.role === 'TEACHER') opts.push({ text: 'Assigned classes', value: 'classes' });
    opts.push({ text: 'Edit name & email', value: 'edit' }, { text: 'Reset password', value: 'password' }, { text: 'Delete login', value: 'delete', role: 'destructive' });
    const a = await this.ui.choose(u.name, opts);
    if (a === 'children') return this.editChildren(u);
    if (a === 'classes') return this.editClasses(u);
    try {
      if (a === 'edit') {
        const v = await this.ui.form(`Edit ${u.name}`, [{ name: 'name', label: 'Name *', value: u.name }, { name: 'email', label: 'Email *', type: 'email', value: u.email }]);
        if (!v) return;
        if (!v['name'] || !v['email']) return this.ui.toast('Name and email are required', 'danger');
        const r = await this.api.patch(`/school/users/${u._id}`, { name: v['name'], email: v['email'] });
        this.items.update((list) => list.map((x) => (x._id === u._id ? { ...x, name: r.data.user.name, email: r.data.user.email } : x)));
        await this.ui.toast('Login updated', 'success');
      } else if (a === 'password') {
        const v = await this.ui.form('Reset password', [{ name: 'p', label: 'New password (min 10 characters)', type: 'password' }], 'Reset', `Give the new password to ${u.name}.`);
        if (!v) return;
        if ((v['p'] || '').length < 10) return this.ui.toast('Password must be at least 10 characters', 'danger');
        await this.api.patch(`/school/users/${u._id}`, { newPassword: v['p'] });
        await this.ui.toast('Password changed', 'success');
      } else if (a === 'delete') {
        if (!(await this.ui.confirm(`Delete ${u.name}’s login?`, 'They can no longer sign in. Student / parent records stay, only the login is removed.', 'Delete'))) return;
        await this.api.delete(`/school/users/${u._id}`);
        this.items.update((list) => list.filter((x) => x._id !== u._id));
        await this.ui.toast('Login deleted', 'success');
      }
    } catch (e) {
      this.ui.error(e);
    }
  }

  protected classNames = (u: any) => (u.classIds || []).map((c: any) => `${c.name || ''}${c.section ? (String(c.name).length <= 3 ? '' : ' - ') + c.section : ''}`).join(', ');
  /** Teacher login: the classes they look after (attendance, student leave, feedback), same as the website. */
  async editClasses(u: any) {
    try {
      const classes = (await this.api.get('/school/classes', { limit: 100 })).data.items || [];
      if (!classes.length) return this.ui.toast('No classes yet. Add classes first.', 'danger');
      const have = new Set((u.classIds || []).map((c: any) => String(c._id || c)));
      const a = await this.alerts.create({
        header: `${u.name}: assigned classes`, cssClass: 'tq-form-alert',
        inputs: classes.filter((c: any) => !u.branchId || !c.branchId || String(c.branchId) === String(u.branchId)).map((c: any) => ({ type: 'checkbox' as const, label: REF_SOURCES.classes.label(c), value: c._id, checked: have.has(String(c._id)) })),
        buttons: [{ text: 'Cancel', role: 'cancel' }, { text: 'Save', role: 'confirm' }],
      });
      await a.present();
      const { data, role } = await a.onWillDismiss();
      if (role !== 'confirm') return;
      const r = await this.api.patch(`/school/users/${u._id}`, { classIds: data?.values || [] });
      const ids = (r.data.user.classIds || []).map(String);
      this.items.update((list) => list.map((x) => (x._id === u._id ? { ...x, classIds: classes.filter((c: any) => ids.includes(String(c._id))) } : x)));
      await this.ui.toast('Assigned classes saved', 'success');
    } catch (e) { this.ui.error(e); }
  }

  /** Link or change the children of a parent login (or the student record of a student login). */
  async editChildren(u: any) {
    if (u.role !== 'PARENT' && u.role !== 'STUDENT') return;
    const m = await this.modals.create({
      component: StudentPickerComponent,
      componentProps: { title: u.role === 'PARENT' ? `Children of ${u.name}` : `Student record for ${u.name}`, multiple: u.role === 'PARENT', initial: u.children || [] },
    });
    await m.present();
    const { data, role } = await m.onWillDismiss();
    if (role !== 'confirm') return;
    try {
      const r = await this.api.put(`/school/users/${u._id}/children`, { studentIds: (data || []).map((s: any) => s._id) });
      this.items.update((list) => list.map((x) => (x._id === u._id ? { ...x, children: r.data.children } : x)));
      await this.ui.toast(r.data.children.length ? `Linked: ${r.data.children.map((c: any) => c.name).join(', ')}` : 'All links removed', 'success');
    } catch (e) {
      this.ui.error(e);
    }
  }

  async setActive(u: any, isActive: boolean) {
    try {
      await this.api.patch(`/school/users/${u._id}/active`, { isActive });
      this.items.update((list) => list.map((x) => (x._id === u._id ? { ...x, isActive } : x)));
      await this.ui.toast(isActive ? `${u.name} can sign in` : `${u.name} is blocked from signing in`, 'success');
    } catch (e) {
      this.ui.error(e);
      this.load();
    }
  }
}
