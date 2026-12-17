/** Shared bits for AI Learning screens. */
export const LANG_CHIPS: [string, string][] = [['en', 'English'], ['ta', 'தமிழ்'], ['hi', 'हिंदी'], ['te', 'తెలుగు'], ['ml', 'മലയാളം'], ['kn', 'ಕನ್ನಡ']];
export const LANG_KEY = 'tq-ailearn-lang';
export function savedLang(): string {
  try { const v = localStorage.getItem(LANG_KEY); return LANG_CHIPS.some(([k]) => k === v) ? v! : 'en'; } catch { return 'en'; }
}
export function saveLang(v: string) { try { localStorage.setItem(LANG_KEY, v); } catch { /* private mode */ } }

/** The 10 ways to explain again (same keys as the server). */
export const STYLES: { key: string; label: string; icon: string }[] = [
  { key: 'simple', label: 'Simpler words', icon: '🧒' }, { key: 'story', label: 'As a story', icon: '📖' }, { key: 'example', label: 'Examples', icon: '🍎' },
  { key: 'picture', label: 'Picture steps', icon: '🖼️' }, { key: 'game', label: 'As a game', icon: '🎲' }, { key: 'analogy', label: 'Compare it', icon: '🔁' },
  { key: 'steps', label: 'Step by step', icon: '🪜' }, { key: 'qa', label: 'Q & A', icon: '💬' }, { key: 'rhyme', label: 'Rhyme / song', icon: '🎵' },
  { key: 'reallife', label: 'Real life in India', icon: '🇮🇳' },
];
export const styleOf = (k: string) => STYLES.find((s) => s.key === k) || STYLES[0];
export const LETTERS = ['A', 'B', 'C', 'D', 'E'];
