// Loads the Google Maps JavaScript API once, with the key the school's server gives (Hostinger env GOOGLE_MAPS_KEY).
// The key is never stored in the app's code or GitHub.
let loading: Promise<any> | null = null;

// Google refuses a key (wrong key, Maps JavaScript API off, billing off, or this app's address not allowed) only AFTER
// the script has loaded – often after the map is drawn, leaving a blank grey box. Then every map switches to
// OpenStreetMap (free, no key) – see loadMaps() / onMapsFailed().
let googleFailed = false;
const failListeners = new Set<() => void>();
/** Called when Google refuses the key after the map was made: rebuild the map with OpenStreetMap. */
export function onMapsFailed(cb: () => void) { failListeners.add(cb); return () => failListeners.delete(cb); }
export const googleMapsFailed = () => googleFailed;

export function loadGoogleMaps(key: string): Promise<any> {
  const w = window as any;
  if (googleFailed) return Promise.reject(new Error('GOOGLE_REFUSED'));
  if (w.google?.maps?.Map) return Promise.resolve(w.google.maps);
  if (!key) return Promise.reject(new Error('NO_KEY'));
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    w.__tqMapsReady = () => resolve(w.google.maps);
    w.gm_authFailure = () => {
      googleFailed = true;
      console.warn('[maps] Google Maps key refused – using OpenStreetMap');
      reject(new Error('GOOGLE_REFUSED'));
      failListeners.forEach((f) => { try { f(); } catch { /* */ } });
    };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=__tqMapsReady`;
    s.async = true;
    s.onerror = () => { loading = null; reject(new Error('Could not load Google Maps. Check the internet connection.')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** Bus marker: a rounded square with a bus, rotated with the heading. */
export function busIcon(maps: any, color = '#1447E6', heading: number | null = null) {
  const arrow = heading != null ? `<g transform="rotate(${Math.round(heading)} 24 24)"><path d="M24 1 L29 8 L19 8 Z" fill="${color}"/></g>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">${arrow}
    <rect x="8" y="8" width="32" height="32" rx="10" fill="${color}" stroke="#fff" stroke-width="3"/>
    <path d="M16 17h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2v2h-3v-2h-10v2h-3v-2a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zm1 3v5h14v-5H17zm1 7a1.3 1.3 0 1 0 0 2.6A1.3 1.3 0 0 0 18 27zm12 0a1.3 1.3 0 1 0 0 2.6A1.3 1.3 0 0 0 30 27z" fill="#fff"/></svg>`;
  return { url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg), scaledSize: new maps.Size(48, 48), anchor: new maps.Point(24, 24) };
}
export function dotIcon(maps: any, color: string, label = '', size = 26) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 26 26"><circle cx="13" cy="13" r="10" fill="${color}" stroke="#fff" stroke-width="3"/>${label ? `<text x="13" y="17" font-size="11" font-family="Arial" font-weight="700" fill="#fff" text-anchor="middle">${label}</text>` : ''}</svg>`;
  return { url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg), scaledSize: new maps.Size(size, size), anchor: new maps.Point(size / 2, size / 2) };
}
export function schoolIcon(maps: any) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="#0f172a" stroke="#fff" stroke-width="3"/><path d="M20 10l-11 6 11 6 9-4.9V23h2v-7L20 10zm-7 10.2v4L20 28l7-3.8v-4L20 24l-7-3.8z" fill="#fff"/></svg>`;
  return { url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg), scaledSize: new maps.Size(40, 40), anchor: new maps.Point(20, 20) };
}

/** Moves a marker smoothly from where it is to the new place (the bus glides instead of jumping every 5 s). */
export function glide(marker: any, to: { lat: number; lng: number }, ms = 1200) {
  const from = marker.getPosition();
  if (!from) { marker.setPosition(to); return; }
  const a = { lat: from.lat(), lng: from.lng() }, t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    marker.setPosition({ lat: a.lat + (to.lat - a.lat) * e, lng: a.lng + (to.lng - a.lng) * e });
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Map / Satellite switch (satellite with road names = "hybrid"). */
export function mapTypeOpts(maps: any) {
  return { mapTypeControl: true, mapTypeId: 'roadmap', mapTypeControlOptions: { mapTypeIds: ['roadmap', 'hybrid'], style: maps?.MapTypeControlStyle?.HORIZONTAL_BAR, position: maps?.ControlPosition?.TOP_LEFT } };
}


// ------------------------------------------------------------------------------------------------ OpenStreetMap fallback
// The same small part of the google.maps API the bus screens use (Map, Marker, Polyline, LatLngBounds, Size, Point),
// drawn with Leaflet + free map tiles, so the screens work unchanged when Google is not available.
const LEAFLET_JS = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
const LEAFLET_CSS = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css';
let leaflet: Promise<any> | null = null;
function loadLeaflet(): Promise<any> {
  const w = window as any;
  if (w.L?.map) return Promise.resolve(w.L);
  if (leaflet) return leaflet;
  leaflet = new Promise((resolve, reject) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAFLET_CSS; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = LEAFLET_JS; s.async = true;
    s.onload = () => resolve(w.L);
    s.onerror = () => { leaflet = null; reject(new Error('Could not load the map. Check the internet connection.')); };
    document.head.appendChild(s);
  });
  return leaflet;
}
const num = (v: any) => (typeof v === 'function' ? v() : v);
const ll = (p: any): [number, number] => [num(p.lat), num(p.lng)];

export async function osmMaps(): Promise<any> {
  const L = await loadLeaflet();
  class LatLng { constructor(private a: number, private b: number) {} lat() { return this.a; } lng() { return this.b; } }
  class Size { constructor(public width: number, public height: number) {} }
  class Point { constructor(public x: number, public y: number) {} }
  const iconOf = (ic: any) => (ic?.url ? L.icon({ iconUrl: ic.url, iconSize: [ic.scaledSize?.width || 26, ic.scaledSize?.height || 26], iconAnchor: [ic.anchor?.x ?? 13, ic.anchor?.y ?? 13] })
    : L.divIcon({ className: '', html: '<div style="width:18px;height:18px;border-radius:50%;background:#1447E6;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }));
  class MapX {
    m: any; private el: HTMLElement;
    constructor(el: HTMLElement, o: any = {}) {
      this.el = el;
      this.m = L.map(el, { zoomControl: o.zoomControl !== false, attributionControl: true }).setView(ll(o.center || { lat: 13.08, lng: 80.27 }), o.zoom || 13);
      // free map pictures that need no key: OpenStreetMap; if its tiles fail on this phone, Esri street map
      const sources: [string, any][] = [
        ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }],
        ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors' }],
      ];
      let i = 0, failed = 0, loaded = 0, layer: any = null;
      const use = () => {
        layer?.remove(); failed = 0; loaded = 0;
        layer = L.tileLayer(sources[i][0], sources[i][1]).addTo(this.m);
        layer.on('tileload', () => { loaded++; });
        layer.on('tileerror', () => { if (++failed >= 3 && loaded === 0 && i < sources.length - 1) { i++; use(); } });
      };
      use();
      // the box may still be sizing itself (page animation): redraw when its size changes
      try { new ResizeObserver(() => this.m.invalidateSize()).observe(el); } catch { /* old WebView */ }
      setTimeout(() => this.m.invalidateSize(), 400);
    }
    getDiv() { return this.el; }
    setCenter(p: any) { this.m.setView(ll(p), this.m.getZoom()); }
    setZoom(z: number) { this.m.setZoom(z); }
    fitBounds(b: any, pad = 30) { if (b?.b?.isValid()) this.m.fitBounds(b.b, { padding: [pad, pad], maxZoom: 16 }); }
    addListener(ev: string, fn: (e: any) => void) { this.m.on(ev, (e: any) => fn({ latLng: e.latlng ? new LatLng(e.latlng.lat, e.latlng.lng) : null })); return { remove: () => this.m.off(ev) }; }
  }
  class Marker {
    mk: any;
    constructor(o: any) { this.mk = L.marker(ll(o.position), { icon: iconOf(o.icon), draggable: !!o.draggable, title: o.title || '', zIndexOffset: (o.zIndex || 0) * 10 }); if (o.map) this.setMap(o.map); }
    setMap(map: any) { if (map) this.mk.addTo(map.m); else this.mk.remove(); }
    setPosition(p: any) { this.mk.setLatLng(ll(p)); }
    getPosition() { const p = this.mk.getLatLng(); return new LatLng(p.lat, p.lng); }
    setIcon(ic: any) { this.mk.setIcon(iconOf(ic)); }
    addListener(ev: string, fn: (e: any) => void) { this.mk.on(ev, () => { const p = this.mk.getLatLng(); fn({ latLng: new LatLng(p.lat, p.lng) }); }); return { remove: () => this.mk.off(ev) }; }
  }
  class Polyline {
    pl: any;
    constructor(o: any) {
      const dashed = Array.isArray(o.icons) && o.icons.length;
      this.pl = L.polyline((o.path || []).map(ll), dashed ? { color: o.icons[0]?.icon?.strokeColor || '#e11d48', weight: 3, opacity: 0.9, dashArray: '6 8' }
        : { color: o.strokeColor || '#1447E6', weight: o.strokeWeight || 4, opacity: o.strokeOpacity ?? 0.8 });
      if (o.map) this.setMap(o.map);
    }
    setMap(map: any) { if (map) this.pl.addTo(map.m); else this.pl.remove(); }
  }
  class LatLngBounds {
    b = L.latLngBounds([]);
    extend(p: any) { this.b.extend(ll(p)); return this; }
    getCenter() { const c = this.b.getCenter(); return { lat: c.lat, lng: c.lng }; }
  }
  return { provider: 'OSM', Map: MapX, Marker, Polyline, LatLngBounds, Size, Point, MapTypeControlStyle: {}, ControlPosition: {} };
}

/** Google Maps when the school has a working key, otherwise OpenStreetMap. Never fails silently with a blank box. */
export async function loadMaps(key: string): Promise<any> {
  if (key && !googleFailed) {
    try { return await loadGoogleMaps(key); } catch { /* no key / refused / offline → OpenStreetMap */ }
  }
  return osmMaps();
}
