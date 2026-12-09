import type { Role } from './auth.service';

// One entry = one working screen (list, search, details, create, delete) against /school/<path>.
// moduleKey / readRoles / writeRoles mirror the backend (src/routes/school-modules.routes.js),
// so the app only shows what the server will actually allow.
export type FieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox' | 'ref' | 'lines';
/** 'ref' fields are picked from a list instead of typing a database ID. */
export type RefSource = 'classes' | 'students' | 'academic-years' | 'subjects' | 'teachers';
export interface Field {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  required?: boolean;
  ref?: RefSource;
  /** For 'lines' fields: the columns of each repeating row (e.g. fee components). */
  sub?: Field[];
}
export type PermAction = 'view' | 'create' | 'edit' | 'delete';
/** Extra buttons on a record (approve leave, record payment …), handled by the details screen. */
export type RecordAction = 'decide-leave' | 'enroll' | 'publish' | 'generate' | 'pay';
export interface SchoolModule {
  key: string;
  title: string;
  icon: string;
  path: string;
  moduleKey: string;
  readRoles: Role[];
  writeRoles: Role[];
  /** Who may edit (defaults to writeRoles). */
  editRoles?: Role[];
  /** Hide the + button (records are created by a server action instead). */
  noCreate?: boolean;
  /** Fields shown when editing, if different from the add form. */
  editFields?: Field[];
  actions?: RecordAction[];
  titleField: string;
  subtitleFields: string[];
  badgeField?: string;
  fields: Field[];
  /** Instead of an add form, the + button runs a server action (e.g. "Run payroll for a month"). */
  runAction?: { label: string; path: string; bodyKey: string; prompt: string; placeholder: string; pattern?: RegExp; hint?: string };
}

const STAFF: Role[] = ['SCHOOL_ADMIN', 'TEACHER'];
const ADMIN: Role[] = ['SCHOOL_ADMIN'];
const ALL: Role[] = ['SCHOOL_ADMIN', 'TEACHER', 'PARENT', 'STUDENT'];
const f = (key: string, label: string, type: FieldType = 'text', options?: string[], required = false): Field => ({ key, label, type, options, required });
const req = (key: string, label: string, type: FieldType = 'text', options?: string[]) => f(key, label, type, options, true);
const ref = (key: string, label: string, source: RefSource, required = false): Field => ({ key, label, type: 'ref', ref: source, required });
const lines = (key: string, label: string, sub: Field[]): Field => ({ key, label, type: 'lines', sub });

/** Where each pick-list gets its options, and how an option is shown. */
export const REF_SOURCES: Record<RefSource, { path: string; label: (x: any) => string; empty: string }> = {
  classes: { path: '/school/classes', label: (c) => `${c.name}${c.section ? ' - ' + c.section : ''}`, empty: 'No classes yet. Add one in Classes first.' },
  students: { path: '/school/students', label: (s) => `${s.name}${s.admissionNo ? ' (' + s.admissionNo + ')' : ''}`, empty: 'No students yet. Add one in Students first.' },
  'academic-years': { path: '/school/academic-years', label: (y) => `${y.name}${y.isCurrent ? ' (current)' : ''}`, empty: 'No academic years yet. Open Academic years in the menu and add one first (e.g. 2026-27).' },
  subjects: { path: '/school/subjects', label: (x) => `${x.name}${x.code ? ' (' + x.code + ')' : ''}`, empty: 'No subjects yet. Add one in Subjects first.' },
  teachers: { path: '/school/teachers', label: (t) => `${t.name}${t.staffId ? ' (' + t.staffId + ')' : ''}`, empty: 'No teachers yet. Add one in Teachers first.' },
};
/** Record fields that point to another record, so screens can show a name instead of an ID. */
export const REF_KEYS: Record<string, RefSource> = {
  classId: 'classes', studentId: 'students', academicYearId: 'academic-years', subjectId: 'subjects', teacherId: 'teachers', classTeacherId: 'teachers',
};

