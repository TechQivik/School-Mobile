import { Routes } from '@angular/router';
import { aiGuard, authGuard, familyMatch, guestGuard, schoolAdminGuard, schoolGuard, superAdminGuard } from './core/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./pages/login/login.page').then((m) => m.LoginPage) },

  // School users: admin, teacher, parent, student
  // Parents & students: colourful home, Ask Qivi (AI) and Play & Learn
  { path: 'home', canMatch: [familyMatch], canActivate: [schoolGuard], loadComponent: () => import('./pages/family/family-home.page').then((m) => m.FamilyHomePage) },
  { path: 'ai', canActivate: [aiGuard], loadComponent: () => import('./pages/family/ai-chat.page').then((m) => m.AiChatPage) },
  { path: 'learn', canActivate: [schoolGuard], loadComponent: () => import('./pages/family/learn.page').then((m) => m.LearnPage) },
  { path: 'learn/math', canActivate: [schoolGuard], loadComponent: () => import('./pages/family/games/math.page').then((m) => m.MathPage) },
  { path: 'learn/quiz', canActivate: [aiGuard], loadComponent: () => import('./pages/family/games/quiz.page').then((m) => m.QuizPage) },
  { path: 'learn/words', canActivate: [aiGuard], loadComponent: () => import('./pages/family/games/words.page').then((m) => m.WordsPage) },
  { path: 'learn/helper', canActivate: [aiGuard], loadComponent: () => import('./pages/family/games/helper.page').then((m) => m.HelperPage) },

  { path: 'home', canActivate: [schoolGuard], loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage) },
  { path: 'attendance', canActivate: [schoolGuard], loadComponent: () => import('./pages/attendance/attendance.page').then((m) => m.AttendancePage) },
  { path: 'm/:key', canActivate: [schoolGuard], loadComponent: () => import('./pages/module-list/module-list.page').then((m) => m.ModuleListPage) },
  { path: 'm/:key/new', canActivate: [schoolGuard], loadComponent: () => import('./pages/module-form/module-form.page').then((m) => m.ModuleFormPage) },
  { path: 'm/:key/:id', canActivate: [schoolGuard], loadComponent: () => import('./pages/module-detail/module-detail.page').then((m) => m.ModuleDetailPage) },

  // School Admin: create / block logins for teachers, parents and students
  { path: 'users', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/users/users.page').then((m) => m.UsersPage) },
  { path: 'users/new', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/users/user-form.page').then((m) => m.UserFormPage) },

  // Super Admin
  { path: 'admin', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/admin-dashboard.page').then((m) => m.AdminDashboardPage) },
  { path: 'admin/schools', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/schools.page').then((m) => m.SchoolsPage) },
  { path: 'admin/schools/new', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/school-form.page').then((m) => m.SchoolFormPage) },
  { path: 'admin/plans', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/plans.page').then((m) => m.PlansPage) },
  { path: 'admin/plans/new', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/plan-form.page').then((m) => m.PlanFormPage) },
  { path: 'admin/plans/:id', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/plan-form.page').then((m) => m.PlanFormPage) },
  { path: 'admin/subscriptions', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/subscriptions.page').then((m) => m.SubscriptionsPage) },

  { path: 'profile', canActivate: [authGuard], loadComponent: () => import('./pages/profile/profile.page').then((m) => m.ProfilePage) },
  { path: '**', redirectTo: 'home' },
];
