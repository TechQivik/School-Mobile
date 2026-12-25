import { Injectable, NgZone, inject, signal } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { BackgroundGeolocationPlugin, Location } from '@capacitor-community/background-geolocation';
import { ApiService } from './api.service';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');
const STATE_KEY = 'tq_bus_trip';
const SEND_EVERY_MS = 5000, QUEUE_MAX = 600;

export interface Fix { lat: number; lng: number; accuracy: number | null; speed: number | null; heading: number | null; at: string }

/**
 * Bus driver's live location (sheet 24 Dec, mobile #11).
 * While a trip runs, the phone's GPS is read by a background service (keeps working with the screen off; Android shows
 * a "Sharing bus location" notification), points are queued on the phone and sent every 5 seconds.
 * No internet for a while? Points wait in the queue (kept across app restarts) and go together when it is back.
 */
@Injectable({ providedIn: 'root' })
export class BusTrackerService {
  private api = inject(ApiService);
  private zone = inject(NgZone);

  readonly tripId = signal<string | null>(null);
  readonly lastFix = signal<Fix | null>(null);
  readonly lastSentAt = signal<Date | null>(null);
  readonly queued = signal(0);
  readonly nextStop = signal<string | null>(null);
  readonly passed = signal<string[]>([]);
  readonly error = signal('');
  readonly ended = signal<'' | 'REACHED_SCHOOL' | 'ENDED'>('');

  private queue: Fix[] = [];
  private watcherId: string | null = null;
  private webWatch: number | null = null;
  private timer: any = null;
  private sending = false;

  /** Start sharing for this trip (also used to resume after the app was closed). */
  async start(tripId: string) {
    if (this.tripId() === tripId && (this.watcherId || this.webWatch !== null)) return;
    await this.stopWatch();
    this.tripId.set(tripId); this.ended.set(''); this.error.set('');
    const saved = await this.load();
    this.queue = saved?.tripId === tripId ? saved.queue || [] : [];
    this.queued.set(this.queue.length);
    await this.save();
    if (Capacitor.isNativePlatform()) {
      this.watcherId = await BackgroundGeolocation.addWatcher({
        backgroundTitle: 'Sharing bus location', backgroundMessage: 'Parents can see the bus live. End the trip in the app to stop.',
        requestPermissions: true, stale: false, distanceFilter: 10,
      }, (loc?: Location, err?: any) => this.zone.run(() => {
        if (err) {
          if (err.code === 'NOT_AUTHORIZED') this.error.set('Location permission is off. Allow "Location" for Smart School (Allow all the time / While using the app) in phone Settings.');
          else this.error.set(err.message || 'GPS problem.');
          return;
        }
        if (loc) this.add({ lat: loc.latitude, lng: loc.longitude, accuracy: loc.accuracy ?? null, speed: loc.speed ?? null, heading: loc.bearing ?? null, at: new Date(loc.time || Date.now()).toISOString() });
      }));
    } else if ('geolocation' in navigator) {   // website / testing in a browser
      this.webWatch = navigator.geolocation.watchPosition(
        (p) => this.zone.run(() => this.add({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed, heading: p.coords.heading, at: new Date(p.timestamp).toISOString() })),
        (e) => this.zone.run(() => this.error.set(e.message || 'Location not available.')),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    }
    clearInterval(this.timer);
    this.timer = setInterval(() => this.flush(), SEND_EVERY_MS);
  }

  /** Stop the GPS (trip ended here or on the server). */
  async stop() {
    await this.flush().catch(() => {});
    await this.stopWatch();
    this.tripId.set(null); this.queue = []; this.queued.set(0);
    await Preferences.remove({ key: STATE_KEY });
  }

  /** The best recent position (for "save this stop"). */
  currentFix(): Fix | null {
    const f = this.lastFix();
    return f && Date.now() - new Date(f.at).getTime() < 60000 ? f : null;
  }

  /** One fresh position without a running trip (saving a stop before the first trip). */
  async onePosition(): Promise<Fix> {
    const f = this.currentFix();
    if (f && (f.accuracy ?? 99) <= 30) return f;
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) return reject(new Error('Location not available on this phone.'));
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed, heading: p.coords.heading, at: new Date(p.timestamp).toISOString() }),
        (e) => reject(new Error(e.code === 1 ? 'Allow location for Smart School in phone Settings.' : 'Could not get GPS. Go outside / near a window and try again.')),
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 25000 });
    });
  }

  private add(f: Fix) {
    this.lastFix.set(f);
    if (f.accuracy != null && f.accuracy > 60) return;   // weak fix: shown, not sent
    this.queue.push(f);
    if (this.queue.length > QUEUE_MAX) this.queue = this.queue.filter((_, i) => i % 2 === 0 || i > this.queue.length - 100);   // keep recent detail
    this.queued.set(this.queue.length);
    this.save();
  }

  private async flush() {
    const id = this.tripId();
    if (!id || this.sending || !this.queue.length) return;
    this.sending = true;
    const batch = this.queue.slice(0, 100);
    try {
      const r = await this.api.nativePost(`/school/transport/trips/${id}/locations`, { points: batch });
      if (r.status === 200) {
        this.queue = this.queue.slice(batch.length); this.queued.set(this.queue.length); this.lastSentAt.set(new Date()); this.error.set('');
        const t = r.data?.data?.trip;
        if (t) { this.nextStop.set(t.nextStop || null); this.passed.set(t.passedStops || []); }
        if (r.data?.data?.reachedSchool || t?.status === 'ENDED') { this.ended.set('REACHED_SCHOOL'); await this.stop(); }
        else await this.save();
      } else if (r.status === 409 && r.data?.data?.ended) { this.ended.set('ENDED'); await this.stop(); }
      else if (r.status === 401) this.error.set('Signed out. Sign in again to keep sharing.');
      else this.error.set(r.data?.message || 'Could not send location. Trying again…');
    } catch {
      this.error.set('No internet. Location is saved on the phone and will be sent when back online.');
    } finally { this.sending = false; }
  }

  private async stopWatch() {
    clearInterval(this.timer); this.timer = null;
    if (this.watcherId) { await BackgroundGeolocation.removeWatcher({ id: this.watcherId }).catch(() => {}); this.watcherId = null; }
    if (this.webWatch !== null) { navigator.geolocation.clearWatch(this.webWatch); this.webWatch = null; }
  }
  private async save() { await Preferences.set({ key: STATE_KEY, value: JSON.stringify({ tripId: this.tripId(), queue: this.queue }) }).catch(() => {}); }
  private async load(): Promise<{ tripId: string; queue: Fix[] } | null> {
    try { const v = (await Preferences.get({ key: STATE_KEY })).value; return v ? JSON.parse(v) : null; } catch { return null; }
  }
  /** Trip the phone was sharing before the app closed (to resume automatically). */
  async savedTripId(): Promise<string | null> { return (await this.load())?.tripId || null; }
}