export const SCHOOL_MODULES: SchoolModule[] = [
  { key: 'notifications', title: 'Announcements', icon: 'megaphone-outline', path: 'notifications', moduleKey: 'NOTIFICATIONS', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'title', subtitleFields: ['body'], badgeField: 'audience',
    fields: [req('title', 'Title'), f('body', 'Message', 'textarea'), f('audience', 'Audience', 'select', ['ALL', 'PARENTS', 'TEACHERS', 'CLASS']), ref('classId', 'Class (only if audience is CLASS)', 'classes')] },
  { key: 'homework', title: 'Homework', icon: 'book-outline', path: 'homework', moduleKey: 'HOMEWORK', readRoles: ALL, writeRoles: STAFF,
    titleField: 'title', subtitleFields: ['description', 'dueDate'],
    fields: [ref('classId', 'Class', 'classes', true), ref('subjectId', 'Subject', 'subjects'), req('title', 'Title'), f('description', 'Instructions', 'textarea'), f('dueDate', 'Due date', 'date')] },
  { key: 'daily-activities', title: 'Daily activities', icon: 'color-palette-outline', path: 'daily-activities', moduleKey: 'DAILY_ACTIVITIES', readRoles: ALL, writeRoles: STAFF,
    titleField: 'title', subtitleFields: ['notes', 'date'],
    fields: [ref('classId', 'Class', 'classes', true), req('title', 'Title'), f('date', 'Date', 'date'), f('notes', 'Notes', 'textarea')] },
  { key: 'leaves', title: 'Leave', icon: 'calendar-clear-outline', path: 'leaves', moduleKey: 'LEAVE', readRoles: ALL, writeRoles: ['SCHOOL_ADMIN', 'TEACHER', 'PARENT'], editRoles: STAFF, actions: ['decide-leave'],
    titleField: 'reason', subtitleFields: ['fromDate', 'toDate', 'applicantType'], badgeField: 'status',
    fields: [req('applicantType', 'Applicant', 'select', ['STUDENT', 'STAFF']), req('applicantId', 'Student / staff ID'), req('fromDate', 'From', 'date'), req('toDate', 'To', 'date'), req('reason', 'Reason', 'textarea')] },
  { key: 'timetable', title: 'Timetable', icon: 'time-outline', path: 'timetable', moduleKey: 'TIMETABLE', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'startTime', subtitleFields: ['day', 'period', 'endTime'],
    fields: [ref('classId', 'Class', 'classes', true), req('day', 'Day (1 = Monday … 7)', 'number'), req('period', 'Period', 'number'), f('startTime', 'Start (09:00)'), f('endTime', 'End (09:45)'), ref('subjectId', 'Subject', 'subjects'), ref('teacherId', 'Teacher', 'teachers')] },
  { key: 'exams', title: 'Examinations', icon: 'school-outline', path: 'exams', moduleKey: 'EXAMS', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['term', 'startDate'], badgeField: 'published',
    fields: [req('name', 'Exam name'), ref('classId', 'Class', 'classes', true), f('term', 'Term'), f('startDate', 'Start', 'date'), f('endDate', 'End', 'date'),
      lines('schedule', 'Subjects & marks', [ref('subjectId', 'Subject', 'subjects'), f('date', 'Date', 'date'), f('maxMarks', 'Max marks', 'number'), f('passMarks', 'Pass marks', 'number')])],
    actions: ['publish'] },
  { key: 'fee-invoices', title: 'Fees', icon: 'wallet-outline', path: 'fee-invoices', moduleKey: 'FEES', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'title', subtitleFields: ['amount', 'dueDate'], badgeField: 'status',
    fields: [ref('studentId', 'Student', 'students', true), req('title', 'Title'), req('amount', 'Amount (₹)', 'number'), f('discount', 'Discount (₹)', 'number'), f('dueDate', 'Due date', 'date')],
    actions: ['pay'] },
  { key: 'events', title: 'Events', icon: 'sparkles-outline', path: 'events', moduleKey: 'EVENTS', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['date', 'description'],
    fields: [req('name', 'Event'), f('date', 'Date', 'date'), f('description', 'Description', 'textarea')] },
  { key: 'meetings', title: 'Meetings', icon: 'videocam-outline', path: 'meetings', moduleKey: 'MEETINGS', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'title', subtitleFields: ['scheduledAt', 'link'],
    fields: [req('title', 'Title'), f('scheduledAt', 'When', 'date'), f('link', 'Meeting link')] },
  { key: 'transport', title: 'Transport', icon: 'bus-outline', path: 'transport-routes', moduleKey: 'TRANSPORT', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['vehicleNo', 'driverName', 'driverPhone'],
    fields: [req('name', 'Route'), f('vehicleNo', 'Vehicle no'), f('driverName', 'Driver'), f('driverPhone', 'Driver phone'), f('monthlyFee', 'Monthly fee (₹)', 'number')] },
  { key: 'portfolio', title: 'Portfolio', icon: 'ribbon-outline', path: 'portfolio', moduleKey: 'PORTFOLIO', readRoles: ALL, writeRoles: STAFF,
    titleField: 'title', subtitleFields: ['category', 'date'],
    fields: [ref('studentId', 'Student', 'students', true), f('category', 'Category'), req('title', 'Title'), f('description', 'Description', 'textarea'), f('date', 'Date', 'date')] },
  { key: 'students', title: 'Students', icon: 'people-outline', path: 'students', moduleKey: 'STUDENTS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['admissionNo', 'rollNo'], badgeField: 'status',
    fields: [req('admissionNo', 'Admission no'), req('name', 'Name'), f('dob', 'Date of birth', 'date'), f('gender', 'Gender', 'select', ['MALE', 'FEMALE', 'OTHER']), ref('classId', 'Class', 'classes', true), f('rollNo', 'Roll no'), f('bloodGroup', 'Blood group'), f('status', 'Status', 'select', ['ACTIVE', 'TC_ISSUED', 'ALUMNI']), f('address', 'Address', 'textarea')] },
  { key: 'teachers', title: 'Teachers', icon: 'person-outline', path: 'teachers', moduleKey: 'TEACHERS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['staffId', 'phone'],
    fields: [req('staffId', 'Staff ID'), req('name', 'Name'), f('phone', 'Phone'), f('email', 'Email'), f('qualification', 'Qualification'), f('joiningDate', 'Joining date', 'date'), f('basicSalary', 'Basic salary', 'number')] },
  { key: 'parents', title: 'Parents', icon: 'home-outline', path: 'parents', moduleKey: 'PARENTS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['phone', 'email'],
    fields: [req('name', 'Name'), req('phone', 'Phone'), f('email', 'Email'), f('occupation', 'Occupation')] },
  { key: 'classes', title: 'Classes', icon: 'grid-outline', path: 'classes', moduleKey: 'STUDENTS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['section', 'board', 'capacity'],
    fields: [req('name', 'Class'), f('section', 'Section'), req('board', 'Board', 'select', ['MATRIC', 'CBSE', 'ICSE', 'ISC', 'STATE', 'IGCSE']), ref('academicYearId', 'Academic year', 'academic-years', true), ref('classTeacherId', 'Class teacher', 'teachers'), f('capacity', 'Capacity', 'number')] },
  { key: 'subjects', title: 'Subjects', icon: 'library-outline', path: 'subjects', moduleKey: 'STUDENTS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['code', 'maxMarks'],
    fields: [req('name', 'Subject'), f('code', 'Code'), ref('classId', 'Class', 'classes'), ref('teacherId', 'Teacher', 'teachers'), f('maxMarks', 'Max marks', 'number')] },
  { key: 'admissions', title: 'Admissions', icon: 'document-text-outline', path: 'admissions', moduleKey: 'ADMISSIONS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'applicantName', subtitleFields: ['appliedClass', 'phone'], badgeField: 'status',
    fields: [req('applicantName', 'Applicant'), f('dob', 'Date of birth', 'date'), f('appliedClass', 'Applied class'), f('guardianName', 'Guardian'), f('phone', 'Phone'), f('status', 'Status', 'select', ['APPLIED', 'SHORTLISTED', 'APPROVED', 'REJECTED'])],
    actions: ['enroll'] },
  { key: 'inventory', title: 'Inventory', icon: 'cube-outline', path: 'inventory', moduleKey: 'INVENTORY', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['category', 'quantity'],
    fields: [req('name', 'Item'), f('category', 'Category'), f('quantity', 'Quantity', 'number'), f('minStock', 'Minimum stock', 'number'), f('unit', 'Unit')] },
  { key: 'academic-years', title: 'Academic years', icon: 'calendar-outline', path: 'academic-years', moduleKey: 'ACADEMIC_YEAR', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['startDate', 'endDate'], badgeField: 'isCurrent',
    fields: [req('name', 'Name (e.g. 2026-27)'), req('startDate', 'Start date', 'date'), req('endDate', 'End date', 'date'), f('isCurrent', 'This is the current year', 'checkbox')] },
  { key: 'fee-structures', title: 'Fee structures', icon: 'layers-outline', path: 'fee-structures', moduleKey: 'FEES', readRoles: ADMIN, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: [],
    fields: [req('name', 'Name (e.g. Class 5 – 2026-27)'), ref('academicYearId', 'Academic year', 'academic-years', true), ref('classId', 'Class (blank = all classes)', 'classes'),
      lines('components', 'Fee components', [req('title', 'Title'), req('amount', 'Amount (₹)', 'number'), f('dueDate', 'Due date', 'date')])],
    actions: ['generate'] },
  { key: 'payroll', title: 'Payroll', icon: 'cash-outline', path: 'payroll', moduleKey: 'PAYROLL', readRoles: ADMIN, writeRoles: ADMIN,
    titleField: 'month', subtitleFields: ['net', 'basic', 'lopDays'], badgeField: 'status', fields: [], noCreate: true,
    editFields: [f('allowances', 'Allowances (₹)', 'number'), f('deductions', 'Deductions (₹)', 'number'), f('status', 'Status', 'select', ['DRAFT', 'PAID'])],
    runAction: { label: 'Run payroll', path: 'payroll/run', bodyKey: 'month', prompt: 'Run payroll for which month?', placeholder: 'YYYY-MM, e.g. 2026-12', pattern: /^\d{4}-(0[1-9]|1[0-2])$/,
      hint: 'Creates draft salaries for all teachers, minus unpaid (absent) days.' } },
  { key: 'certificates', title: 'Certificates', icon: 'medal-outline', path: 'certificates', moduleKey: 'CERTIFICATES', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'type', subtitleFields: ['serialNo', 'issuedOn'],
    fields: [ref('studentId', 'Student', 'students', true), req('type', 'Type', 'select', ['BONAFIDE', 'TC', 'CONDUCT', 'ACHIEVEMENT']), f('serialNo', 'Serial no')] },
];

