import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

const rupee = (n: number) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const when = (d: string) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
const nice = (s: string) => String(s || '').toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * Transport Logistics on the phone (School Admin, Transport Manager): today's numbers, emergencies (acknowledge,
 * tell parents, resolve), safety alerts and parents' requests. Vehicles, fuel, maintenance and reports are on the website.
 */
@Component({
  selector: 'app-logistics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent, RouterLink],
  template: `
    <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Transport Logistics</ion-title></ion-toolbar></ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (!d()) { <div class="center"><ion-spinner /></div> }
        @else {
          <div class="kpis" data-testid="lg-kpis">
            <div class="k"><small>Vehicles</small><b>{{ d().vehicles.total }}</b><span>{{ d().vehicles.AVAILABLE }} free · {{ d().vehicles.MAINTENANCE + d().vehicles.BREAKDOWN }} off road</span></div>
            <a class="k" routerLink="/transport/live"><small>Live trips</small><b>{{ d().trips.activeNow }}</b><span>of {{ d().routes.active }} routes · open map</span></a>
            <div class="k"><small>Students on buses</small><b>{{ d().students.travelling }}</b><span>{{ d().students.seatUse != null ? d().students.seatUse + '% seats used' : '' }}</span></div>
            <div class="k"><small>Cost this month</small><b>{{ money(d().month.total) }}</b><span>Fuel {{ money(d().month.fuel) }}</span></div>
            <div class="k"><small>Crew today</small><b>{{ d().staff.presentToday }}/{{ d().staff.drivers + d().staff.attendants }}</b><span>present</span></div>
            <div class="k"><small>Transport fees</small><b>{{ money(d().fees.collected) }}</b><span>{{ money(d().fees.outstanding) }} due</span></div>
          </div>

          <div class="lbl">🆘 Emergencies</div>
          @if (incidents().length) {
            <section class="tq-card list" data-testid="m-incidents">
              @for (i of incidents(); track i._id) {
                <div class="inc" [class]="i.severity">
                  <div><b>{{ nice(i.type) }}</b> · {{ i.route || 'Transport' }}<small>{{ i.reporterName }} · {{ when(i.createdAt) }} · {{ nice(i.status) }}{{ i.parentsNotified ? ' · parents told' : '' }}</small>@if (i.description) { <p>{{ i.description }}</p> }</div>
                  <div class="acts">
                    @if (i.lat != null) { <a [href]="'https://maps.google.com/?q=' + i.lat + ',' + i.lng" target="_blank">Map</a> }
                    @if (i.status === 'OPEN') { <button (click)="act(i, 'ACKNOWLEDGE')">Acknowledge</button> }
                    <button (click)="act(i, 'NOTIFY_PARENTS')">Tell parents</button>
                    <button class="ok" (click)="act(i, 'RESOLVE')">Resolve</button>
                  </div>
                </div>
              }
            </section>
          } @else { <div class="tq-card tq-pad muted">No open emergencies 👍</div> }

          <div class="lbl">Parent requests</div>
          @if (requests().length) {
            <section class="tq-card list" data-testid="m-requests">
              @for (r of requests(); track r._id) {
                <div class="inc"><div><b>{{ r.studentName }}</b> · {{ nice(r.type) }}<small>{{ [r.routeName, r.pickupStop, r.reason].filter(ok).join(' · ') }}</small></div>
                  <div class="acts"><button class="ok" (click)="decide(r, 'APPROVED')">Approve</button><button (click)="decide(r, 'REJECTED')">Reject</button></div></div>
              }
            </section>
          } @else { <div class="tq-card tq-pad muted">No requests waiting.</div> }

          <div class="lbl">Safety alerts</div>
          @if (d().alerts.length) {
            <section class="tq-card list" data-testid="m-alerts">
              @for (a of d().alerts; track a._id) { <div class="inc"><div><b>{{ nice(a.type) }}</b><small>{{ a.message }} · {{ when(a.at) }}</small></div><div class="acts"><button (click)="ack(a)">Seen</button></div></div> }
            </section>
          } @else { <div class="tq-card tq-pad muted">No new alerts.</div> }

          @if (d().expiring.length) {
            <div class="lbl">Documents expiring</div>
            <section class="tq-card list">@for (x of d().expiring; track $index) { <div class="inc" [class.CRITICAL]="x.expired"><div><b>{{ x.what.replaceAll('_', ' ') }}</b><small>{{ x.expired ? 'Expired' : 'Expires' }} {{ when(x.expiresOn) }}</small></div></div> }</section>
          }
          <p class="note">Vehicles, drivers, fuel, maintenance, AI route planning and reports: open <b>Transport Logistics</b> on the website.</p>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .center { display: grid; place-items: center; padding: 60px 0; }
    .kpis { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
    .k { background: #fff; border-radius: 16px; padding: 12px; display: grid; gap: 2px; box-shadow: 0 1px 4px rgba(15, 30, 61, .08); text-decoration: none; color: inherit; }
    .k small { color: var(--tq-muted); font-size: 12px; } .k b { font-size: 22px; color: #0f172a; } .k span { color: var(--tq-muted); font-size: 12px; }
    .lbl { font-size: 13px; font-weight: 750; color: #475569; margin: 18px 4px 8px; text-transform: uppercase; letter-spacing: .04em; }
    .list { padding: 2px 0; } .inc { padding: 11px 14px; border-bottom: 1px solid #eef2f7; display: grid; gap: 8px; border-left: 4px solid #cbd5e1; } .inc:last-child { border-bottom: 0; }
    .inc.CRITICAL { border-left-color: #dc2626; background: #fff7f7; } .inc.HIGH { border-left-color: #ea580c; } .inc small { display: block; color: var(--tq-muted); font-size: 12px; } .inc p { margin: 4px 0 0; font-size: 14px; }
    .acts { display: flex; flex-wrap: wrap; gap: 6px; } .acts button, .acts a { border: 1px solid #d5deea; background: #fff; border-radius: 10px; padding: 6px 11px; font-weight: 700; font-size: 13px; color: #1e293b; text-decoration: none; }
    .acts .ok { background: #16a34a; color: #fff; border-color: transparent; }
    .muted { color: var(--tq-muted); } .note { color: var(--tq-muted); font-size: 13px; margin: 18px 4px; }
  `,
})
export class LogisticsPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected d = signal<any>(null);
  protected incidents = signal<any[]>([]);
  protected requests = signal<any[]>([]);
  protected money = rupee; protected when = when; protected nice = nice; protected ok = Boolean;
  private timer: any;

  ngOnInit() { this.load(); this.timer = setInterval(() => this.load(), 30000); }
  ngOnDestroy() { clearInterval(this.timer); }
  async load(ev?: any) {
    try {
      const [d, i, r] = await Promise.all([this.api.get('/school/logistics/dashboard'), this.api.get('/school/logistics/incidents', { status: 'OPEN' }), this.api.get('/school/logistics/requests', { status: 'PENDING' })]);
      const ack = await this.api.get('/school/logistics/incidents', { status: 'ACKNOWLEDGED' }).catch(() => ({ data: { items: [] } }));
      this.d.set(d.data); this.incidents.set([...i.data.items, ...ack.data.items]); this.requests.set(r.data.items);
    } catch (e) { this.ui.error(e); } finally { ev?.target?.complete?.(); }
  }
  async act(i: any, action: string) {
    let note = '';
    if (action === 'NOTIFY_PARENTS') { const t = await this.ui.prompt('Message to the parents of this route', 'e.g. The bus will be 20 minutes late today.'); if (!t) return; note = t; }
    if (action === 'RESOLVE' && !(await this.ui.confirm('Resolve?', 'Mark this emergency as resolved.', 'Resolve'))) return;
    try { await this.api.patch(`/school/logistics/incidents/${i._id}`, { action, note, vehicleBackInService: action === 'RESOLVE' && i.type === 'BREAKDOWN' }); this.ui.toast('Updated.', 'success'); await this.load(); }
    catch (e) { this.ui.error(e); }
  }
  async decide(r: any, decision: string) {
    let note = '';
    if (decision === 'REJECTED') { const t = await this.ui.prompt('Reason (sent to the parent)', 'e.g. The bus is full on that route'); if (!t) return; note = t; }
    try { const x = await this.api.patch(`/school/logistics/requests/${r._id}/decision`, { decision, note }); this.ui.toast(x.message || 'Done.', 'success'); await this.load(); }
    catch (e) { this.ui.error(e); }
  }
  async ack(a: any) { try { await this.api.patch(`/school/logistics/alerts/${a._id}/ack`); await this.load(); } catch (e) { this.ui.error(e); } }
}
