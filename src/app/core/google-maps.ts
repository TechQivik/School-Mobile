// Loads the Google Maps JavaScript API once, with the key the school's server gives (Hostinger env GOOGLE_MAPS_KEY).
// The key is never stored in the app's code or GitHub.
let loading: Promise<any> | null = null;

export function loadGoogleMaps(key: string): Promise<any> {
  const w = window as any;
  if (w.google?.maps?.Map) return Promise.resolve(w.google.maps);
  if (!key) return Promise.reject(new Error('NO_KEY'));
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    w.__tqMapsReady = () => resolve(w.google.maps);
    w.gm_authFailure = () => reject(new Error('Google Maps key was refused. Check the key and its allowed apps / websites.'));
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
