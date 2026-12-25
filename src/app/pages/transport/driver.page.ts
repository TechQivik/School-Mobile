import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { BusTrackerService } from '../../core/bus-tracker.service';
import { UiService } from '../../core/ui.service';

/**
 * Bus driver screen (only screen for a Driver login).
 * Morning / Evening → Start trip → the phone shares GPS in the background until End trip
 * (a morning trip also ends by itself at the school gate). "Save stop here" stores a stop's map place on the spot.
 */
@Component({
  selector: 'app-driver',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Bus trip</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (loading()) { <div class="center"><ion-spinner /></div> }
        @else if (err()) { <div class="err">{{ err() }}</div> }
        @else if (!routes().length) {
          <section class="tq-card tq-pad empty"><ion-icon name="bus-outline" /><h3>No route assigned</h3><p>Ask the school office to choose you as the driver of a route (Transport → Driver login).</p></section>
        } @else {
          @if (routes().length > 1 && !trk.tripId()) {
            <div class="lbl">Route</div>
            <div class="pick">@for (r of routes(); track r._id) { <button class="chip" [class.on]="route()?._id === r._id" (click)="routeId.set(r._id)">{{ r.name }}</button> }</div>
          }
          <section class="tq-card tq-pad routecard">
            <div class="rhead"><span class="bus"><ion-icon name="bus" /></span>
              <div class="grow"><b>{{ route()?.name }}</b><small>{{ route()?.vehicleNo || 'Vehicle no not set' }} · {{ stopsCount() }} stops</small></div></div>
            @if (missingPlaces().length) { <p class="warn">{{ missingPlaces().length }} stop(s) have no map place yet: {{ missingPlaces().join(', ') }}. Use "Save stop here" when you are at the stop.</p> }
            @if (!schoolPlace()) { <p class="warn">School gate place not saved. Tap "Save school gate here" once at the school gate.</p> }
          </section>

          @if (!trk.tripId()) {
            <div class="lbl">Trip</div>
            <div class="dirs">
              <button class="dir" [class.on]="direction() === 'TO_SCHOOL'" (click)="direction.set('TO_SCHOOL')"><ion-icon name="sunny-outline" /><b>Morning</b><small>Pick up → school</small></button>
              <button class="dir" [class.on]="direction() === 'FROM_SCHOOL'" (click)="direction.set('FROM_SCHOOL')"><ion-icon name="moon-outline" /><b>Evening</b><small>School → drop</small></button>
            </div>
            <button class="go" (click)="start()" [disabled]="busy()"><ion-icon name="play" /> {{ busy() ? 'Starting…' : 'Start trip' }}</button>
            @if (trk.ended() === 'REACHED_SCHOOL') { <div class="ok">✓ Reached school. The trip ended by itself and location sharing stopped.</div> }
            @if (trk.ended() === 'ENDED') { <div class="ok">The trip was ended. Location sharing stopped.</div> }
          } @else {
            <section class="tq-card tq-pad live">
              <div class="pulse"><span></span> Sharing live location · {{ dirText() }}</div>
              <div class="grid">
                <div><small>GPS accuracy</small><b [class.bad]="(trk.lastFix()?.accuracy ?? 999) > 60">{{ trk.lastFix()?.accuracy != null ? '±' + round(trk.lastFix()!.accuracy!) + ' m' : 'Waiting…' }}</b></div>
                <div><small>Speed</small><b>{{ trk.lastFix()?.speed != null ? round(trk.lastFix()!.speed! * 3.6) + ' km/h' : '—' }}</b></div>
                <div><small>Last sent</small><b>{{ sentAgo() }}</b></div>
                <div><small>Waiting to send</small><b [class.bad]="trk.queued() > 20">{{ trk.queued() }}</b></div>
              </div>
              @if (trk.nextStop()) { <div class="next">Next stop: <b>{{ trk.nextStop() }}</b></div> }
              @if (trk.passed().length) { <div class="passed">Passed: {{ trk.passed().join(' → ') }}</div> }
              @if (trk.error()) { <div class="err small">{{ trk.error() }}</div> }
            </section>
            <p class="tip">Keep the app open or in the background; do not swipe it away. Screen can be off.</p>
            <button class="end" (click)="end()" [disabled]="busy()"><ion-icon name="stop" /> End trip</button>
          }

          <div class="lbl">Stop places</div>
          <section class="tq-card stops">
            @for (s of route()?.stops || []; track s; let i = $index) {
              <div class="srow"><span class="num" [class.has]="hasPlace(s)">{{ i + 1 }}</span><div class="grow">{{ s }}<small>{{ hasPlace(s) ? 'Map place saved' : 'No map place' }}</small></div>
                <button class="mini" (click)="saveStop(s)" [disabled]="busy()">Save stop here</button></div>
            }
            <div class="srow"><span class="num school"><ion-icon name="school" /></span><div class="grow">School gate<small>{{ schoolPlace() ? 'Map place saved' : 'No map place' }}</small></div>
              <button class="mini" (click)="saveStop('__SCHOOL__')" [disabled]="busy()">Save school gate here</button></div>
          </section>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .center { display: grid; place-items: center; padding: 60px 0; }
    .err { background: #fdecec; color: #b42318; padding: 12px 14px; border-radius: 14px; font-weight: 600; font-size: 14px; } .err.small { margin-top: 10px; font-size: 13px; }
    .empty { text-align: center; } .empty ion-icon { font-size: 44px; color: var(--tq-primary, #1447e6); } .empty p { color: var(--tq-muted); }
    .lbl { font-size: 13px; font-weight: 750; color: #475569; margin: 18px 4px 8px; text-transform: uppercase; letter-spacing: .04em; }
    .pick { display: flex; gap: 8px; flex-wrap: wrap; }
    .chip { border: 1px solid #d5deea; background: #fff; border-radius: 999px; padding: 8px 14px; font-weight: 650; } .chip.on { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; }
    .routecard .rhead { display: flex; gap: 12px; align-items: center; } .bus { width: 46px; height: 46px; border-radius: 14px; background: #e8efff; color: var(--tq-primary, #1447e6); display: grid; place-items: center; font-size: 24px; }
    .rhead b { display: block; font-size: 17px; } .rhead small { color: var(--tq-muted); } .grow { flex: 1; min-width: 0; }
    .warn { background: #fff7e6; color: #9a5b00; border-radius: 12px; padding: 8px 10px; font-size: 13px; margin: 10px 0 0; }
    .dirs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .dir { border: 2px solid #e3e9f3; background: #fff; border-radius: 16px; padding: 14px 10px; display: grid; justify-items: center; gap: 2px; }
    .dir ion-icon { font-size: 26px; color: #94a3b8; } .dir small { color: var(--tq-muted); font-size: 12px; }
    .dir.on { border-color: var(--tq-primary, #1447e6); background: #f2f6ff; } .dir.on ion-icon { color: var(--tq-primary, #1447e6); }
    .go, .end { width: 100%; margin-top: 14px; height: 64px; border: 0; border-radius: 18px; font-size: 20px; font-weight: 800; color: #fff; display: flex; align-items: center; justify-content: center; gap: 10px; }
    .go { background: linear-gradient(135deg, #16a34a, #059669); box-shadow: 0 10px 24px rgba(5, 150, 105, .35); } .end { background: linear-gradient(135deg, #ef4444, #b91c1c); box-shadow: 0 10px 24px rgba(185, 28, 28, .3); }
    .go:disabled, .end:disabled { opacity: .6; }
    .ok { margin-top: 12px; background: #e8f8ee; color: #166534; padding: 12px; border-radius: 14px; font-weight: 600; font-size: 14px; }
    .live { margin-top: 14px; } .pulse { display: flex; align-items: center; gap: 8px; font-weight: 750; color: #166534; }
    .pulse span { width: 12px; height: 12px; border-radius: 50%; background: #16a34a; box-shadow: 0 0 0 0 rgba(22, 163, 74, .6); animation: pl 1.6s infinite; }
    @keyframes pl { 0% { box-shadow: 0 0 0 0 rgba(22, 163, 74, .6); } 70% { box-shadow: 0 0 0 12px rgba(22, 163, 74, 0); } 100% { box-shadow: 0 0 0 0 rgba(22, 163, 74, 0); } }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; } .grid div { background: #f5f8fd; border-radius: 12px; padding: 8px 10px; }
    .grid small { display: block; color: #64748b; font-size: 11.5px; } .grid b { font-size: 16px; } .grid b.bad { color: #b42318; }
    .next { margin-top: 12px; font-size: 15px; } .passed { margin-top: 4px; color: #64748b; font-size: 13px; }
    .tip { color: #64748b; font-size: 12.5px; margin: 10px 4px 0; }
    .stops { padding: 4px 12px; } .srow { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid #eef2f9; } .srow:last-child { border-bottom: 0; }
    .srow small { display: block; color: #94a3b8; font-size: 12px; }
    .num { width: 30px; height: 30px; border-radius: 50%; background: #e2e8f0; color: #475569; display: grid; place-items: center; font-weight: 750; font-size: 13px; flex: none; }
    .num.has { background: #dcfce7; color: #166534; } .num.school { background: #0f172a; color: #fff; }
    .mini { border: 1px solid #c7d6f5; background: #f2f6ff; color: var(--tq-primary, #1447e6); border-radius: 10px; padding: 7px 10px; font-weight: 700; font-size: 12.5px; white-space: nowrap; }
  `,
})
export class DriverPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected auth = inject(AuthService);
  protected trk = inject(BusTrackerService);

  protected loading = signal(true);
  protected err = signal('');
  protected busy = signal(false);
  protected routes = signal<any[]>([]);
  protected routeId = signal('');
  protected schoolPlace = signal<any>(null);
  protected direction = signal<'TO_SCHOOL' | 'FROM_SCHOOL'>(new Date().getHours() < 12 ? 'TO_SCHOOL' : 'FROM_SCHOOL');
  private tick = signal(0);
  private timer: any;

  protected route = computed(() => this.routes().find((r) => r._id === this.routeId()) || this.routes()[0] || null);
  protected stopsCount = computed(() => (this.route()?.stops || []).length);
  protected missingPlaces = computed(() => (this.route()?.stops || []).filter((s: string) => !this.hasPlace(s)));
  protected dirText = computed(() => (this.direction() === 'TO_SCHOOL' ? 'Morning trip' : 'Evening trip'));
  protected sentAgo = computed(() => { this.tick(); const t = this.trk.lastSentAt(); if (!t) return 'Not yet'; const s = Math.round((Date.now() - t.getTime()) / 1000); return s < 5 ? 'Just now' : s < 60 ? `${s} s ago` : `${Math.round(s / 60)} min ago`; });
  protected round = Math.round;

  ngOnInit() { this.load(); this.timer = setInterval(() => this.tick.update((n) => n + 1), 2000); }
  ngOnDestroy() { clearInterval(this.timer); }

  protected hasPlace(name: string) { return (this.route()?.stopPoints || []).some((p: any) => String(p.name).toLowerCase() === String(name).toLowerCase()); }

  async load(ev?: any) {
    try {
      const d = (await this.api.get('/school/transport/driver')).data;
      this.routes.set(d.routes || []); this.schoolPlace.set(d.schoolLocation);
      if (!this.routeId() && d.routes?.length) this.routeId.set(d.routes[0]._id);
      // a trip that was running when the app closed: keep sharing
      const running = (d.routes || []).find((r: any) => r.activeTrip);
      if (running) {
        this.routeId.set(running._id); this.direction.set(running.activeTrip.direction);
        if (this.trk.tripId() !== running.activeTrip._id) await this.trk.start(running.activeTrip._id);
      } else if (this.trk.tripId()) await this.trk.stop();
      this.err.set('');
    } catch (e: any) { this.err.set(e?.message || 'Could not load your route.'); }
    finally { this.loading.set(false); ev?.target?.complete?.(); }
  }

  async start() {
    const r = this.route(); if (!r) return;
    this.busy.set(true);
    try {
      const res = await this.api.post('/school/transport/trips', { routeId: r._id, direction: this.direction() });
      await this.trk.start(res.data.trip._id);
      this.ui.toast('Trip started. Parents can now see the bus.', 'success');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }

  async end() {
    const id = this.trk.tripId(); if (!id) return;
    if (!(await this.ui.confirm('End trip?', 'Location sharing stops and parents see the trip as ended.', 'End trip'))) return;
    this.busy.set(true);
    try { await this.trk.stop(); await this.api.post(`/school/transport/trips/${id}/end`, {}); this.ui.toast('Trip ended.', 'success'); await this.load(); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }

  async saveStop(name: string) {
    const r = this.route(); if (!r) return;
    const label = name === '__SCHOOL__' ? 'the school gate' : name;
    if (!(await this.ui.confirm('Save place?', `Are you standing at ${label} now? This phone's GPS position will be saved as ${label}.`, 'Save'))) return;
    this.busy.set(true);
    try {
      const f = await this.trk.onePosition();
      if ((f.accuracy ?? 0) > 40) throw new Error(`GPS is not accurate enough yet (±${Math.round(f.accuracy!)} m). Wait a few seconds in the open and try again.`);
      const res = await this.api.post(`/school/transport/routes/${r._id}/stop-location`, { name, lat: f.lat, lng: f.lng });
      this.ui.toast(res.message || 'Saved.', 'success');
      await this.load();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
