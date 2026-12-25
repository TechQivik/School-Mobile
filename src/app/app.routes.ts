import { Routes } from '@angular/router';
import { billingGuard, aiGuard, authGuard, driverGuard, familyMatch, guestGuard, schoolAdminGuard, schoolGuard, moduleViewGuard, superAdminGuard } from './core/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./pages/login/login.page').then((m) => m.LoginPage) },
  // School bus live tracking: driver's trip screen, parents' Track bus, staff's live map of all buses
  { path: 'driver', canActivate: [driverGuard], loadComponent: () => import('./pages/transport/driver.page').then((m) => m.DriverPage) },
  { path: 'consent', canActivate: [schoolGuard], loadComponent: () => import('./pages/profile/privacy.page').then((m) => m.PrivacyPage) },
  { path: 'privacy', canActivate: [schoolGuard], loadComponent: () => import('./pages/profile/privacy.page').then((m) => m.PrivacyPage) },
  { path: 'my-id-card', canActivate: [schoolGuard], loadComponent: () => import('./pages/profile/my-id-card.page').then((m) => m.MyIdCardPage) },
  { path: 'payslips', canActivate: [schoolGuard], loadComponent: () => import('./pages/profile/payslips.page').then((m) => m.PayslipsPage) },
  { path: 'smart-attendance', canActivate: [schoolGuard], loadComponent: () => import('./pages/attendance/smart-attendance.page').then((m) => m.SmartAttendancePage) },
  { path: 'home-location', canActivate: [schoolGuard], loadComponent: () => import('./pages/transport/home-location.page').then((m) => m.HomeLocationPage) },
  { path: 'track-bus', canActivate: [schoolGuard], loadComponent: () => import('./pages/transport/track-bus.page').then((m) => m.TrackBusPage) },
  { path: 'transport/live', canActivate: [schoolGuard], data: { admin: true }, loadComponent: () => import('./pages/transport/track-bus.page').then((m) => m.TrackBusPage) },

  // School users: admin, teacher, parent, student
  // Parents & students: colourful home, Ask Qivi (AI) and Play & Learn
  { path: 'home', canMatch: [familyMatch], canActivate: [schoolGuard], loadComponent: () => import('./pages/family/family-home.page').then((m) => m.FamilyHomePage) },
  { path: 'ai', canActivate: [aiGuard], loadComponent: () => import('./pages/family/ai-chat.page').then((m) => m.AiChatPage) },
  // Parent / student School Hub screens
  { path: 'child/attendance', canActivate: [schoolGuard], loadComponent: () => import('./pages/child/child-attendance.page').then((m) => m.ChildAttendancePage) },
  { path: 'child/fees', canActivate: [schoolGuard], loadComponent: () => import('./pages/child/child-fees.page').then((m) => m.ChildFeesPage) },
  { path: 'child/exams', canActivate: [schoolGuard], loadComponent: () => import('./pages/child/child-exams.page').then((m) => m.ChildExamsPage) },
  { path: 'child/timetable', canActivate: [schoolGuard], loadComponent: () => import('./pages/child/child-timetable.page').then((m) => m.ChildTimetablePage) },
  { path: 'child/homework', canActivate: [schoolGuard], loadComponent: () => import('./pages/child/child-homework.page').then((m) => m.ChildHomeworkPage) },
  { path: 'calendar', canActivate: [schoolGuard], loadComponent: () => import('./pages/child/calendar.page').then((m) => m.CalendarPage) },
  { path: 'learn', canActivate: [schoolGuard], loadComponent: () => import('./pages/family/learn.page').then((m) => m.LearnPage) },
  { path: 'learn/math', canActivate: [schoolGuard], loadComponent: () => import('./pages/family/games/math.page').then((m) => m.MathPage) },
  { path: 'learn/quiz', canActivate: [aiGuard], loadComponent: () => import('./pages/family/games/quiz.page').then((m) => m.QuizPage) },
  { path: 'learn/words', canActivate: [aiGuard], loadComponent: () => import('./pages/family/games/words.page').then((m) => m.WordsPage) },
  { path: 'learn/hangman', canActivate: [aiGuard], loadComponent: () => import('./pages/family/games/hangman.page').then((m) => m.HangmanPage) },
  { path: 'learn/memory', canActivate: [schoolGuard], loadComponent: () => import('./pages/family/games/memory.page').then((m) => m.MemoryPage) },
  { path: 'learn/tables', canActivate: [schoolGuard], loadComponent: () => import('./pages/family/games/tables.page').then((m) => m.TablesPage) },
  { path: 'learn/patterns', canActivate: [schoolGuard], loadComponent: () => import('./pages/family/games/patterns.page').then((m) => m.PatternsPage) },
  { path: 'learn/leaderboard', canActivate: [schoolGuard], loadComponent: () => import('./pages/family/leaderboard.page').then((m) => m.LeaderboardPage) },
  { path: 'weekly-report', canActivate: [aiGuard], loadComponent: () => import('./pages/family/weekly-report.page').then((m) => m.WeeklyReportPage) },
  { path: 'parent-tools', canActivate: [aiGuard], loadComponent: () => import('./pages/family/parent-tools.page').then((m) => m.ParentToolsPage) },
  { path: 'exams/marks', canActivate: [schoolGuard], loadComponent: () => import('./pages/exams/marks.page').then((m) => m.MarksPage) },
  { path: 'exams/results', canActivate: [schoolGuard], loadComponent: () => import('./pages/exams/results.page').then((m) => m.ResultsPage) },
  { path: 'question-papers', canActivate: [schoolGuard], loadComponent: () => import('./pages/exams/question-papers.page').then((m) => m.QuestionPapersPage) },
  { path: 'report-card-design', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/exams/report-design.page').then((m) => m.ReportDesignPage) },
  { path: 'teacher-tools', canActivate: [aiGuard], loadComponent: () => import('./pages/school/teacher-tools.page').then((m) => m.TeacherToolsPage) },
  { path: 'learn/helper', canActivate: [aiGuard], loadComponent: () => import('./pages/family/games/helper.page').then((m) => m.HelperPage) },

  { path: 'home', canActivate: [schoolGuard], loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage) },
  { path: 'attendance', canActivate: [schoolGuard], loadComponent: () => import('./pages/attendance/attendance.page').then((m) => m.AttendancePage) },
  { path: 'attendance/staff', canActivate: [schoolGuard], data: { type: 'STAFF' }, loadComponent: () => import('./pages/attendance/attendance.page').then((m) => m.AttendancePage) },
  // weekly class timetable grid (same as the website's Class timetable) instead of the plain period list
  { path: 'm/ai-learning', canMatch: [familyMatch], canActivate: [aiGuard], loadComponent: () => import('./pages/ailearn/ai-learn.page').then((m) => m.AiLearnPage) },
  { path: 'm/ai-learning', canActivate: [aiGuard], loadComponent: () => import('./pages/ailearn/ai-learn-class.page').then((m) => m.AiLearnClassPage) },
  { path: 'm/chat', canActivate: [schoolGuard], loadComponent: () => import('./pages/chat/chat-list.page').then((m) => m.ChatListPage) },
  { path: 'chat/:id', canActivate: [schoolGuard], loadComponent: () => import('./pages/chat/chat.page').then((m) => m.ChatPage) },
  { path: 'x/:moduleKey', canActivate: [schoolGuard], loadComponent: () => import('./pages/school/custom-screen.page').then((m) => m.CustomScreenPage) },
  { path: 'x/:moduleKey/:screenKey', canActivate: [schoolGuard], loadComponent: () => import('./pages/school/custom-screen.page').then((m) => m.CustomScreenPage) },
  { path: 'm/feedback', canActivate: [schoolGuard], loadComponent: () => import('./pages/school/feedback.page').then((m) => m.FeedbackPage) },
  { path: 'm/timetable', canActivate: [schoolGuard], loadComponent: () => import('./pages/school/timetable.page').then((m) => m.TimetablePage) },
  { path: 'm/:key', canActivate: [schoolGuard, moduleViewGuard], loadComponent: () => import('./pages/module-list/module-list.page').then((m) => m.ModuleListPage) },
  { path: 'm/:key/import', canActivate: [schoolGuard, moduleViewGuard], loadComponent: () => import('./pages/module-list/bulk-import.page').then((m) => m.BulkImportPage) },
  { path: 'm/:key/new', canActivate: [schoolGuard, moduleViewGuard], loadComponent: () => import('./pages/module-form/module-form.page').then((m) => m.ModuleFormPage) },
  { path: 'm/:key/:id/edit', canActivate: [schoolGuard, moduleViewGuard], loadComponent: () => import('./pages/module-form/module-form.page').then((m) => m.ModuleFormPage) },
  { path: 'm/:key/:id', canActivate: [schoolGuard, moduleViewGuard], loadComponent: () => import('./pages/module-detail/module-detail.page').then((m) => m.ModuleDetailPage) },

  // School Admin: create / block logins for teachers, parents and students
  { path: 'users', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/users/users.page').then((m) => m.UsersPage) },
  { path: 'users/new', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/users/user-form.page').then((m) => m.UserFormPage) },

  // School Admin: settings, reports, branches, teacher permissions
  { path: 'school-settings', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/school/school-settings.page').then((m) => m.SchoolSettingsPage) },
  { path: 'billing', canActivate: [billingGuard], loadComponent: () => import('./pages/payments/billing.page').then((m) => m.BillingPage) },
  { path: 'online-payments', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/payments/online-payments.page').then((m) => m.OnlinePaymentsPage) },
  { path: 'promotion', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/school/promotion.page').then((m) => m.PromotionPage) },
  { path: 'reports', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/school/reports.page').then((m) => m.SchoolReportsPage) },
  { path: 'branches', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/school/branches.page').then((m) => m.BranchesPage) },
  { path: 'teacher-access', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/shared/teacher-access.page').then((m) => m.TeacherAccessPage) },
  { path: 'roles', canActivate: [schoolAdminGuard], loadComponent: () => import('./pages/shared/roles.page').then((m) => m.RolesPage) },

  // Super Admin
  { path: 'admin', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/admin-dashboard.page').then((m) => m.AdminDashboardPage) },
  { path: 'admin/schools', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/schools.page').then((m) => m.SchoolsPage) },
  { path: 'admin/schools/new', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/school-form.page').then((m) => m.SchoolFormPage) },
  { path: 'admin/modules', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/modules.page').then((m) => m.ModulesMasterPage) },
  { path: 'admin/modules/:id', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/module-screens.page').then((m) => m.ModuleScreensPage) },
  { path: 'admin/plans', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/plans.page').then((m) => m.PlansPage) },
  { path: 'admin/plans/new', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/plan-form.page').then((m) => m.PlanFormPage) },
  { path: 'admin/plans/:id', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/plan-form.page').then((m) => m.PlanFormPage) },
  { path: 'admin/users', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/admin-users.page').then((m) => m.AdminUsersPage) },
  { path: 'admin/teacher-access', canActivate: [superAdminGuard], data: { platform: true }, loadComponent: () => import('./pages/shared/teacher-access.page').then((m) => m.TeacherAccessPage) },
  { path: 'admin/roles', canActivate: [superAdminGuard], data: { platform: true }, loadComponent: () => import('./pages/shared/roles.page').then((m) => m.RolesPage) },
  { path: 'admin/reports', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/platform-reports.page').then((m) => m.PlatformReportsPage) },
  { path: 'admin/settings', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/platform-settings.page').then((m) => m.PlatformSettingsPage) },
  { path: 'admin/subscriptions', canActivate: [superAdminGuard], loadComponent: () => import('./pages/admin/subscriptions.page').then((m) => m.SubscriptionsPage) },

  { path: 'profile', canActivate: [authGuard], loadComponent: () => import('./pages/profile/profile.page').then((m) => m.ProfilePage) },
  { path: '**', redirectTo: 'home' },
];
