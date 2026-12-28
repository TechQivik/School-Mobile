import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { busIcon, dotIcon, glide, loadMaps, mapTypeOpts, onMapsFailed, osmMaps, schoolIcon } from '../../core/google-maps';
import { UiService } from '../../core/ui.service';

const POLL_MS = 5000;
const STATUS: Record<string, [string, string]> = {
  NOT_STARTED: ['Not started yet', 'grey'], DELAYED: ['Late – bus not started yet', 'red'], DRIVER_TO_SCHOOL: ['Driver travelling to school', 'blue'], AT_SCHOOL: ['At school – departing soon', 'blue'],
  APPROACHING: ['Bus approaching', 'amber'], BUS_ARRIVED: ['Bus arrived at your stop', 'red'], PICKED_UP: ['Picked up – on the bus', 'green'], DROPPED: ['Dropped at the stop', 'green'], MISSED: ['Pickup missed', 'red'], STARTING: ['Starting – waiting for GPS', 'amber'], ON_THE_WAY: ['On the way', 'green'],
  NO_SIGNAL: ['No signal from the bus', 'amber'], REACHED_SCHOOL: ['Reached school', 'blue'], ENDED: ['Trip ended', 'grey'],
};

/**
 * Track bus.
 *  - Parent / student (/track-bus): each child's bus live on Google Maps, ETA to the child's stop, next stop, driver call.
 *  - School admin / staff (/transport/live): every bus on one map.
 * Refreshes every 5 seconds while open; the bus glides between updates.
 */
