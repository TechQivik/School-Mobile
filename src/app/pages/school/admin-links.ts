import { ONLINE_PAYMENTS } from '../../core/features';
/** School Admin extra screens (menu + home tiles). Each shows only when it makes sense for the plan. */
export function adminLinks(modules: Set<string>, perms: Record<string, string[]> | null = null): { title: string; url: string; icon: string }[] {
  const list: { title: string; url: string; icon: string }[] = [];
  // Hidden when the Super Admin switched off "View" for the School Admin (same as the website menu).
  const see = (m: string) => modules.has(m) && (!perms?.[m] || perms[m].includes('view'));
  if (modules.has('STUDENTS') && (!perms?.['STUDENTS'] || perms['STUDENTS'].includes('edit'))) list.push({ title: 'Student promotion', url: '/promotion', icon: 'trending-up-outline' });
  if (see('REPORTS')) list.push({ title: 'Reports', url: '/reports', icon: 'stats-chart-outline' });
  if (see('MULTI_BRANCH')) list.push({ title: 'Branches', url: '/branches', icon: 'git-branch-outline' });
  if (see('EXAMS')) list.push({ title: 'Report card design', url: '/report-card-design', icon: 'color-palette-outline' });
  list.push({ title: 'Roles & access', url: '/roles', icon: 'shield-checkmark-outline' });
  list.push({ title: 'Teacher access', url: '/teacher-access', icon: 'person-circle-outline' });
  if (ONLINE_PAYMENTS && see('FEES')) list.push({ title: 'Online payments', url: '/online-payments', icon: 'card-outline' });
  if (ONLINE_PAYMENTS) list.push({ title: 'Plan & billing', url: '/billing', icon: 'wallet-outline' });
  list.push({ title: 'School settings', url: '/school-settings', icon: 'settings-outline' });
  return list;
}

/** Exam screens for the School Admin and teachers (menu). */
export function examLinks(modules: Set<string>, perms: Record<string, string[]> | null, admin: boolean): { title: string; url: string; icon: string }[] {
  if (!modules.has('EXAMS')) return [];
  const can = (m: string, a: string) => (admin ? !perms?.[m] || perms[m].includes(a) : !!perms?.[m]?.includes(a));
  const list: { title: string; url: string; icon: string }[] = [];
  if (can('MARKS', 'view')) list.push({ title: 'Marks entry', url: '/exams/marks', icon: 'create-outline' });
  if (can('EXAMS', 'view')) list.push({ title: 'Results & report cards', url: '/exams/results', icon: 'ribbon-outline' });
  if (modules.has('AI_ASSISTANT') && can('QUESTION_PAPERS', 'view')) list.push({ title: 'AI question papers', url: '/question-papers', icon: 'sparkles-outline' });
  return list;
}
