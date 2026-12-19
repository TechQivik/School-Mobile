import { SCHOOL_MODULES } from './modules';

/** Module keys the app already has screens for (anything else is an "Additional module"). */
const BUILT_IN = new Set([...SCHOOL_MODULES.map((m) => m.moduleKey).filter(Boolean) as string[],
  'STUDENT_ATTENDANCE', 'STAFF_ATTENDANCE', 'MARKS', 'QUESTION_PAPERS', 'REPORTS', 'MULTI_BRANCH', 'AI_ASSISTANT', 'CLASSES', 'CHAT', 'FEEDBACK',
  'ACADEMIC_YEAR', 'AI_LEARNING', 'GROUPS', 'SUBJECTS', 'EXTRA_SESSIONS', 'VISITORS', 'GATE_PASSES', 'MAINTENANCE']);

export const humanize = (k: string) => String(k || '').toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const normLabel = (v: any) => {
  const n = String(v || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return n.endsWith('ies') ? `${n.slice(0, -3)}y` : n.endsWith('s') && !n.endsWith('ss') ? n.slice(0, -1) : n;
};

/** Active screens of a module, skipping repeats and names the app already shows for that module. */
export function uniqueScreens(moduleKey: string, screens: any[] = []) {
  const builtIn = new Set(SCHOOL_MODULES.filter((m) => m.moduleKey === moduleKey).map((m) => normLabel(m.title)));
  const keys = new Set<string>(), names = new Set<string>();
  return screens.filter((s) => {
    const k = String(s.key || '').toUpperCase(), n = normLabel(s.name);
    if (!s.isActive || !k || !n || builtIn.has(n) || keys.has(k) || names.has(n)) return false;
    keys.add(k); names.add(n); return true;
  });
}

type Link = { title: string; url: string; icon: string };
export function customMenu(mods: Set<string>, perms: Record<string, string[]> | null, labels: Record<string, string>, screens: Record<string, any[]>, role?: string): { label: string; items: Link[] }[] {
  if (!role || role === 'SUPER_ADMIN') return [];
  const canView = (k: string) => (perms?.[k] ?? (role === 'SCHOOL_ADMIN' ? ['view'] : [])).includes('view');
  const out: { label: string; items: Link[] }[] = [];
  for (const k of mods) {
    if (!canView(k)) continue;
    const list = uniqueScreens(k, screens[k]);
    if (list.length) out.push({ label: labels[k] || humanize(k), items: list.map((s) => ({ title: s.name, url: `/x/${encodeURIComponent(k)}/${encodeURIComponent(s.key)}`, icon: 'apps-outline' })) });
  }
  const custom = [...mods].filter((k) => !BUILT_IN.has(k) && !(screens[k] || []).length && canView(k));
  if (custom.length) out.push({ label: 'Additional modules', items: custom.map((k) => ({ title: labels[k] || humanize(k), url: `/x/${encodeURIComponent(k)}`, icon: 'cube-outline' })) });
  return out;
}
