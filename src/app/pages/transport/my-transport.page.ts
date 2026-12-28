import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

const TYPES: [string, string][] = [['CHANGE_STOP', 'Change pickup / drop stop'], ['CHANGE_ROUTE', 'Change bus route'], ['NEW', 'Start bus service'], ['TEMPORARY', 'Temporary pickup (some days)'], ['STOP_SERVICE', 'Stop bus service']];

/**
 * Parents' "My transport" (Transport Logistics add-on): each child's bus, vehicle, driver and attendant (call),
 * pickup / drop stop and time, live trip, requests to the school, emergency contacts and SOS.
 */
@Component({
  selector: 'app-my-transport',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent, RouterLink],
  template: `
    <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons><ion-title>My transport</ion-title></ion-toolbar></ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (loading()) { <div class="center"><ion-spinner /></div> }
        @else {
          @for (c of data()?.children || []; track c.studentId) {
            <section class="tq-card tq-pad kid" data-testid="kid-card">
              <div class="kh"><b>{{ c.name }}</b>@if (c.route) { <span class="pill" [class.off]="!c.usesTransport">{{ c.usesTransport ? c.route.name : 'Bus suspended' }}</span> }</div>
              @if (!c.route) { <p class="muted">Does not use the school bus. You can ask for it below.</p> }
              @else {
                <div class="grid">
                  <div><small>Vehicle</small><b>{{ c.vehicle?.regNo || '—' }}</b>@if (c.vehicle?.color) { <small>{{ c.vehicle.color }}</small> }</div>
                  <div><small>Pickup</small><b>{{ c.pickup.name || '—' }}</b>@if (c.pickup.pickupTime) { <small>around {{ c.pickup.pickupTime }}</small> }</div>
                  <div><small>Drop</small><b>{{ c.drop.name || '—' }}</b>@if (c.drop.dropTime) { <small>around {{ c.drop.dropTime }}</small> }</div>
                </div>
                @if (c.driver) { <a class="call" [href]="'tel:' + c.driver.phone"><ion-icon name="call-outline" /> Driver: {{ c.driver.name }}{{ c.driver.phone ? ' · ' + c.driver.phone : '' }}</a> }
                @if (c.attendant) { <a class="call" [href]="'tel:' + c.attendant.phone"><ion-icon name="call-outline" /> Attendant: {{ c.attendant.name }} · {{ c.attendant.phone }}</a> }
                <a class="live" [class.on]="!!c.liveTrip" routerLink="/track-bus"><ion-icon name="bus-outline" /> {{ c.liveTrip ? (c.liveTrip.direction === 'TO_SCHOOL' ? 'Bus is on the morning trip – track live' : 'Bus is on the afternoon trip – track live') : 'Track bus' }}</a>
              }
              <button class="req" (click)="openForm(c)"><ion-icon name="swap-horizontal-outline" /> Ask the school for a change</button>
              @if (form()?.studentId === c.studentId) {
                <div class="form" data-testid="req-form">
                  <label>Request<select [value]="form().type" (change)="set('type', $any($event.target).value)">@for (t of types; track t[0]) { <option [value]="t[0]">{{ t[1] }}</option> }</select></label>
                  @if (form().type !== 'STOP_SERVICE') {
                    <label>Route<select [value]="form().routeId" (change)="set('routeId', $any($event.target).value)"><option value="">Choose</option>@for (r of routes(); track r._id) { <option [value]="r._id">{{ r.name }}</option> }</select></label>
                    <label>Pickup stop<select [value]="form().pickupStop" (change)="set('pickupStop', $any($event.target).value)"><option value="">Choose</option>@for (s of stopsOf(form().routeId); track s) { <option [value]="s">{{ s }}</option> }</select></label>
                    <label>Drop stop<select [value]="form().dropStop" (change)="set('dropStop', $any($event.target).value)"><option value="">Same as pickup</option>@for (s of stopsOf(form().routeId); track s) { <option [value]="s">{{ s }}</option> }</select></label>
                  }
                  @if (form().type === 'TEMPORARY') { <label>From<input type="date" [value]="form().fromDate" (change)="set('fromDate', $any($event.target).value)" /></label><label>To<input type="date" [value]="form().toDate" (change)="set('toDate', $any($event.target).value)" /></label> }
                  <label>Reason<input [value]="form().reason" (input)="set('reason', $any($event.target).value)" placeholder="e.g. We moved house" /></label>
                  <div class="acts"><button class="ghost" (click)="form.set(null)">Cancel</button><button class="primary" (click)="send()" [disabled]="busy()">{{ busy() ? 'Sending…' : 'Send request' }}</button></div>
                </div>
              }
            </section>
          }
          @if ((data()?.requests || []).length) {
            <div class="lbl">My requests</div>
            <section class="tq-card list" data-testid="req-list">
              @for (r of data().requests; track r._id) { <div class="srow"><div class="grow"><b>{{ typeText(r.type) }}</b><small>{{ r.pickupStop || '' }}{{ r.decisionNote ? ' · ' + r.decisionNote : '' }}</small></div><span class="st" [class]="r.status">{{ statusText(r.status) }}</span></div> }
            </section>
          }
          <div class="lbl">Emergency</div>
          <section class="tq-card tq-pad emer">
            @if (data()?.transportDeskPhone) { <a class="call" [href]="'tel:' + data().transportDeskPhone"><ion-icon name="call-outline" /> Transport desk · {{ data().transportDeskPhone }}</a> }
            @for (e of data()?.emergencyContacts || []; track $index) { <a class="call" [href]="'tel:' + e.phone"><ion-icon name="call-outline" /> {{ e.name }}{{ e.role ? ' (' + e.role + ')' : '' }} · {{ e.phone }}</a> }
            <button class="sos" (click)="sos()" [disabled]="busy()" data-testid="parent-sos"><ion-icon name="warning-outline" /> Report a bus emergency</button>
          </section>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .center { display: grid; place-items: center; padding: 60px 0; }
    .kid { display: grid; gap: 10px; margin-bottom: 14px; } .kh { display: flex; justify-content: space-between; align-items: center; gap: 8px; } .kh b { font-size: 18px; }
    .pill { background: #e8efff; color: #1d4ed8; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 700; } .pill.off { background: #fdecec; color: #b42318; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .grid div { background: #f8fafd; border-radius: 12px; padding: 8px 10px; display: grid; } .grid small { color: var(--tq-muted); font-size: 11px; } .grid b { font-size: 14px; }
    .call { display: flex; gap: 8px; align-items: center; padding: 10px 12px; border-radius: 12px; background: #f1f5fb; color: #0f172a; text-decoration: none; font-weight: 650; font-size: 14px; } .call ion-icon { color: #16a34a; }
    .live { display: flex; gap: 8px; align-items: center; justify-content: center; padding: 11px; border-radius: 12px; background: #eef2ff; color: #1d4ed8; font-weight: 750; text-decoration: none; } .live.on { background: #16a34a; color: #fff; }
    .req { border: 1px dashed #c7d2fe; background: #fff; border-radius: 12px; padding: 10px; font-weight: 700; color: #4338ca; display: flex; gap: 6px; justify-content: center; align-items: center; }
    .form { display: grid; gap: 8px; background: #f8fafd; border-radius: 12px; padding: 12px; } .form label { display: grid; gap: 4px; font-size: 13px; font-weight: 650; color: #475569; }
    .form select, .form input { border: 1px solid #d5deea; border-radius: 10px; padding: 9px; font-size: 15px; background: #fff; }
    .acts { display: flex; gap: 8px; justify-content: flex-end; } .acts button { border-radius: 10px; padding: 9px 14px; font-weight: 700; border: 1px solid #d5deea; background: #fff; } .acts .primary { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; }
    .lbl { font-size: 13px; font-weight: 750; color: #475569; margin: 18px 4px 8px; text-transform: uppercase; letter-spacing: .04em; }
    .list { padding: 4px 0; } .srow { display: flex; gap: 10px; align-items: center; padding: 10px 14px; border-bottom: 1px solid #eef2f7; } .srow:last-child { border-bottom: 0; }
    .grow { flex: 1; min-width: 0; } .grow b { display: block; } .grow small { color: var(--tq-muted); }
    .st { font-size: 12px; font-weight: 750; border-radius: 999px; padding: 3px 9px; background: #fef7e0; color: #946200; } .st.APPROVED { background: #e7f7ee; color: #166534; } .st.REJECTED { background: #fdecec; color: #b42318; }
    .emer { display: grid; gap: 8px; } .sos { border: 0; border-radius: 14px; padding: 13px; font-weight: 800; color: #fff; background: #dc2626; display: flex; gap: 6px; justify-content: center; align-items: center; }
    .muted { color: var(--tq-muted); margin: 0; }
  `,
})
export class MyTransportPage implements OnInit {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected types = TYPES;
  protected loading = signal(true);
  protected busy = signal(false);
  protected data = signal<any>(null);
  protected routes = signal<any[]>([]);
  protected form = signal<any>(null);
  protected typeText = (t: string) => (TYPES.find((x) => x[0] === t) || [t, t])[1];
  protected statusText = (s: string) => ({ PENDING: 'Waiting', APPROVED: 'Approved', REJECTED: 'Not approved', CANCELLED: 'Cancelled' } as any)[s] || s;

