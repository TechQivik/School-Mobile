/**
 * Today's AI brief is made only when the user taps for it, then kept on the phone for the rest of the day
 * (per person, child and language), so opening Home never waits for the AI.
 */
const PREFIX = 'tq-brief:';
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10); // India date

export function getBrief<T = any>(who: string, lang: string): T | null {
  try {
    const raw = localStorage.getItem(`${PREFIX}${who}:${lang}`);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v.day === today() ? (v.data as T) : null;
  } catch { return null; }
}
export function setBrief(who: string, lang: string, data: unknown) {
  try { localStorage.setItem(`${PREFIX}${who}:${lang}`, JSON.stringify({ day: today(), data })); } catch { /* storage full */ }
}
/** Signed out / someone else signed in: remove every saved brief. */
export function clearBriefs() {
  try { Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k)); } catch { /* */ }
}