export const findModule = (key: string | null) => SCHOOL_MODULES.find((m) => m.key === key);

/** Singular name for "Add …" / "New …" titles. */
const ONE: Record<string, string> = {
  notifications: 'announcement', homework: 'homework', 'daily-activities': 'daily activity', leaves: 'leave request', timetable: 'timetable period',
  exams: 'exam', 'fee-invoices': 'fee invoice', events: 'event', meetings: 'meeting', transport: 'transport route', portfolio: 'portfolio item',
  students: 'student', teachers: 'teacher', parents: 'parent', classes: 'class', admissions: 'admission', inventory: 'inventory item',
  certificates: 'certificate', 'academic-years': 'academic year', 'fee-structures': 'fee structure', payroll: 'payroll', subjects: 'subject',
};
export const singular = (m?: SchoolModule) => (m ? ONE[m.key] || m.title.toLowerCase() : '');

/**
 * Can this role do `action` in module `m`?
 * Built-in rules come from the backend routes. For teachers, the School Admin can switch actions on/off
 * per module (User roles), and the server sends that as `permissions` in /school/tenant.
 * Parents / students are fixed by the server (own child only) and never configurable.
 */
export function can(role: Role | undefined, perms: Record<string, string[]> | null, m: SchoolModule | undefined, action: PermAction): boolean {
  if (!role || !m) return false;
  if (role === 'SCHOOL_ADMIN') return true;
  const builtIn = action === 'view' ? m.readRoles : action === 'create' ? m.writeRoles : action === 'edit' ? m.editRoles || m.writeRoles : (['SCHOOL_ADMIN'] as Role[]);
  if (role === 'TEACHER' && perms && Array.isArray(perms[m.moduleKey])) return perms[m.moduleKey].includes(action);
  return builtIn.includes(role);
}

