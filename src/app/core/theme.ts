/**
 * The school's colour template (chosen by the Super Admin on the website: Blue, Green, Violet, Rose or Amber,
 * with an optional button colour). Applied to the app's headers, buttons and highlights after sign-in.
 */
const PALETTES: Record<string, { navy: string; main: string; light: string }> = {
  BLUE: { navy: '#0b1740', main: '#1447e6', light: '#1ea7ff' },
  GREEN: { navy: '#062d24', main: '#0c946c', light: '#26c6a0' },
  VIOLET: { navy: '#24144b', main: '#6845c2', light: '#b49aff' },
  ROSE: { navy: '#451528', main: '#b83a67', light: '#f2769d' },
  AMBER: { navy: '#422409', main: '#b36a0b', light: '#e5a331' },
};
const hex = /^#[0-9a-f]{6}$/i;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const shade = (h: string, f: number) => '#' + rgb(h).map((c) => Math.max(0, Math.min(255, Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f))).toString(16).padStart(2, '0')).join('');

export function applySchoolTheme(theme?: string, branding?: { buttonColor?: string } | null) {
  const p = PALETTES[String(theme || 'BLUE').toUpperCase()] || PALETTES['BLUE'];
  const main = branding?.buttonColor && hex.test(branding.buttonColor) ? branding.buttonColor : p.main;
  const root = document.documentElement.style;
  const set = (k: string, v: string) => root.setProperty(k, v);
  set('--tq-navy', p.navy);
  set('--tq-blue', main);
  set('--tq-cyan', p.light);
  set('--tq-gradient', `linear-gradient(135deg, ${p.navy} 0%, ${main} 58%, ${p.light} 100%)`);
  set('--ion-color-primary', main);
  set('--ion-color-primary-rgb', rgb(main).join(', '));
  set('--ion-color-primary-shade', shade(main, -0.12));
  set('--ion-color-primary-tint', shade(main, 0.1));
  document.documentElement.dataset['schoolTheme'] = String(theme || 'BLUE').toUpperCase();
}

/** Back to the TechQivik blue (signed out / Super Admin). */
export function resetSchoolTheme() { applySchoolTheme('BLUE'); delete document.documentElement.dataset['schoolTheme']; }