  ngOnInit() { this.load(); this.api.get('/school/transport-routes', { limit: 100 }).then((r) => this.routes.set((r.data.items || []).filter((x: any) => x.status !== 'INACTIVE'))).catch(() => {}); }
  async load(ev?: any) {
    try { const r = await this.api.get('/school/logistics/my-transport'); this.data.set(r.data); }
    catch (e) { this.ui.error(e); } finally { this.loading.set(false); ev?.target?.complete?.(); }
  }
  protected stopsOf(routeId: string) { return this.routes().find((r) => r._id === routeId)?.stops || []; }
  protected openForm(c: any) { this.form.set({ studentId: c.studentId, type: c.route ? 'CHANGE_STOP' : 'NEW', routeId: c.route?._id || '', pickupStop: '', dropStop: '', reason: '', fromDate: '', toDate: '' }); }
  protected set(k: string, v: string) { this.form.update((f) => ({ ...f, [k]: v, ...(k === 'routeId' ? { pickupStop: '', dropStop: '' } : {}) })); }
  async send() {
    this.busy.set(true);
    try { const r = await this.api.post('/school/logistics/requests', this.form()); this.ui.toast(r.message || 'Request sent.', 'success'); this.form.set(null); await this.load(); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async sos() {
    const t = await this.ui.prompt('Bus emergency', 'What is wrong? e.g. Bus has not come, child not dropped', 'The school transport team is alerted at once.');
    if (t === null) return;
    this.busy.set(true);
    try { const r = await this.api.post('/school/logistics/incidents', { type: 'SOS', description: t, studentId: this.data()?.children?.[0]?.studentId }); await this.ui.alert('Sent', r.message || 'The school has been alerted.'); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
