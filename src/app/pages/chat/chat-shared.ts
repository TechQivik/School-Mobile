/** Shared helpers for the chat screens. */
export const CHAT_LANGS: [string, string][] = [['en', 'English'], ['ta', 'தமிழ் Tamil'], ['hi', 'हिंदी Hindi'], ['te', 'తెలుగు Telugu'], ['ml', 'മലയാളം Malayalam'], ['kn', 'ಕನ್ನಡ Kannada']];
const KEY = 'tq-chat-langs';
export function chatLangs(): { read: string; write: string } {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { read: v.read || 'ta', write: v.write || 'en' }; } catch { return { read: 'ta', write: 'en' }; }
}
export function saveChatLangs(v: { read: string; write: string }) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* */ } }
export const langName = (k: string) => (CHAT_LANGS.find((l) => l[0] === k)?.[1] || k).split(' ').pop()!;

/** "now", "5m", "3:40 pm", "Yesterday", "12 Dec". */
export function ago(d: any): string {
  if (!d) return '';
  const t = new Date(d), now = new Date(), diff = (now.getTime() - t.getTime()) / 1000;
  if (diff < 60) return 'now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (t.toDateString() === now.toDateString()) return t.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const y = new Date(now.getTime() - 864e5);
  if (t.toDateString() === y.toDateString()) return 'Yesterday';
  return t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
export function dayLabel(d: any): string {
  const t = new Date(d), now = new Date();
  if (t.toDateString() === now.toDateString()) return 'Today';
  if (t.toDateString() === new Date(now.getTime() - 864e5).toDateString()) return 'Yesterday';
  return t.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
