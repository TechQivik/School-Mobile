import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { findModule } from './modules';

// Note: inject() must run before any `await`, so services are grabbed first.

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  return user ? true : router.parseUrl('/login');
};

export const superAdminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  if (!user) return router.parseUrl('/login');
  return user.role === 'SUPER_ADMIN' ? true : router.parseUrl('/home');
};

export const schoolGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  if (!user) return router.parseUrl('/login');
  if (auth.user()?.subscriptionExpired) return router.parseUrl('/billing'); // plan over: only Plan & billing
  if (user.role === 'DRIVER') return router.parseUrl('/driver');             // bus driver: only the trip screen
  if (user.role === 'ATTENDANT') return router.parseUrl('/crew');            // bus attendant: boarding + SOS screen
  if (user.role === 'TRANSPORT_MANAGER' && !/^\/(logistics|transport|profile|notifications|m\/notifications)/.test(state?.url || '')) return router.parseUrl('/logistics');
  return user.role !== 'SUPER_ADMIN' ? true : router.parseUrl('/admin');
};

/** Bus attendant's screen (Transport Logistics): the route's students, ID-card scans, SOS. */
export const crewGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  if (!user) return router.parseUrl('/login');
  return user.role === 'ATTENDANT' || user.role === 'DRIVER' ? true : router.parseUrl(auth.homeUrl());
};

/** Transport Logistics overview: School Admin and Transport Manager, when the school has the add-on. */
export const logisticsGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  if (!user) return router.parseUrl('/login');
  return ['SCHOOL_ADMIN', 'TRANSPORT_MANAGER'].includes(user.role) && auth.modules().has('LOGISTICS') ? true : router.parseUrl(auth.homeUrl());
};

/** Bus driver's trip screen (Driver logins only). */
export const driverGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  if (!user) return router.parseUrl('/login');
  return user.role === 'DRIVER' ? true : router.parseUrl(auth.homeUrl());
};

/** A module screen opened by its address: closed when the role's settings take away View (menus already hide it). */
export const moduleViewGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!(await auth.restore())) return router.parseUrl('/login');
  const key = findModule(route.paramMap.get('key'))?.moduleKey;
  const rights = key ? auth.permissions()?.[key] : undefined;
  return Array.isArray(rights) && !rights.includes('view') ? router.parseUrl(auth.homeUrl()) : true;
};

/** Plan & billing: the School Admin, also when the plan has expired. */
export const billingGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  if (!user) return router.parseUrl('/login');
  return user.role === 'SCHOOL_ADMIN' ? true : router.parseUrl(auth.homeUrl());
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  return user ? router.parseUrl(auth.homeUrl()) : true;
};

export const schoolAdminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  if (!user) return router.parseUrl('/login');
  if (auth.user()?.subscriptionExpired) return router.parseUrl('/billing');
  return user.role === 'SCHOOL_ADMIN' ? true : router.parseUrl(auth.homeUrl());
};

/** Matches only for parents and students, so they get the family Home / AI / Learn screens. */
export const familyMatch: CanMatchFn = async () => {
  const auth = inject(AuthService);
  const user = await auth.restore();
  return user?.role === 'PARENT' || user?.role === 'STUDENT';
};

/** Opens AI pages only when the school's plan includes the AI Assistant. */
export const aiGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = await auth.restore();
  if (!user) return router.parseUrl('/login');
  if (user.role === 'SUPER_ADMIN') return router.parseUrl('/admin');
  if (!auth.modules().size) await auth.loadModules();
  return auth.modules().has('AI_ASSISTANT') ? true : router.parseUrl('/home');
};
