import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonModal, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { WEB_URL } from '../../core/config';
import { openWeb } from '../website/website-shared';

const inr = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const STATUS: Record<string, string> = { LIVE: 'Live', DRAFT: 'Draft', OFFLINE: 'Offline', NOT_STARTED: 'Not started', DISABLED: 'Off' };

/** Super Admin: switch the School Website Builder on/off for each school and set Static / Dynamic, pages, premium and media limits (same as the website: Super Admin → School websites). */
@Component({
  selector: 'app-admin-websites',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSpinner, IonRefresher, IonRefresherContent, IonIcon, IonModal, FormsModule],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>School websites</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().then(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (err()) { <div class="tq-card tq-pad">{{ err() }}</div> }
        @else if (!d()) { <div class="tq-empty"><ion-spinner /></div> }
        @else {
          <div class="kpis">
            <div class="tq-card k"><small>Websites on</small><b>{{ stats().on }}</b></div>
            <div class="tq-card k"><small>Live</small><b>{{ stats().live }}</b></div>
            <div class="tq-card k"><small>Dynamic</small><b>{{ stats().dyn }}</b></div>
            <div class="tq-card k"><small>Yearly charges</small><b>{{ inr(stats().yearly) }}</b></div>
          </div>
          <input class="in" style="margin:12px 0" placeholder="Search school" [ngModel]="q()" (ngModelChange)="q.set($event)" />
          <div class="filters">@for (f of filters; track f[0]) { <button [class.on]="filter() === f[0]" (click)="filter.set(f[0])">{{ f[1] }}</button> }</div>
          @for (s of list(); track s.schoolId) {
            <div class="tq-card tq-pad sc" data-testid="saw-school">
              <div class="row"><div class="grow"><b>{{ s.name }}</b><div class="muted">{{ s.code }} · {{ s.access.enabled ? (s.access.type === 'DYNAMIC' ? 'Dynamic' : 'Static') : 'Website off' }}</div></div><span class="chip" [class]="'chip ' + s.siteStatus">{{ status(s.siteStatus) }}</span></div>
              @if (s.access.enabled) {
                <div class="muted" style="margin-top:6px">{{ s.publishedPages }}/{{ s.pages }} pages published · {{ s.enquiries }} enquiries · {{ inr(s.yearlyCharge) }}/year</div>
              }
              <div class="row" style="margin-top:10px">
                <button class="btn grow" (click)="open(s)" data-testid="saw-configure">Configure</button>
                @if (s.siteStatus === 'LIVE') { <button class="btn ghost" (click)="view(s)">Open site</button> }
              </div>
            </div>
          } @empty { <div class="tq-card tq-pad muted">No schools found.</div> }
          <p class="muted">Templates, components and prices: website portal → Super Admin → School websites.</p>
        }
      </div>
    </ion-content>
    <ion-modal [isOpen]="!!edit()" (didDismiss)="edit.set(null)">
      <ng-template>
        @if (edit(); as e) {
          <div class="sheet" data-testid="saw-sheet">
            <div class="sheet-head"><button class="icon-btn" (click)="edit.set(null)"><ion-icon name="arrow-back-outline" /></button><b class="grow">{{ e.name }}</b></div>
            <div class="sheet-body">
              <label class="chk big"><input type="checkbox" [(ngModel)]="e.enabled" data-testid="saw-enabled" /> Website builder on for this school</label>
              @if (e.enabled) {
                <div class="lbl">Website type</div>
                <div class="seg">
                  <button [class.on]="e.type === 'STATIC'" (click)="e.type = 'STATIC'" data-testid="saw-static"><b>Static</b><small>Fixed pages; school changes text and photos only</small></button>
                  <button [class.on]="e.type === 'DYNAMIC'" (click)="e.type = 'DYNAMIC'" data-testid="saw-dynamic"><b>Dynamic</b><small>Add pages and sections, full builder + AI</small></button>
                </div>
                <div class="two">
                  <label class="lbl">Pages included<input class="in" type="number" min="1" [(ngModel)]="e.maxPages" /></label>
                  <label class="lbl">Extra pages bought<input class="in" type="number" min="0" [(ngModel)]="e.extraPages" /></label>
                </div>
                <label class="lbl">Photo & file storage (MB)<input class="in" type="number" min="10" [(ngModel)]="e.mediaLimitMb" /></label>
                <label class="chk"><input type="checkbox" [(ngModel)]="e.premiumTemplates" /> Premium templates</label>
                <label class="chk"><input type="checkbox" [(ngModel)]="e.premiumComponents" /> Premium section styles and animations</label>
                <label class="lbl">Custom domain (optional, set up by hand)<input class="in" [(ngModel)]="e.customDomain" placeholder="www.school.in" /></label>
                <label class="lbl">Price note (only you see this)<input class="in" [(ngModel)]="e.priceNote" placeholder="e.g. Paid ₹12,000 on 20 Dec" /></label>
              } @else { <p class="muted">When off, the school's website goes offline and the Website menu is hidden for the school.</p> }
            </div>
            <div class="sheet-foot"><button class="btn wide" [disabled]="saving()" (click)="save()" data-testid="saw-save">{{ saving() ? 'Saving…' : 'Save' }}</button></div>
          </div>
        }
      </ng-template>
    </ion-modal>
  `,
  styles: `
    .kpis { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .k { padding: 14px; } .k small { display: block; font-size: 12px; color: var(--tq-muted); } .k b { font-size: 20px; letter-spacing: -0.4px; }
    .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; } .sc { margin-bottom: 10px; }
    .muted { color: #64748b; font-size: 12.5px; }
    .btn { border: 0; border-radius: 12px; height: 40px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; } .btn.ghost { background: #eef2ff; color: #3730a3; } .btn:disabled { opacity: .5; } .wide { width: 100%; }
    .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 3px 9px; background: #f1f5f9; color: #475569; } .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.DRAFT, .chip.NOT_STARTED { background: #fef3c7; color: #b45309; }
    .in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
    .filters { display: flex; gap: 6px; margin-bottom: 12px; overflow-x: auto; } .filters button { border: 1px solid #dbe3f0; background: #fff; border-radius: 999px; padding: 6px 12px; font-weight: 700; color: #475569; white-space: nowrap; } .filters button.on { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; }
    .sheet { height: 100%; background: #f8fafc; display: flex; flex-direction: column; }
    .sheet-head { display: flex; align-items: center; gap: 6px; padding: calc(10px + env(safe-area-inset-top)) 10px 10px; background: #fff; border-bottom: 1px solid #e2e8f0; }
    .sheet-body { flex: 1; overflow-y: auto; padding: 14px; } .sheet-foot { padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); background: #fff; border-top: 1px solid #e2e8f0; }
    .icon-btn { border: 0; background: none; font-size: 20px; color: #475569; padding: 6px; }
    .lbl { display: grid; gap: 5px; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 12px; }
    .chk { display: flex; gap: 10px; align-items: center; margin-bottom: 12px; font-size: 14px; } .chk input { width: 20px; height: 20px; } .chk.big { font-weight: 800; font-size: 15px; background: #fff; border-radius: 12px; padding: 12px; }
    .seg { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; } .seg button { border: 1px solid #e2e8f0; background: #fff; border-radius: 12px; padding: 12px 10px; text-align: left; display: grid; gap: 3px; } .seg button.on { border-color: var(--tq-primary, #1447e6); background: #eff6ff; } .seg small { color: #64748b; font-size: 11.5px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  `,
})
export class AdminWebsitesPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected inr = inr;
  protected d = signal<any>(null);
  protected err = signal('');
  protected q = signal('');
  protected filter = signal('ALL');
  protected edit = signal<any>(null);
  protected saving = signal(false);
  protected filters = [['ALL', 'All'], ['ON', 'Website on'], ['LIVE', 'Live'], ['OFF', 'Off']];
  protected status = (s: string) => STATUS[s] || s;
  protected stats = computed(() => {
    const l = this.d()?.items || [];
    return { on: l.filter((s: any) => s.access.enabled).length, live: l.filter((s: any) => s.siteStatus === 'LIVE').length, dyn: l.filter((s: any) => s.access.enabled && s.access.type === 'DYNAMIC').length, yearly: l.reduce((a: number, s: any) => a + (s.access.enabled ? s.yearlyCharge || 0 : 0), 0) };
  });
  protected list = computed(() => {
    const q = this.q().trim().toLowerCase(), f = this.filter();
    return (this.d()?.items || []).filter((s: any) => (!q || `${s.name} ${s.code}`.toLowerCase().includes(q))
      && (f === 'ALL' || (f === 'ON' && s.access.enabled) || (f === 'OFF' && !s.access.enabled) || (f === 'LIVE' && s.siteStatus === 'LIVE')));
  });

  ionViewWillEnter() { this.load(); }
  async load() {
    try { this.d.set((await this.api.get('/admin/websites')).data); this.err.set(''); }
    catch (e: any) { this.err.set(e?.message || 'Could not load school websites.'); }
  }
  open(s: any) {
    const a = s.access || {};
    this.edit.set({ schoolId: s.schoolId, name: s.name, enabled: !!a.enabled, type: a.type || 'STATIC', maxPages: a.maxPages ?? 10, extraPages: a.extraPages ?? 0, mediaLimitMb: a.mediaLimitMb ?? 100,
      premiumTemplates: !!a.premiumTemplates, premiumComponents: !!a.premiumComponents, customDomain: a.customDomain || '', priceNote: a.priceNote || '' });
  }
  async save() {
    const { schoolId, name, ...body } = this.edit();
    body.maxPages = Number(body.maxPages) || 1; body.extraPages = Number(body.extraPages) || 0; body.mediaLimitMb = Number(body.mediaLimitMb) || 100;
    this.saving.set(true);
    try { const r = await this.api.put(`/admin/websites/${schoolId}`, body); this.ui.toast(r.message || 'Saved.', 'success'); this.edit.set(null); await this.load(); }
    catch (e) { this.ui.error(e); } finally { this.saving.set(false); }
  }
  view(s: any) { openWeb(s.publicPath || `${WEB_URL}/site/${String(s.code).toLowerCase()}`); }
}