@Component({
  selector: 'app-track-bus',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>{{ admin ? 'Live buses' : 'Track bus' }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        @if (!admin && pendingAck().length) {
          <section class="ackcard" data-testid="ack">
            <b>🚌 School Bus Arriving Soon!</b>
            @for (a of pendingAck(); track a.studentId) { <p>{{ a.studentName }}'s bus is expected at {{ a.stopName }}{{ a.eta ? ' in about ' + a.eta.minutes + ' min' : ' soon' }}. Please be ready.</p> }
            <button (click)="ack()" [disabled]="acking()">OK</button>
          </section>
        }
        @if (items().length > 1) {
          <div class="tabs">@for (it of items(); track $index) { <button [class.on]="sel() === $index" (click)="pick($index)">{{ admin ? it.routeName : first(it.studentName) }}<i [class]="'d ' + tone(it)"></i></button> }</div>
        }
        <div class="mapbox">
          <div #map class="map"></div>
          @if (mapErr()) { <div class="mapmsg"><ion-icon name="map-outline" /><span>{{ mapErr() }}</span></div> }
          @else if (!mapReady()) { <div class="mapmsg"><ion-spinner /></div> }
        </div>
        @if (loading()) { <div class="center"><ion-spinner /></div> }
        @else if (err()) { <div class="err">{{ err() }}</div> }
        @else if (!items().length) { <div class="tq-card tq-pad muted">{{ admin ? 'No bus routes yet. Add them in Transport.' : 'No school bus is set for your child. Ask the school office.' }}</div> }
        @else if (cur(); as it) {
          @if (it.noBus) { <div class="tq-card tq-pad muted">{{ it.studentName }} does not use the school bus.</div> }
          @else {
            <section class="tq-card tq-pad info">
              <div class="top"><span [class]="'st ' + tone(it)">{{ statusText(it) }}</span><small>{{ ago(it) }}</small></div>
              @if (!admin && it.myStop?.eta && (it.status === 'ON_THE_WAY' || it.status === 'APPROACHING')) {
                <div class="eta"><b>{{ it.myStop.eta.minutes }} min</b><span>to {{ it.myStop.name }} · {{ km(it.myStop.eta.meters) }}</span></div>
              } @else if (!admin && it.myStop?.passed && it.status === 'ON_THE_WAY') {
                <div class="eta"><b>Passed</b><span>the bus has left {{ it.myStop.name }}</span></div>
              } @else if (it.schoolEta && it.status === 'ON_THE_WAY') {
                <div class="eta"><b>{{ it.schoolEta.minutes }} min</b><span>to school · {{ km(it.schoolEta.meters) }}</span></div>
              }
              @if (it.status === 'DELAYED' && it.due) {
                <p class="note late" data-testid="late">The {{ it.due.direction === 'TO_SCHOOL' ? 'morning' : 'evening' }} trip was due at <b>{{ it.due.text }}</b> but has not started yet.{{ admin ? ' The driver has been reminded.' : ' The school has been told. You will get a notification when the bus starts.' }}</p>
              }
              <div class="rows">
                <div><small>Route</small><b>{{ it.routeName }}{{ it.vehicleNo ? ' · ' + it.vehicleNo : '' }}</b></div>
                @if (!admin) { <div><small>Stop</small><b>{{ it.stopName || 'Not set – ask the school office' }}</b></div> }
                @if (it.nextStop && it.status === 'ON_THE_WAY') { <div><small>Next stop</small><b>{{ it.nextStop }}</b></div> }
                @if (it.direction) { <div><small>Trip</small><b>{{ it.direction === 'TO_SCHOOL' ? 'Morning – to school' : 'Evening – home' }}{{ it.startedAt ? ' · started ' + time(it.startedAt) : '' }}</b></div> }
                @if (!admin && it.child?.pickedAt) { <div><small>{{ it.direction === 'FROM_SCHOOL' ? 'Dropped' : 'Picked up' }}</small><b>{{ time(it.child.pickedAt) }}</b></div> }
                @if (!admin && it.child?.ackAt) { <div><small>You confirmed OK</small><b>{{ time(it.child.ackAt) }}</b></div> }
                @if (it.reachedSchoolAt) { <div><small>Reached school</small><b>{{ time(it.reachedSchoolAt) }}</b></div> }
                @if (it.bus?.speedKmh != null && it.status === 'ON_THE_WAY') { <div><small>Speed</small><b>{{ it.bus.speedKmh }} km/h</b></div> }
              </div>
              @if (!admin && it.myStop?.missingPlace) { <p class="note">Your stop is not yet marked on the map, so the time to your stop cannot be shown. The driver will mark it soon.</p> }
              @if (it.driverPhone) { <a class="call" [href]="'tel:' + it.driverPhone"><ion-icon name="call" /> Call driver{{ it.driverName ? ' (' + it.driverName + ')' : '' }}</a> }
            </section>
          }
        }
        @if (admin && items().length) {
          <div class="lbl">All routes</div>
          <section class="tq-card list">
            @for (it of items(); track $index) {
              <button class="lrow" (click)="pick($index)"><i [class]="'d ' + tone(it)"></i><div class="grow"><b>{{ it.routeName }}</b><small>{{ statusText(it) }}{{ it.nextStop && it.status === 'ON_THE_WAY' ? ' · next ' + it.nextStop : '' }}</small></div><small>{{ ago(it) }}</small></button>
            }
          </section>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .tabs { display: flex; gap: 8px; overflow-x: auto; margin-bottom: 10px; }
    .tabs button { border: 1px solid #d5deea; background: #fff; border-radius: 999px; padding: 7px 14px; font-weight: 650; white-space: nowrap; display: flex; gap: 6px; align-items: center; }
    .tabs button.on { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; }
    .mapbox { position: relative; height: 46vh; min-height: 280px; border-radius: 20px; overflow: hidden; background: #e8eef7; box-shadow: 0 6px 20px rgba(15, 23, 42, .12); }
    .map { position: absolute; inset: 0; }
    .mapmsg { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: 8px; padding: 20px; text-align: center; color: #475569; font-size: 14px; }
    .mapmsg ion-icon { font-size: 34px; color: #94a3b8; }
    .center { display: grid; place-items: center; padding: 30px 0; }
    .err { margin-top: 12px; background: #fdecec; color: #b42318; padding: 12px; border-radius: 14px; font-weight: 600; }
    .muted { color: var(--tq-muted); margin-top: 12px; }
    .info { margin-top: 12px; } .top { display: flex; justify-content: space-between; align-items: center; } .top small { color: #94a3b8; }
    .st { font-weight: 750; font-size: 13px; border-radius: 999px; padding: 5px 12px; }
    .st.green { background: #e8f8ee; color: #166534; } .st.red { background: #fdecec; color: #b42318; } .note.late { background: #fdecec; color: #b42318; border-radius: 12px; padding: 10px 12px; } .st.amber { background: #fff7e6; color: #9a5b00; } .st.blue { background: #e8efff; color: #1447e6; } .st.grey { background: #eef2f7; color: #475569; }
    .eta { display: flex; align-items: baseline; gap: 10px; margin: 14px 0 6px; } .eta b { font-size: 34px; font-weight: 800; color: #0f172a; } .eta span { color: #475569; font-size: 14px; }
    .rows { display: grid; gap: 8px; margin-top: 10px; } .rows small { display: block; color: #94a3b8; font-size: 11.5px; text-transform: uppercase; letter-spacing: .04em; } .rows b { font-size: 14.5px; }
    .note { background: #fff7e6; color: #9a5b00; border-radius: 12px; padding: 8px 10px; font-size: 13px; }
    .call { margin-top: 14px; display: flex; align-items: center; justify-content: center; gap: 8px; height: 48px; border-radius: 14px; background: #e8f8ee; color: #166534; font-weight: 750; text-decoration: none; }
    .ackcard { background: linear-gradient(135deg, #fff7ed, #ffedd5); border: 2px solid #fb923c; border-radius: 18px; padding: 14px 16px; margin-bottom: 12px; }
    .ackcard b { font-size: 18px; color: #9a3412; display: block; } .ackcard p { margin: 6px 0 0; color: #7c2d12; font-size: 14.5px; }
    .ackcard button { margin-top: 12px; width: 100%; height: 52px; border: 0; border-radius: 14px; background: #ea580c; color: #fff; font-size: 20px; font-weight: 800; }
    .lbl { font-size: 13px; font-weight: 750; color: #475569; margin: 18px 4px 8px; text-transform: uppercase; }
    .list { padding: 4px 12px; } .lrow { width: 100%; display: flex; gap: 10px; align-items: center; background: none; border: 0; border-bottom: 1px solid #eef2f9; padding: 12px 0; text-align: left; }
    .lrow:last-child { border-bottom: 0; } .lrow small { color: #94a3b8; font-size: 12px; } .lrow .grow small { display: block; color: #64748b; } .grow { flex: 1; min-width: 0; }
    i.d { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex: none; background: #94a3b8; } i.d.green { background: #16a34a; } i.d.red { background: #dc2626; } i.d.amber { background: #f59e0b; } i.d.blue { background: #1447e6; }
  `,
})
export class TrackBusPage implements AfterViewInit, OnDestroy {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected pendingAck = signal<any[]>([]);
  protected acking = signal(false);
  private aheadLine: any; private homeMark: any;
  protected admin = inject(ActivatedRoute).snapshot.data['admin'] === true;
  private mapEl = viewChild<ElementRef<HTMLDivElement>>('map');

  protected loading = signal(true);
  protected err = signal('');
  protected mapErr = signal('');
  protected mapReady = signal(false);
  protected items = signal<any[]>([]);
  protected sel = signal(0);
  private tick = signal(0);
  protected cur = computed(() => this.items()[this.sel()] || null);

  private maps: any; private map: any; private markers = new Map<string, any>(); private stopMarks: any[] = []; private line: any; private fitted = '';
  private poll: any; private clock: any; private schoolLoc: any = null;

  async ngAfterViewInit() {
    this.clock = setInterval(() => this.tick.update((n) => n + 1), 1000);
    const cfg = await this.api.get('/school/transport/map-config').then((r) => r.data).catch(() => null);
    this.schoolLoc = cfg?.schoolLocation || null;
    this.refresh();
    this.poll = setInterval(() => { if (!document.hidden) this.refresh(); }, POLL_MS);
    try {
      this.offFail = onMapsFailed(() => this.buildMap(true));   // Google refused the key after drawing: switch to OpenStreetMap
      await this.buildMap(false, cfg?.googleMapsKey || '');
    } catch (e: any) {
      this.mapErr.set(e?.message || 'Map could not load.');
    }
  }
  /** Makes the map (Google, or OpenStreetMap when the school has no working Google key) and draws the routes on it. */
  private async buildMap(osm: boolean, key = '') {
    const el = this.mapEl()?.nativeElement; if (!el) return;
    this.maps = osm ? await osmMaps() : await loadMaps(key);
    if (osm) { el.innerHTML = ''; this.markers.clear(); this.stopMarks = []; this.line = null; this.aheadLine = null; this.homeMark = null; }
    this.fitted = '';
    this.map = new this.maps.Map(el, { center: this.schoolLoc || { lat: 13.0827, lng: 80.2707 }, zoom: 13, disableDefaultUI: true, zoomControl: true, ...mapTypeOpts(this.maps), clickableIcons: false, gestureHandling: 'greedy' });
    this.mapErr.set('');
    this.mapReady.set(true);
    this.draw();
  }
  private offFail: (() => void) | null = null;
  ngOnDestroy() { clearInterval(this.poll); clearInterval(this.clock); this.offFail?.(); }

  async refresh() {
    try {
      const d = (await this.api.get(this.admin ? '/school/transport/live' : '/school/transport/my-bus')).data;
      let list = d.items || [];
      if (this.admin) list = [...list].sort((a: any, b: any) => this.rank(a) - this.rank(b));
      this.items.set(list);
      if (!this.admin) this.pendingAck.set(d.pendingAck || []);
      if (this.sel() >= list.length) this.sel.set(0);
      this.err.set('');
      this.draw();
    } catch (e: any) { this.err.set(e?.message || 'Could not load the bus.'); }
    finally { this.loading.set(false); }
  }
  private rank(it: any) { return ({ DELAYED: -1, DRIVER_TO_SCHOOL: 0.5, AT_SCHOOL: 0.6, ON_THE_WAY: 0, NO_SIGNAL: 1, STARTING: 2, REACHED_SCHOOL: 3, ENDED: 4, NOT_STARTED: 5 } as any)[it.status] ?? 6; }

  /** Parent taps OK on "School Bus Arriving Soon": reminders stop, the driver sees the parent is ready. */
  async ack() {
    this.acking.set(true);
    try { const r = await this.api.post('/school/transport/ack', {}); this.ui.toast(r.message || 'Thank you.', 'success'); this.pendingAck.set([]); this.refresh(); }
    catch (e) { this.ui.error(e); } finally { this.acking.set(false); }
  }

  pick(i: number) { this.sel.set(i); this.fitted = ''; this.draw(); }

  /** Map: bus marker(s) gliding, stops (child's stop highlighted), school, the path driven so far. */
  private draw() {
    if (!this.map || !this.maps) return;
    const M = this.maps, it = this.cur();
    const showAll = this.admin ? this.items() : it ? [it] : [];
    const seen = new Set<string>();
    for (const x of showAll) {
      if (!x.bus) continue;
      const k = String(x.routeId); seen.add(k);
      const color = x.status === 'NO_SIGNAL' ? '#d97706' : x.status === 'ON_THE_WAY' ? '#1447E6' : '#64748b';
      let m = this.markers.get(k);
      if (!m) { m = new M.Marker({ map: this.map, position: { lat: x.bus.lat, lng: x.bus.lng }, zIndex: 50, title: x.routeName }); this.markers.set(k, m); m.addListener('click', () => this.pick(this.items().indexOf(this.items().find((y) => String(y.routeId) === k)))); }
      else glide(m, { lat: x.bus.lat, lng: x.bus.lng });
      m.setIcon(busIcon(M, color, x.bus.heading));
    }
    for (const [k, m] of this.markers) if (!seen.has(k)) { m.setMap(null); this.markers.delete(k); }
    // stops + path of the selected route
    this.stopMarks.forEach((m) => m.setMap(null)); this.stopMarks = [];
    this.line?.setMap(null); this.aheadLine?.setMap(null); this.homeMark?.setMap(null);
    if (!it || it.noBus) return;
    // the way from the bus to the child's stop (dashed) and the child's home
    if (!this.admin && it.ahead?.length > 1) this.aheadLine = new M.Polyline({ map: this.map, path: it.ahead.map((p: number[]) => ({ lat: p[0], lng: p[1] })), strokeOpacity: 0,
      icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: '#e11d48', scale: 3 }, offset: '0', repeat: '14px' }] });
    if (!this.admin && it.home) this.homeMark = new M.Marker({ map: this.map, position: { lat: it.home.lat, lng: it.home.lng }, title: 'Home', icon: dotIcon(M, '#7c3aed', 'H', 24), zIndex: 30 });
    const order = (it.stops || []).map((s: string) => String(s).toLowerCase());
    for (const p of it.stopPoints || []) {
      const mine = !this.admin && it.stopName && String(p.name).toLowerCase() === String(it.stopName).toLowerCase();
      const passed = (it.passedStops || []).some((s: string) => String(s).toLowerCase() === String(p.name).toLowerCase());
      this.stopMarks.push(new M.Marker({ map: this.map, position: { lat: p.lat, lng: p.lng }, title: p.name, zIndex: mine ? 40 : 10,
        icon: dotIcon(M, mine ? '#e11d48' : passed ? '#94a3b8' : '#16a34a', String(order.indexOf(String(p.name).toLowerCase()) + 1), mine ? 34 : 24) }));
    }
    const school = it.schoolLocation || this.schoolLoc;
    if (school) this.stopMarks.push(new M.Marker({ map: this.map, position: school, title: 'School', icon: schoolIcon(M), zIndex: 20 }));
    if (it.path?.length > 1) this.line = new M.Polyline({ map: this.map, path: it.path.map((p: number[]) => ({ lat: p[0], lng: p[1] })), strokeColor: '#1447E6', strokeOpacity: 0.7, strokeWeight: 5 });
    // first time (or a different child / route): show everything
    const key = `${this.sel()}:${it.routeId}`;
    if (this.fitted !== key) {
      const b = new M.LatLngBounds(); let n = 0;
      for (const p of it.stopPoints || []) { b.extend(p); n++; }
      if (school) { b.extend(school); n++; }
      if (it.bus) { b.extend({ lat: it.bus.lat, lng: it.bus.lng }); n++; }
      if (n > 1) this.map.fitBounds(b, 40); else if (n === 1) { this.map.setCenter(b.getCenter()); this.map.setZoom(15); }
      this.fitted = key;
    }
  }

  protected statusText(it: any) { return it.status === 'DELAYED' && it.due?.text ? `Late – not started (due ${it.due.text})` : STATUS[it.status]?.[0] || it.status; }
  protected tone(it: any) { return STATUS[it?.status]?.[1] || 'grey'; }
  protected first(n: string) { return String(n || '').split(' ')[0]; }
  protected km(m: number) { return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`; }
  protected time(v: string) { return new Date(v).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); }
  protected ago(it: any) {
    this.tick();
    if (!it?.bus?.at || it.status === 'NOT_STARTED') return '';
    const s = Math.max(0, Math.round((Date.now() - new Date(it.bus.at).getTime()) / 1000));
    return s < 10 ? 'Live' : s < 60 ? `Updated ${s} s ago` : `Updated ${Math.round(s / 60)} min ago`;
  }
}