export function visibleModules(role: Role | undefined, entitled: Set<string>, perms: Record<string, string[]> | null = null): SchoolModule[] {
  if (!role) return [];
  return SCHOOL_MODULES.filter((m) => entitled.has(m.moduleKey) && can(role, perms, m, 'view'));
}

const LABELS: Record<string, string> = {
  dueDate: 'Due', fromDate: 'From', toDate: 'To', startDate: 'Starts', endDate: 'Ends', date: 'Date', scheduledAt: 'When',
  issuedOn: 'Issued', admissionNo: 'Adm. no', rollNo: 'Roll', staffId: 'Staff ID', vehicleNo: 'Vehicle', driverName: 'Driver',
  driverPhone: 'Phone', applicantType: 'For', appliedClass: 'Class', serialNo: 'Serial', amount: '₹', day: 'Day', period: 'Period',
  endTime: 'Until', capacity: 'Capacity', code: 'Code', maxMarks: 'Max marks', classTeacherId: 'Class teacher', subjectId: 'Subject', classId: 'Class', studentId: 'Student', academicYearId: 'Academic year',
  allowances: 'Allowances ₹', deductions: 'Deductions ₹', receiptNo: 'Receipt', quantity: 'Qty', net: 'Net ₹', basic: 'Basic ₹', lopDays: 'LOP days', teacherId: 'Teacher', section: 'Section', board: 'Board', category: 'Category',
};
const isIsoDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v);

export function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (isIsoDate(v)) return new Date(v as string).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  if (Array.isArray(v)) return v.length ? `${v.length} item(s)` : '—';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export function subtitle(m: SchoolModule, item: any): string {
  return m.subtitleFields
    .filter((k) => item[k] !== undefined && item[k] !== null && item[k] !== '')
    .map((k) => (k === 'body' || k === 'description' || k === 'notes' ? formatValue(item[k]) : `${LABELS[k] || k}: ${formatValue(item[k])}`))
    .join(' · ');
}

export function labelFor(m: SchoolModule, key: string): string {
  return m.fields.find((x) => x.key === key)?.label || LABELS[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}
