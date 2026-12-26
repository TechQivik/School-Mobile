import type { Role } from './auth.service';

// One entry = one working screen (list, search, details, create, delete) against /school/<path>.
// moduleKey / readRoles / writeRoles mirror the backend (src/routes/school-modules.routes.js),
// so the app only shows what the server will actually allow.
export type FieldType = 'gallery' | 'text' | 'textarea' | 'number' | 'date' | 'time' | 'month' | 'select' | 'checkbox' | 'ref' | 'multiref' | 'lines' | 'applicant'
  /** class -> student (writes classId + studentId) */ | 'classStudent'
  /** class -> section -> tick several students (parents: studentIds) */ | 'studentsMulti'
  /** tick classes, then students (bulk fee invoices: classIds + studentIds) */ | 'invoiceStudents'
  /** homework: the subject / class teacher, filled in automatically */ | 'teacherAuto'
  /** teacher's previous-institution certificates (PDF / JPG / PNG) */ | 'certs'
  /** tick one or more options (e.g. weekdays); saved as a list */ | 'chips'
  /** date + time (saved as an ISO date-time) */ | 'datetime'
  /** profile photo (PNG / JPG, made smaller on the phone, max 200 KB) */ | 'photo'
  /** password (hidden, with a Generate button) */ | 'password';
/** 'ref' fields are picked from a list instead of typing a database ID. */
export type RefSource = 'classes' | 'students' | 'academic-years' | 'subjects' | 'teachers' | 'teaching-staff' | 'groups' | 'transport-routes' | 'available-staff' | 'drivers' | 'route-stops';
export interface Field {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  required?: boolean;
  ref?: RefSource;
  /** For 'lines' fields: the columns of each repeating row (e.g. fee components). */
  sub?: Field[];
  /** Extra checks (same as the server) – see checkField(). */
  rules?: Rule[];
  /** Small help text under the field. */
  hint?: string;
  /** Readable text for select values, e.g. { TC: 'Transfer certificate (TC)' }. */
  labels?: Record<string, string>;
  /** Show the field only when this returns true (e.g. Group only for 11th / 12th). */
  showIf?: (m: Record<string, any>) => boolean;
}
/** phone · email · roll · code · past · url · time · min0 · pos · day17 · period · after:<key> · notBefore:<key> · lte:<key> */
export type Rule = string;
export type PermAction = 'view' | 'create' | 'edit' | 'delete';
/** Extra buttons on a record (approve leave, record payment …), handled by the details screen. */
export type RecordAction = 'decide-leave' | 'enroll' | 'publish' | 'generate' | 'pay' | 'pdf' | 'marks' | 'results'
  | 'cert-view' | 'cert-pdf' | 'route-students' | 'route-invoices' | 'review-payments' | 'report-payment' | 'parent-login' | 'class-students'
  | 'visitor-in' | 'visitor-out' | 'gate-decide' | 'maint-progress' | 'maint-history' | 'pay-online';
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
  /** Who may delete (defaults to the School Admin). */
  deleteRoles?: Role[];
  /** Extra check per record for edit / delete by non-admins (e.g. only pending leave requests). */
  ownerEdit?: (item: any, role: Role) => boolean;
  /** Record is final for everyone (no edit / delete), e.g. an exam whose results are published. Returns the reason shown. */
  lockedWhen?: (item: any) => string;
  /** Hide the + button (records are created by a server action instead). */
  noCreate?: boolean;
  /** Fields shown when editing, if different from the add form. */
  editFields?: Field[];
  actions?: RecordAction[];
  exportKeys?: string[];
  titleField: string;
  subtitleFields: string[];
  badgeField?: string;
  fields: Field[];
  /** Filters shown above the list (sent as query parameters). */
  filters?: { key: string; label: string; ref?: RefSource; options?: [string, string][] }[];
  /** Values a new record starts with (e.g. status Active). */
  defaults?: Record<string, any>;
  /** Buttons above the list (e.g. certificates: bulk generate / bulk download). */
  listActions?: ('cert-bulk' | 'cert-bulk-pdf' | 'low-stock')[];
  /** The + button first asks what to add (e.g. Staff: Teaching staff / Office staff); the answer prefills the form. */
  createChoices?: { label: string; icon?: string; values: Record<string, string> }[];
  /** Recalculate fields while typing (e.g. session duration from start and end time). */
  compute?: (m: Record<string, any>) => Record<string, any> | null;
  /** Different path for "add" (e.g. bulk invoices, teacher with certificates). */
  createPath?: string;
  /** Change the saved record into form values / the form values into what the server expects. */
  toForm?: (item: any) => Record<string, any>;
  toBody?: (body: Record<string, any>, editing: boolean) => Record<string, any>;
  /** Check across fields; return a message to block saving. */
  validate?: (m: Record<string, any>) => string;
  /** Text shown above the form. */
  intro?: string;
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
/** Select with readable labels: pick('type', 'Type', CERT_TYPES). */
const pick = (key: string, label: string, pairs: [string, string][], required = false): Field => ({ key, label, type: 'select', options: pairs.map((p) => p[0]), labels: Object.fromEntries(pairs), required });
const multi = (key: string, label: string, source: RefSource, required = false): Field => ({ key, label, type: 'multiref', ref: source, required });
const when = (fl: Field, showIf: (m: Record<string, any>) => boolean): Field => ({ ...fl, showIf });
/** Adds checks (and an optional hint) to a field. */
const R = (fl: Field, rules: Rule[], hint?: string): Field => ({ ...fl, rules, hint });

/** "8.50", "8:5", "08:50", "8:50 PM" -> "08:50" / "20:50" (same as the server). null when not a time. */
export function normalizeTime(v: any): string | null {
  if (v === undefined || v === null || v === '') return '';
  const m = String(v).trim().match(/^(\d{1,2})[.:](\d{1,2})\s*([AaPp][Mm])?$/);
  if (!m) return null;
  let h = +m[1];
  const min = +m[2];
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
/** 24h "14:05" -> "2:05 PM" for showing. */
export function fmtTime(v: any): string {
  const t = normalizeTime(v);
  if (!t) return v ? String(v) : '—';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
/** Capital letter at the start of every word (as the server stores names). */
export const capWords = (s: any) => String(s ?? '').replace(/(^|[\s(\-/])([a-z])/g, (_: string, p: string, c: string) => p + c.toUpperCase());
/** "1B", "Grade 5 - A" – same class label as the website. */
export function classLabel(c: any): string {
  if (!c) return '—';
  const name = capWords(c.name), sec = String(c.section || '').trim().toUpperCase();
  const base = !sec ? name : name.length <= 3 ? `${name}${sec}` : `${name} - ${sec}`;
  return c.group ? `${base} · ${c.group}` : base; // 11A · Bio-Maths
}

const PHONE = /^(\+?91[\s-]?)?[6-9]\d{9}$/;
/**
 * Checks one value. Returns a friendly message, or '' when it is fine.
 * The server checks the same rules (and duplicates), so this is just for instant feedback.
 */
export function checkField(f: Field, value: any, all: Record<string, any>, fields: Field[] = []): string {
  const empty = value === undefined || value === null || String(value).trim() === '';
  if (empty) return f.required ? `${f.label.replace(/ \*$/, '')} is required.` : '';
  const v = String(value).trim();
  const label = (k: string) => fields.find((x) => x.key === k)?.label || k;
  for (const r of f.rules || []) {
    const [name, arg] = r.split(':');
    if (name === 'phone' && !PHONE.test(v.replace(/[\s-]/g, ''))) return 'Enter a 10-digit mobile number, e.g. 9876543210.';
    if (name === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email, e.g. name@school.com.';
    if (name === 'roll' && !/^[A-Za-z0-9-]{1,10}$/.test(v)) return 'Use only letters and numbers (max 10), e.g. 12.';
    if (name === 'code' && !/^[A-Za-z0-9/_-]{1,20}$/.test(v)) return 'Use only letters, numbers, - / _ (max 20).';
    if (name === 'past' && new Date(v) > new Date()) return 'This date cannot be in the future.';
    if (name === 'url' && !/^https?:\/\/\S+$/i.test(v)) return 'Link must start with https://';
    if (name === 'time' && normalizeTime(v) === null) return 'Enter a time like 09:30 or 2:15 PM.';
    if (name === 'min0' && !(Number(v) >= 0)) return 'Must be 0 or more.';
    if (name === 'pos' && !(Number(v) > 0)) return 'Must be more than 0.';
    if (name === 'day17' && !(Number.isInteger(Number(v)) && +v >= 1 && +v <= 7)) return 'Day must be 1 (Monday) to 7 (Sunday).';
    if (name === 'period' && !(Number.isInteger(Number(v)) && +v >= 1 && +v <= 15)) return 'Period must be 1 to 15.';
    const other = arg ? all[arg] : undefined;
    const hasOther = other !== undefined && other !== null && String(other).trim() !== '';
    if (name === 'after' && hasOther && f.type === 'time' && !((normalizeTime(v) || '') > (normalizeTime(other) || ''))) return `Must be after ${label(arg).toLowerCase()}.`;
    if (name === 'after' && hasOther && f.type !== 'time' && !(String(v) > String(other))) return `Must be after ${label(arg).toLowerCase()}.`;
    if (name === 'notBefore' && hasOther && String(v) < String(other)) return `Cannot be before ${label(arg).toLowerCase()}.`;
    if (name === 'lte' && hasOther && Number(v) > Number(other)) return `Cannot be more than ${label(arg).toLowerCase()}.`;
  }
  return '';
}

/** Where each pick-list gets its options, and how an option is shown. `query` filters the list; `value` is what gets saved (default: _id). */
export const REF_SOURCES: Record<RefSource, { path: string; label: (x: any) => string; empty: string; query?: Record<string, string>; value?: (x: any) => string; filter?: (x: any) => boolean }> = {
  classes: { path: '/school/classes', label: (c) => classLabel(c), empty: 'No classes yet. Add one in “Classes & boards” first.' },
  // pick-lists offer ACTIVE students only (TC issued and alumni are left out)
  students: { path: '/school/students', query: { status: 'ACTIVE' }, label: (s) => `${capWords(s.name)}${s.admissionNo ? ' (' + s.admissionNo + ')' : ''}`, empty: 'No students yet. Add one in Students first.' },
  'academic-years': { path: '/school/academic-years', label: (y) => `${y.name}${y.isCurrent ? ' (current)' : ''}`, empty: 'No academic years yet. Open Academic years in the menu and add one first (e.g. 2026-27).' },
  subjects: { path: '/school/subjects', label: (x) => `${capWords(x.name)}${x.code ? ' (' + x.code + ')' : ''}`, empty: 'No subjects yet. Add one in Subjects first.' },
  teachers: { path: '/school/teachers', label: (t) => `${capWords(t.name)}${t.staffId ? ' (' + t.staffId + ')' : ''}${t.staffCategory === 'OFFICE_STAFF' ? ' · Office' : ''}`, empty: 'No staff yet. Add one in Staff first.' },
  // class teachers, subject teachers, timetable and session in-charge: teaching staff only (office staff are left out)
  'teaching-staff': { path: '/school/teachers', label: (t) => `${capWords(t.name)}${t.staffId ? ' (' + t.staffId + ')' : ''}`, filter: (t) => t.staffCategory !== 'OFFICE_STAFF', empty: 'No teaching staff yet. Add a teacher in Staff first.' },
  groups: { path: '/school/groups', query: { active: 'true' }, label: (g) => g.name, value: (g) => g.name, empty: 'No active groups yet. Add or activate one in “Group master” first.' },
  'transport-routes': { path: '/school/transport-routes', label: (r) => capWords(r.name), empty: 'No transport routes yet. Add one in Transport first.' },
  // Bus tracking: driver logins (User logins → role Driver) and the stops of the student's route
  drivers: { path: '/school/users?role=DRIVER', label: (u) => `${capWords(u.name)}${u.email ? ' · ' + u.email : ''}`, empty: 'No driver logins yet. Add one in User logins (role: Bus driver).' },
  'route-stops': { path: '/school/transport-routes', label: (s) => s.name, empty: 'Choose the bus route first (its stops are listed here).' },
  // Maintenance: staff who can take a job today (not Relieved, not absent in today's staff attendance)
  'available-staff': { path: '/school/maintenance/available-staff', label: (t) => `${capWords(t.name)}${t.staffId ? ' (' + t.staffId + ')' : ''}${t.staffCategory === 'OFFICE_STAFF' ? ' · Office' : ''}`, empty: 'No staff can be assigned today (relieved or absent).' },
};
/** Record fields that point to another record, so screens can show a name instead of an ID. */
export const REF_KEYS: Record<string, RefSource> = {
  classId: 'classes', studentId: 'students', academicYearId: 'academic-years', subjectId: 'subjects', teacherId: 'teachers', classTeacherId: 'teachers',
  assignedTeacherId: 'teachers', transportRouteId: 'transport-routes', routeId: 'transport-routes', staffId: 'teachers', assignedStaffId: 'teachers', visitedStaffId: 'teachers',
};

const nth = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
/** Class names offered when adding a class / admission (same list as the website). */
export const CLASS_OPTIONS: [string, string][] = [['Pre-KG', 'Pre-KG'], ['LKG', 'LKG'], ['UKG', 'UKG'], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), `${nth(i + 1)} Std`] as [string, string])];
/** 11th / 12th have groups (Bio-Maths, Commerce …). */
export const isSenior = (n: any) => /^(grade|class|std|standard)?(11|12|xi|xii)(th)?$/.test(String(n || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
const CERT_TYPES: [string, string][] = [['BONAFIDE', 'Bonafide certificate'], ['TC', 'Transfer certificate (TC)'], ['CONDUCT', 'Conduct certificate'], ['ACHIEVEMENT', 'Achievement certificate']];
export const EXTRA_CATEGORIES: [string, string][] = [['SPORTS', 'Sports'], ['ARTS', 'Arts & crafts'], ['MUSIC', 'Music'], ['DANCE', 'Dance'], ['CLUBS', 'Clubs'], ['NCC_NSS', 'NCC / NSS'], ['COMPETITION', 'Competition'], ['OTHER', 'Other']];
export const EXTRA_LEVELS: [string, string][] = [['SCHOOL', 'School'], ['ZONE', 'Zone'], ['DISTRICT', 'District'], ['STATE', 'State'], ['NATIONAL', 'National'], ['INTERNATIONAL', 'International']];
const AUDIENCES: [string, string][] = [['ALL', 'Everyone'], ['PARENTS', 'Parents'], ['TEACHERS', 'Teachers'], ['STUDENTS', 'Students'], ['CLASS', 'A class']];
const MEET_AUDIENCES: [string, string][] = [['ALL', 'All'], ['PARENTS', 'Parents'], ['TEACHERS', 'Teachers'], ['STUDENTS', 'Students']];
const pad2 = (n: number) => String(n).padStart(2, '0');

export const SCHOOL_MODULES: SchoolModule[] = [
  { key: 'notifications', title: 'Notifications', icon: 'megaphone-outline', path: 'notifications', moduleKey: 'NOTIFICATIONS', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'title', subtitleFields: ['body', 'fromDate', 'toDate'], badgeField: 'audience',
    validate: (v) => (v['fromDate'] && v['toDate'] && v['toDate'] < v['fromDate'] ? 'The “To” date cannot be before the “From” date.' : ''),
    fields: [req('title', 'Title'), f('body', 'Message', 'textarea'), pick('audience', 'Send to', AUDIENCES), when(ref('classId', 'Class', 'classes', true), (v) => v['audience'] === 'CLASS'),
      { ...f('fromDate', 'From date', 'date'), hint: 'When to start showing it (blank = now).' }, { ...R(f('toDate', 'To date', 'date'), ['notBefore:fromDate']), hint: 'When to stop showing it (blank = no end).' }] },
  { key: 'homework', title: 'Homework', icon: 'book-outline', path: 'homework', moduleKey: 'HOMEWORK', readRoles: ALL, writeRoles: STAFF,
    exportKeys: ['title', 'classId', 'subjectId', 'assignedTeacherId', 'dueDate'],
    titleField: 'title', subtitleFields: ['subjectName', 'classId', 'description', 'dueDate'],
    fields: [ref('classId', 'Class', 'classes', true), ref('subjectId', 'Subject', 'subjects'), { key: 'assignedTeacherId', label: 'Assigned teacher', type: 'teacherAuto', required: true }, req('title', 'Title'), f('description', 'Instructions', 'textarea'), f('dueDate', 'Due date', 'date')] },
  { key: 'daily-activities', title: 'Daily activities', icon: 'color-palette-outline', path: 'daily-activities', moduleKey: 'DAILY_ACTIVITIES', readRoles: ALL, writeRoles: STAFF,
    titleField: 'title', subtitleFields: ['classId', 'notes', 'date'],
    fields: [ref('classId', 'Class', 'classes', true), req('title', 'Title'), f('date', 'Date', 'date'), f('notes', 'Notes', 'textarea')] },
  { key: 'leaves', title: 'Leave', icon: 'calendar-clear-outline', path: 'leaves', moduleKey: 'LEAVE', readRoles: ALL, writeRoles: ['TEACHER', 'PARENT', 'STUDENT'],
    exportKeys: ['applicantType', 'applicantName', 'leaveType', 'academicYearId', 'classId', 'fromDate', 'toDate', 'fromTime', 'toTime', 'durationHours', 'reason', 'status'],
    editRoles: ALL, deleteRoles: ALL, actions: ['decide-leave'],
    // Teachers edit / delete only their own pending request; parents and students only their child's (own) pending one. The server checks again.
    ownerEdit: (it, role) => it.status === 'PENDING' && (role !== 'TEACHER' || it.applicantType === 'STAFF'),
    titleField: 'applicantName', subtitleFields: ['leaveType', 'applicantType', 'fromDate', 'toDate', 'fromTime', 'toTime', 'durationHours', 'reason'], badgeField: 'status',
    // Staff requests / student requests on their own list (sheet 24 Dec #59)
    filters: [{ key: 'applicantType', label: 'Staff & students', options: [['STAFF', 'Staff requests'], ['STUDENT', 'Student requests']] }],
    // Same rules as the server: Teacher – Leave / OD / Permission (a few hours, one day) for themselves; Parent / student – leave or OD for the child.
    // The School Admin approves every request; a teacher approves student leave for their own classes.
    fields: [{ key: 'applicantId', label: 'Leave for', type: 'applicant', required: true },
      when(pick('leaveType', 'Request type', [['LEAVE', 'Leave'], ['OD', 'On duty (OD)'], ['PERMISSION', 'Permission (a few hours)']], true), (v) => v['applicantType'] === 'STAFF'),
      req('fromDate', 'From date', 'date'), when(R(req('toDate', 'To date', 'date'), ['notBefore:fromDate']), (v) => v['leaveType'] !== 'PERMISSION'),
      when(R(req('fromTime', 'From time', 'time'), ['time']), (v) => v['leaveType'] === 'PERMISSION'),
      when(R(req('toTime', 'To time', 'time'), ['time', 'after:fromTime']), (v) => v['leaveType'] === 'PERMISSION'),
      req('reason', 'Reason', 'textarea')],
    editFields: [when(pick('leaveType', 'Request type', [['LEAVE', 'Leave'], ['OD', 'On duty (OD)'], ['PERMISSION', 'Permission (a few hours)']], true), (v) => v['applicantType'] === 'STAFF'),
      req('fromDate', 'From date', 'date'), when(R(req('toDate', 'To date', 'date'), ['notBefore:fromDate']), (v) => v['leaveType'] !== 'PERMISSION'),
      when(R(req('fromTime', 'From time', 'time'), ['time']), (v) => v['leaveType'] === 'PERMISSION'),
      when(R(req('toTime', 'To time', 'time'), ['time', 'after:fromTime']), (v) => v['leaveType'] === 'PERMISSION'),
      req('reason', 'Reason', 'textarea')],
    // Permission is for one day: the "to" date is the same day.
    toBody: (b) => { if (b['leaveType'] === 'PERMISSION') b['toDate'] = b['fromDate']; else { delete b['fromTime']; delete b['toTime']; } return b; } },
  { key: 'timetable', title: 'Timetable', icon: 'time-outline', path: 'timetable', moduleKey: 'TIMETABLE', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'subjectId', subtitleFields: ['classId', 'day', 'period', 'startTime', 'endTime'],
    fields: [ref('classId', 'Class', 'classes', true), R(req('day', 'Day (1 = Monday … 7)', 'number'), ['day17']), R(req('period', 'Period', 'number'), ['period'], 'Each class can have only one subject per period.'), R(f('startTime', 'Start time', 'time'), ['time']), R(f('endTime', 'End time', 'time'), ['time', 'after:startTime']), ref('subjectId', 'Subject', 'subjects'), ref('teacherId', 'Teacher', 'teaching-staff')] },
  { key: 'exams', title: 'Examinations', icon: 'school-outline', path: 'exams', moduleKey: 'EXAMS', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['classIds', 'term', 'startDate', 'endDate'], badgeField: 'published',
    lockedWhen: (i) => (i?.published ? 'Results are published, so this exam cannot be changed. Unpublish the results first.' : ''),
    toForm: (i) => ({ ...i, classIds: i.classIds?.length ? i.classIds : i.classId ? [i.classId] : [] }),
    validate: (v) => {
      const from = String(v['startDate'] || '').slice(0, 10), to = String(v['endDate'] || '').slice(0, 10);
      for (const row of v['schedule'] || []) {
        const d = String(row.date || '').slice(0, 10);
        if (d && ((from && d < from) || (to && d > to))) return 'Each subject date must be between the exam start date and end date.';
        if (!row.subjectId && Object.values(row).some((x) => x !== '' && x != null)) return 'Choose a subject for every schedule row.';
        if (row.subjectId && (!row.startTime || !row.endTime)) return 'Choose both start and end times for every subject.';
      }
      return '';
    },
    fields: [req('name', 'Exam name'), multi('classIds', 'Classes (choose one or more)', 'classes', true), f('term', 'Term'), f('startDate', 'Start date', 'date'), R(f('endDate', 'End date', 'date'), ['notBefore:startDate']),
      lines('schedule', 'Subjects & marks (needed for marks entry)', [ref('subjectId', 'Subject', 'subjects'), f('date', 'Exam date', 'date'), R(f('startTime', 'Start time', 'time'), ['time']), R(f('endTime', 'End time', 'time'), ['time', 'after:startTime']),
        R(f('maxMarks', 'Max marks', 'number'), ['pos']), R(f('passMarks', 'Min marks', 'number'), ['min0', 'lte:maxMarks'])])],
    actions: ['marks', 'results', 'publish'] },
  { key: 'fee-invoices', title: 'Fee invoices', icon: 'wallet-outline', path: 'fee-invoices', moduleKey: 'FEES', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'title', subtitleFields: ['studentId', 'amount', 'balance', 'dueDate'], badgeField: 'status', createPath: 'fee-invoices/bulk',
    filters: [{ key: 'classId', label: 'All classes', ref: 'classes' }, { key: 'category', label: 'All types', options: [['FEES', 'Fees'], ['TRANSPORT', 'Transport']] }],
    intro: 'Tick the classes, then the students who should get this invoice.',
    fields: [{ key: 'studentIds', label: 'Classes and students', type: 'invoiceStudents', required: true }, req('title', 'Title'), R(req('amount', 'Amount (₹)', 'number'), ['pos']), R(f('discount', 'Discount (₹)', 'number'), ['min0', 'lte:amount']), f('dueDate', 'Due date', 'date')],
    editFields: [req('title', 'Title'), R(req('amount', 'Amount (₹)', 'number'), ['pos']), R(f('discount', 'Discount (₹)', 'number'), ['min0', 'lte:amount']), f('dueDate', 'Due date', 'date')],
    actions: ['pay-online', 'pdf', 'pay', 'review-payments', 'report-payment'] },
  { key: 'fee-structures', title: 'Fee structures', icon: 'layers-outline', path: 'fee-structures', moduleKey: 'FEES', readRoles: ADMIN, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['classIds', 'components'],
    toForm: (i) => ({ ...i, classIds: i.classIds?.length ? i.classIds : i.classId ? [i.classId] : [] }),
    fields: [req('name', 'Name (e.g. Class 5 – 2026-27)'), ref('academicYearId', 'Academic year', 'academic-years', true), { ...multi('classIds', 'Classes (all sections sharing these fees)', 'classes', true), hint: 'Classes must be from the chosen academic year.' },
      lines('components', 'Fee components', [req('title', 'Title'), R(req('amount', 'Amount (₹)', 'number'), ['pos']), f('dueDate', 'Due date', 'date')])],
    actions: ['generate'] },
  { key: 'events', title: 'Events & holidays', icon: 'sparkles-outline', path: 'events', moduleKey: 'EVENTS', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['type', 'date', 'endDate', 'description'], badgeField: 'type',
    // Holidays show on the parents' calendar and attendance (e.g. Term II holidays 24 Dec – 4 Jan).
    // Older events without a type still count as holidays when the name says "holiday" / "vacation".
    fields: [req('name', 'Event / holiday name'), pick('type', 'Type', [['EVENT', 'Event'], ['HOLIDAY', 'Holiday (no school, no bus reminders)']], true), req('date', 'Date (from)', 'date'),
      R(f('endDate', 'To date (for several days)', 'date'), ['notBefore:date']), { key: 'classIds', label: 'Classes / sections (leave empty for all)', type: 'multiref', ref: 'classes' },
      f('participatingSchool', 'Other participating school'), f('description', 'Description', 'textarea'),
      { key: 'gallery', label: 'Event photos', type: 'gallery' }] },   // sheet 25 Dec #68: upload photos (same as the website)
  { key: 'meetings', title: 'Online meetings', icon: 'videocam-outline', path: 'meetings', moduleKey: 'MEETINGS', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'title', subtitleFields: ['scheduledAt', 'audience', 'link'],
    // the form has a date and a time; they are joined into one date-time for the server (and split again when editing)
    toForm: (i) => { const d = i.scheduledAt ? new Date(i.scheduledAt) : null; return d ? { ...i, meetingDate: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, meetingTime: `${pad2(d.getHours())}:${pad2(d.getMinutes())}` } : i; },
    toBody: (b) => { const { meetingDate, meetingTime, ...rest } = b; return meetingDate && meetingTime ? { ...rest, scheduledAt: new Date(`${meetingDate}T${meetingTime}`).toISOString() } : rest; },
    fields: [req('title', 'Title'), req('meetingDate', 'Date', 'date'), R(req('meetingTime', 'Time', 'time'), ['time']), pick('audience', 'Send notification to', MEET_AUDIENCES, true), R(f('link', 'Meeting link'), ['url'])] },
  { key: 'transport', title: 'Transport', icon: 'bus-outline', path: 'transport-routes', moduleKey: 'TRANSPORT', readRoles: ALL, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['vehicleNo', 'driverName', 'billingType', 'feeSummary'],
    toForm: (r) => ({ ...r, billingType: r.billingType || 'MONTHLY', runDays: r.runDays || 'MON_SAT', status: r.status || 'ACTIVE', startWorkflow: r.startWorkflow || 'FROM_SCHOOL', stopsText: (r.stops || []).join('\n') }),
    toBody: (b) => { if ('stopsText' in b) { b['stops'] = String(b['stopsText'] || '').split(/\n|,/).map((x: string) => x.trim()).filter(Boolean); delete b['stopsText']; }
      b['morningStart'] = b['morningStart'] || ''; b['eveningStart'] = b['eveningStart'] || ''; return b; },   // a cleared time stops the reminders
    fields: [req('name', 'Route'), f('routeNumber', 'Route number'), pick('status', 'Route status', [['ACTIVE', 'Active'], ['INACTIVE', 'Inactive']]),
      pick('startWorkflow', 'How the morning trip starts', [['FROM_SCHOOL', 'A – starts at the school'], ['FROM_CURRENT', 'B – from home / parking'], ['COLLECT_AT_SCHOOL', 'C – driver collects the vehicle at school first']]),
      f('startPoint', 'Starting point'), f('endPoint', 'Ending point'), f('distanceKm', 'Route distance (km)', 'number'), f('durationMin', 'Travel time (minutes)', 'number'), f('vehicleNo', 'Vehicle no'), f('driverName', 'Driver name'), R(f('driverPhone', 'Driver phone'), ['phone']),
      ref('driverUserId', 'Driver login (for live tracking)', 'drivers'),
      R(f('morningStart', 'Morning trip start time (driver reminded if not started)', 'time'), ['time']), R(f('eveningStart', 'Evening trip start time', 'time'), ['time']),
      when(pick('runDays', 'Bus runs on', [['MON_SAT', 'Monday to Saturday'], ['MON_FRI', 'Monday to Friday'], ['EVERY_DAY', 'Every day']]), (v) => !!(v['morningStart'] || v['eveningStart'])),
      f('stopsText', 'Stops in pick-up order (one per line)', 'textarea'), pick('billingType', 'Billing cycle', [['MONTHLY', 'Monthly'], ['TERM', 'Term']], true),
      when(R(req('monthlyFee', 'Monthly fee (₹)', 'number'), ['min0']), (v) => (v['billingType'] || 'MONTHLY') === 'MONTHLY'), when(R(req('termFee', 'Fee per term (₹)', 'number'), ['min0']), (v) => v['billingType'] === 'TERM')],
    actions: ['route-students', 'route-invoices'] },
  { key: 'portfolio', title: 'Student portfolio', icon: 'ribbon-outline', path: 'portfolio', moduleKey: 'PORTFOLIO', readRoles: ALL, writeRoles: STAFF,
    exportKeys: ['classId', 'studentId', 'category', 'title', 'date', 'participatingSchool'],
    titleField: 'title', subtitleFields: ['studentId', 'category', 'date'],
    fields: [{ key: 'studentId', label: 'Class and student', type: 'classStudent', required: true }, f('category', 'Category'), req('title', 'Title'), f('description', 'Description', 'textarea')] },
  { key: 'extra-curricular', title: 'Extra curricular', icon: 'trophy-outline', path: 'extra-curricular', moduleKey: 'EXTRA_CURRICULAR', readRoles: ALL, writeRoles: STAFF,
    exportKeys: ['classId', 'studentId', 'activity', 'category', 'level', 'position', 'date', 'participatingSchool'],
    titleField: 'activity', subtitleFields: ['studentId', 'category', 'level', 'position', 'date'],
    filters: [{ key: 'classId', label: 'All classes', ref: 'classes' }, { key: 'category', label: 'All categories', options: EXTRA_CATEGORIES }],
    fields: [{ key: 'studentId', label: 'Student', type: 'classStudent', required: true }, req('activity', 'Activity / event'), pick('category', 'Category', EXTRA_CATEGORIES), pick('level', 'Level', EXTRA_LEVELS),
      f('position', 'Position / award'), f('achievement', 'Achievement details', 'textarea'), f('date', 'Date', 'date'), f('remarks', 'Remarks', 'textarea')] },
  { key: 'students', title: 'Students', icon: 'people-outline', path: 'students', moduleKey: 'STUDENTS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['admissionNo', 'classId', 'parentName', 'parentPhone'], badgeField: 'status',
    filters: [{ key: 'classId', label: 'Class', ref: 'classes' }], defaults: { status: 'ACTIVE' },
    validate: (v) => (!!String(v['parentName'] || '').trim() !== !!String(v['parentPhone'] || '').trim() ? 'Enter both the parent name and mobile number.' : ''),
    fields: [{ key: 'photoUrl', label: 'Profile photo', type: 'photo' }, R(req('admissionNo', 'Admission no'), ['code'], 'Must be different for every student.'), req('name', 'Name'), ref('classId', 'Class / section', 'classes', true), R(f('rollNo', 'Roll no'), ['roll'], 'Must be different for every student in the class.'),
      f('parentName', 'Parent name'), f('parentOccupation', 'Parent occupation'), R(f('parentPhone', 'Parent mobile number'), ['phone']), f('guardianName', 'Guardian name'),
      R(req('dob', 'Date of birth', 'date'), ['past']), pick('gender', 'Gender', [['MALE', 'Male'], ['FEMALE', 'Female'], ['OTHER', 'Other']], true), f('bloodGroup', 'Blood group'),
      pick('status', 'Status', [['ACTIVE', 'Active'], ['TC_ISSUED', 'TC issued'], ['ALUMNI', 'Alumni']], true), ref('transportRouteId', 'Transport route (if the student uses the school bus)', 'transport-routes'), when(ref('transportStop', 'Pickup point (for live bus tracking)', 'route-stops'), (v) => !!v['transportRouteId']),
      when(ref('transportDropStop', 'Drop point (blank = same as pickup)', 'route-stops'), (v) => !!v['transportRouteId']),
      when(pick('transportStatus', 'Transport facility', [['ACTIVE', 'Uses the bus'], ['SUSPENDED', 'Suspended (not tracked, not billed)']]), (v) => !!v['transportRouteId']),
      when(pick('transportFeeApplicable', 'Transport fee', [['YES', 'Applicable'], ['NO', 'Not applicable (rides free)']]), (v) => !!v['transportRouteId']),
      when(f('transportFeeAmount', 'Own transport fee (blank = route fee)', 'number'), (v) => !!v['transportRouteId'] && v['transportFeeApplicable'] !== 'NO'),
      f('address', 'Address', 'textarea'),
      // Government records (UDISE+ / APAAR) – same fields as the website
      f('apaarId', 'APAAR ID (12 digits) · UDISE+'), f('penNo', 'PEN – Permanent Education Number (11 digits)'), f('aadhaarLast4', 'Aadhaar – last 4 digits only'),
      f('motherName', "Mother's name"), f('fatherName', "Father's name"),
      pick('socialCategory', 'Social category', [['GENERAL', 'General'], ['SC', 'SC'], ['ST', 'ST'], ['OBC', 'OBC'], ['EWS', 'EWS']]),
      f('religion', 'Religion'), f('motherTongue', 'Mother tongue'), f('nationality', 'Nationality'),
      f('cwsn', 'Child with special needs (CWSN)', 'checkbox'), when(f('disabilityType', 'Type of disability'), (v) => !!v['cwsn']),
      f('bpl', 'Below poverty line (BPL)', 'checkbox'), f('minority', 'Minority', 'checkbox'), f('admissionDate', 'Date of admission', 'date'), f('previousSchool', 'Previous school')],
    toForm: (r) => ({ ...r, transportStatus: r.transportStatus || 'ACTIVE', transportFeeApplicable: r.transportFeeApplicable === false ? 'NO' : 'YES', transportFeeAmount: r.transportFeeAmount ?? '' }),
    toBody: (b) => { if ('transportFeeApplicable' in b) b['transportFeeApplicable'] = b['transportFeeApplicable'] !== 'NO';
      b['transportFeeAmount'] = b['transportFeeAmount'] === '' || b['transportFeeAmount'] == null ? null : Number(b['transportFeeAmount']); return b; } },
  { key: 'teachers', title: 'Staff', icon: 'person-outline', path: 'teachers', moduleKey: 'TEACHERS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['staffCategory', 'staffId', 'phone', 'employmentStatus'], createPath: 'teachers/with-certificates',
    createChoices: [{ label: 'Teaching staff', icon: 'school-outline', values: { staffCategory: 'TEACHER' } }, { label: 'Office staff', icon: 'briefcase-outline', values: { staffCategory: 'OFFICE_STAFF' } }],
    filters: [{ key: 'staffCategory', label: 'Category', options: [['OFFICE_STAFF', 'Office staff']] }],
    toForm: (i) => ({ ...i, staffCategory: i.staffCategory || 'TEACHER' }), defaults: { employmentStatus: 'WORKING' },
    toBody: (b) => { if (b['employmentStatus'] !== 'NOTICE_PERIOD') delete b['noticePeriodDays']; return b; },
    fields: [pick('staffCategory', 'Staff category', [['TEACHER', 'Teaching staff'], ['OFFICE_STAFF', 'Office staff']], true), { key: 'photoUrl', label: 'Profile photo', type: 'photo' },
      R(req('staffId', 'Staff ID'), ['code'], 'Must be different for every staff member.'), req('name', 'Name'), R(f('phone', 'Phone'), ['phone']), R(f('email', 'Email'), ['email']), f('qualification', 'Qualification'), req('joiningDate', 'Joining date', 'date'),
      R(f('experienceYears', 'Years of experience', 'number'), ['min0']), { key: 'teacherCertificates', label: 'Previous institution certificates', type: 'certs' },
      f('guardianName', 'Guardian name'), R(f('guardianPhone', 'Guardian phone'), ['phone']), pick('maritalStatus', 'Marital status', [['MARRIED', 'Married'], ['UNMARRIED', 'Unmarried']]),
      pick('employmentStatus', 'Working status', [['WORKING', 'Working'], ['NOTICE_PERIOD', 'Notice period'], ['RELIEVED', 'Relieved']], true), when(R(f('noticePeriodDays', 'Notice period (days)', 'number'), ['min0']), (v) => v['employmentStatus'] === 'NOTICE_PERIOD'),
      R(req('basicSalary', 'Basic salary (₹)', 'number'), ['min0']), R(req('salaryAllowances', 'Salary allowances (₹)', 'number'), ['min0']), R(req('salaryDeductions', 'Salary deductions (₹)', 'number'), ['min0']),
      R(f('hra', 'HRA (₹ / month)', 'number'), ['min0']), R(f('da', 'DA (₹ / month)', 'number'), ['min0']),
      f('pfApplicable', 'PF applicable (12% of basic + DA)', 'checkbox'), f('esiApplicable', 'ESI applicable (gross up to ₹21,000)', 'checkbox'),
      R(f('professionalTax', 'Professional tax (₹ / month)', 'number'), ['min0']), R(f('tdsMonthly', 'TDS / income tax (₹ / month)', 'number'), ['min0']),
      f('bankName', 'Bank name'), f('bankAccountNo', 'Bank account no'), f('ifsc', 'IFSC'), f('pan', 'PAN'), f('uan', 'UAN (PF)'), f('esiNo', 'ESI no')] },
  { key: 'parents', title: 'Parents', icon: 'home-outline', path: 'parents', moduleKey: 'PARENTS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['phone', 'studentNames'], createPath: 'parents/with-login',
    filters: [{ key: 'studentClassId', label: 'Class', ref: 'classes' }],
    intro: 'The parent signs in to the app with this username and password.',
    toForm: (i) => ({ ...i, password: '' }),
    toBody: (b, editing) => { if (editing && !b['password']) delete b['password']; return b; },
    validate: (v) => (v['password'] && String(v['password']).length < 10 ? 'Password must be at least 10 characters.' : ''),
    fields: [req('name', 'Name'), R(req('phone', 'Mobile number'), ['phone'], 'One parent per mobile number.'), R(req('email', 'Username / email'), ['email'], 'The parent signs in with this.'),
      { key: 'password', label: 'Password (at least 10 characters)', type: 'password', required: true }, f('occupation', 'Occupation'), f('guardianName', 'Guardian name'),
      { key: 'studentIds', label: 'Children / students', type: 'studentsMulti', required: true }],
    editFields: [req('name', 'Name'), R(req('phone', 'Mobile number'), ['phone'], 'One parent per mobile number.'), R(req('email', 'Username / email'), ['email'], 'The parent signs in with this.'),
      { key: 'password', label: 'New password (leave empty to keep the current one)', type: 'password' }, f('occupation', 'Occupation'), f('guardianName', 'Guardian name'),
      { key: 'studentIds', label: 'Children / students', type: 'studentsMulti', required: true }],
    actions: ['parent-login'] },
  // Classes follow their own "Classes" row in User roles (sheet 24 Dec #34)
  { key: 'classes', title: 'Classes & boards', icon: 'grid-outline', path: 'classes', moduleKey: 'CLASSES', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['section', 'group', 'board', 'classTeacherId', 'capacity'],
    fields: [pick('name', 'Class', CLASS_OPTIONS, true), when(ref('group', 'Group (11th and 12th only)', 'groups'), (v) => isSenior(v['name'])), f('section', 'Section'),
      pick('board', 'Board', ['MATRIC', 'CBSE', 'ICSE', 'ISC', 'STATE', 'IGCSE'].map((b) => [b, b] as [string, string]), true), ref('academicYearId', 'Academic year', 'academic-years', true), ref('classTeacherId', 'Class teacher', 'teaching-staff'), R(f('capacity', 'Capacity', 'number'), ['pos'])],
    actions: ['class-students'] },
  { key: 'groups', title: 'Group master', icon: 'albums-outline', path: 'groups', moduleKey: 'STUDENTS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: [], badgeField: 'isActive', intro: 'Groups for 11th and 12th (e.g. Bio-Maths, Computer Science, Commerce).',
    fields: [req('name', 'Group name'), { ...f('isActive', 'Active', 'checkbox'), hint: 'Only active groups can be chosen for classes and admissions.' }] },
  { key: 'subjects', title: 'Subjects', icon: 'library-outline', path: 'subjects', moduleKey: 'STUDENTS', readRoles: STAFF, writeRoles: ADMIN,
    exportKeys: ['name', 'code', 'classId', 'teacherId', 'maxMarks'],
    titleField: 'name', subtitleFields: ['code', 'classId', 'teacherId', 'maxMarks'],
    fields: [req('name', 'Subject'), f('code', 'Code'), ref('classId', 'Class', 'classes'), ref('teacherId', 'Teacher', 'teaching-staff'), R(f('maxMarks', 'Max marks', 'number'), ['pos'])] },
  { key: 'admissions', title: 'Admissions', icon: 'document-text-outline', path: 'admissions', moduleKey: 'ADMISSIONS', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'applicantName', subtitleFields: ['appliedClass', 'appliedGroup', 'phone'], badgeField: 'status',
    filters: [{ key: 'appliedClass', label: 'Class', options: CLASS_OPTIONS }],
    fields: [req('applicantName', 'Applicant'), { key: 'photoUrl', label: 'Applicant photo', type: 'photo' }, R(f('dob', 'Date of birth', 'date'), ['past']), pick('appliedClass', 'Applied class', CLASS_OPTIONS, true), when(ref('appliedGroup', 'Group', 'groups'), (v) => isSenior(v['appliedClass'])),
      req('parentName', 'Parent name'), f('parentOccupation', 'Parent occupation'), f('guardianName', 'Guardian name'), R(req('phone', 'Parent mobile number'), ['phone']),
      pick('status', 'Status', [['APPLIED', 'Applied'], ['SHORTLISTED', 'Shortlisted'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected'], ['ENROLLED', 'Enrolled (creates the student)']]),
      // Enrolled creates the student (same as the Enroll button); asked only until the applicant has a student record
      when(req('enrollAdmissionNo', 'Admission no for the new student'), (v) => v['status'] === 'ENROLLED' && !v['studentId']),
      when(ref('enrollClassId', 'Class / section for the new student', 'classes', true), (v) => v['status'] === 'ENROLLED' && !v['studentId'])],
    actions: ['enroll'] },
  { key: 'inventory', title: 'Inventory', icon: 'cube-outline', path: 'inventory', moduleKey: 'INVENTORY', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['category', 'quantity', 'minStock'], listActions: ['low-stock'],
    fields: [req('name', 'Item'), f('category', 'Category'), R(f('quantity', 'Quantity', 'number'), ['min0']), R(f('minStock', 'Minimum stock', 'number'), ['min0']), f('unit', 'Unit')] },
  { key: 'academic-years', title: 'Academic years', icon: 'calendar-outline', path: 'academic-years', moduleKey: 'ACADEMIC_YEAR', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['startDate', 'endDate'], badgeField: 'isCurrent',
    fields: [req('name', 'Name (e.g. 2026-27)'), req('startDate', 'Start date', 'date'), R(req('endDate', 'End date', 'date'), ['after:startDate']), f('isCurrent', 'This is the current year', 'checkbox')] },
  { key: 'payroll', title: 'Payroll', icon: 'cash-outline', path: 'payroll', moduleKey: 'PAYROLL', readRoles: ADMIN, writeRoles: ADMIN,
    titleField: 'teacherName', subtitleFields: ['staffId', 'month', 'net', 'lopDays'], badgeField: 'status', fields: [], noCreate: true,
    editFields: [R(f('basic', 'Basic (₹)', 'number'), ['min0']), R(f('hra', 'HRA (₹)', 'number'), ['min0']), R(f('da', 'DA (₹)', 'number'), ['min0']), R(f('otherAllowances', 'Other allowances (₹)', 'number'), ['min0']),
      R(f('pt', 'Professional tax (₹)', 'number'), ['min0']), R(f('tds', 'TDS (₹)', 'number'), ['min0']), R(f('deductions', 'Other deductions (₹)', 'number'), ['min0']), R(f('lopDays', 'LOP days (loss of pay)', 'number'), ['min0']), pick('status', 'Status', [['DRAFT', 'Draft'], ['PAID', 'Paid']])],
    runAction: { label: 'Run payroll', path: 'payroll/run', bodyKey: 'month', prompt: 'Run payroll for which month?', placeholder: 'YYYY-MM, e.g. 2026-12', pattern: /^\d{4}-(0[1-9]|1[0-2])$/,
      hint: 'Creates draft salaries for all staff: HRA, DA, PF, ESI, PT, TDS and loss of pay from staff attendance (approved leave is not cut).' } },
  // ---- Campus operations (same as the website): extra sessions, visitors, gate passes, maintenance
  { key: 'extra-sessions', title: 'Extra sessions', icon: 'sparkles-outline', path: 'extra-sessions', moduleKey: 'EXTRA_SESSIONS', readRoles: STAFF, writeRoles: ADMIN,
    exportKeys: ['name', 'category', 'classIds', 'daysOfWeek', 'startTime', 'endTime', 'staffId', 'status'],
    titleField: 'name', subtitleFields: ['category', 'daysOfWeek', 'startTime', 'staffId'], badgeField: 'status',
    intro: 'Parents of the selected students get a reminder 5 minutes before every session.',
    filters: [{ key: 'category', label: 'Type', options: [['ACADEMIC', 'Academic'], ['NON_ACADEMIC', 'Non-academic']] }, { key: 'status', label: 'Status', options: [['ACTIVE', 'Active'], ['CANCELLED', 'Cancelled']] }],
    compute: (m) => {
      const mins = (t: any) => { const x = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return x ? Number(x[1]) * 60 + Number(x[2]) : null; };
      const a = mins(m['startTime']), b = mins(m['endTime']);
      return a !== null && b !== null && b > a ? { durationMinutes: b - a } : null;
    },
    validate: (v) => (!(v['daysOfWeek'] || []).length ? 'Choose at least one day.' : ''),
    fields: [pick('category', 'Category', [['ACADEMIC', 'Academic'], ['NON_ACADEMIC', 'Non-academic']], true), req('name', 'Session name'),
      { key: 'studentIds', label: 'Classes and students', type: 'invoiceStudents', required: true },
      ref('staffId', 'Staff in-charge', 'teaching-staff', true),
      { key: 'daysOfWeek', label: 'Repeats on', type: 'chips', required: true, options: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'], labels: { MONDAY: 'Mon', TUESDAY: 'Tue', WEDNESDAY: 'Wed', THURSDAY: 'Thu', FRIDAY: 'Fri', SATURDAY: 'Sat', SUNDAY: 'Sun' } },
      req('startTime', 'Start time', 'time'), R(req('endTime', 'End time', 'time'), ['after:startTime']), R(req('durationMinutes', 'Duration (minutes, filled in for you)', 'number'), ['pos']),
      pick('status', 'Status', [['ACTIVE', 'Active'], ['CANCELLED', 'Cancelled']])] },
  { key: 'visitors', title: 'Visitors', icon: 'id-card-outline', path: 'visitors', moduleKey: 'VISITORS', readRoles: ADMIN, writeRoles: ADMIN,
    titleField: 'name', subtitleFields: ['purpose', 'personToVisit', 'entryAt', 'exitAt'], badgeField: 'status', actions: ['visitor-in', 'visitor-out'],
    filters: [{ key: 'status', label: 'Status', options: [['EXPECTED', 'Expected'], ['ON_CAMPUS', 'On campus'], ['CHECKED_OUT', 'Checked out']] }],
    toForm: (i) => ({ ...i, status: i.status || 'EXPECTED' }),
    fields: [req('name', 'Visitor name'), R(f('phone', 'Phone number'), ['phone']), req('purpose', 'Purpose of visit'), f('personToVisit', 'Staff / person to visit'),
      { key: 'entryAt', label: 'Entry date and time', type: 'datetime' }, R({ key: 'exitAt', label: 'Exit date and time', type: 'datetime' }, ['notBefore:entryAt']),
      pick('status', 'Visit status', [['EXPECTED', 'Expected'], ['ON_CAMPUS', 'On campus'], ['CHECKED_OUT', 'Checked out']])] },
  { key: 'gate-passes', title: 'Gate passes', icon: 'exit-outline', path: 'gate-passes', moduleKey: 'GATE_PASSES', readRoles: ADMIN, writeRoles: ADMIN,
    titleField: 'studentId', subtitleFields: ['classId', 'reason', 'requestedAt', 'exitAt', 'returnAt'], badgeField: 'status', actions: ['gate-decide'],
    intro: 'Parents are notified when you approve or reject the pass.',
    filters: [{ key: 'classId', label: 'Class', ref: 'classes' }, { key: 'status', label: 'Status', options: [['PENDING', 'Pending'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected']] }],
    fields: [{ key: 'studentId', label: 'Class and student', type: 'classStudent', required: true }, req('reason', 'Reason for early leave / outside permission', 'textarea'),
      { key: 'exitAt', label: 'Exit time', type: 'datetime' }, R({ key: 'returnAt', label: 'Expected / actual return time', type: 'datetime' }, ['notBefore:exitAt'])] },
  { key: 'maintenance', title: 'Maintenance', icon: 'construct-outline', path: 'maintenance', moduleKey: 'MAINTENANCE', readRoles: STAFF, writeRoles: ADMIN,
    titleField: 'location', subtitleFields: ['category', 'description', 'assignedStaffId', 'startDate', 'completedAt'], badgeField: 'status', actions: ['maint-progress', 'maint-history'],
    filters: [{ key: 'status', label: 'Status', options: [['PENDING', 'Pending'], ['IN_PROGRESS', 'In progress'], ['COMPLETED', 'Completed']] }],
    fields: [req('location', 'Location / asset'), pick('category', 'Category', [['CLASSROOM', 'Classroom'], ['WASHROOM', 'Washroom'], ['ELECTRICAL', 'Electrical'], ['PLUMBING', 'Plumbing'], ['EQUIPMENT', 'Equipment'], ['OTHER', 'Other']], true),
      req('description', 'Issue description', 'textarea'), ref('assignedStaffId', 'Assign to staff (available today)', 'available-staff')],
    editFields: [req('location', 'Location / asset'), pick('category', 'Category', [['CLASSROOM', 'Classroom'], ['WASHROOM', 'Washroom'], ['ELECTRICAL', 'Electrical'], ['PLUMBING', 'Plumbing'], ['EQUIPMENT', 'Equipment'], ['OTHER', 'Other']], true),
      req('description', 'Issue description', 'textarea'), ref('assignedStaffId', 'Assign to staff (available today)', 'available-staff'),
      pick('status', 'Status', [['PENDING', 'Pending'], ['IN_PROGRESS', 'In progress'], ['COMPLETED', 'Completed']]), f('resolutionNotes', 'Work / completion notes', 'textarea')] },
  // AI Learning and Messages have their own screens (pages/ailearn, pages/chat); listed here for the menu and permissions.
  { key: 'ai-learning', title: 'AI Learning', icon: 'sparkles-outline', path: 'ai-learning', moduleKey: 'AI_ASSISTANT', readRoles: ALL, writeRoles: [], editRoles: [],
    titleField: 'title', subtitleFields: [], fields: [] },
  { key: 'chat', title: 'Messages', icon: 'chatbubble-ellipses-outline', path: 'chat', moduleKey: 'CHAT', readRoles: ['SCHOOL_ADMIN', 'TEACHER', 'PARENT'], writeRoles: [], editRoles: [],
    titleField: 'title', subtitleFields: [], fields: [] },
  // Feedback has its own screen (pages/school/feedback.page.ts); listed here for the menu and permissions.
  { key: 'feedback', title: 'Feedback', icon: 'chatbubbles-outline', path: 'feedback', moduleKey: 'FEEDBACK', readRoles: ALL, writeRoles: ['PARENT', 'STUDENT', 'TEACHER'], editRoles: ADMIN,
    titleField: 'subject', subtitleFields: ['category', 'rating', 'status'], fields: [] },
  { key: 'certificates', title: 'Certificates', icon: 'medal-outline', path: 'certificates', moduleKey: 'CERTIFICATES', readRoles: STAFF, writeRoles: ADMIN,
    exportKeys: ['serialNo', 'classId', 'studentId', 'type', 'issuedOn', 'remark'],
    titleField: 'type', subtitleFields: ['studentId', 'serialNo', 'issuedOn'],
    filters: [{ key: 'type', label: 'All types', options: CERT_TYPES }], listActions: ['cert-bulk', 'cert-bulk-pdf'],
    fields: [{ key: 'studentId', label: 'Student', type: 'classStudent', required: true }, pick('type', 'Certificate type', CERT_TYPES, true), f('remark', 'Purpose / remarks (printed on the certificate)', 'textarea'),
      f('issuedOn', 'Issue date', 'date'), { ...f('serialNo', 'Serial no'), hint: 'Leave blank to generate one.' }],
    actions: ['cert-view', 'cert-pdf'] },
];
export const findModule = (key: string | null) => SCHOOL_MODULES.find((m) => m.key === key);

/** Singular name for "Add …" / "New …" titles. */
const ONE: Record<string, string> = { 'extra-sessions': 'extra session', visitors: 'visitor', 'gate-passes': 'gate pass', maintenance: 'maintenance request',
  notifications: 'announcement', homework: 'homework', 'daily-activities': 'daily activity', leaves: 'leave request', timetable: 'timetable period',
  exams: 'exam', 'fee-invoices': 'fee invoice', events: 'event', meetings: 'meeting', transport: 'transport route', portfolio: 'portfolio item',
  students: 'student', teachers: 'staff member', parents: 'parent', classes: 'class', admissions: 'admission', inventory: 'inventory item',
  certificates: 'certificate', 'academic-years': 'academic year', 'fee-structures': 'fee structure', payroll: 'payroll', subjects: 'subject',
  groups: 'group', 'extra-curricular': 'activity',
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
  const roles = action === 'view' ? m.readRoles : action === 'create' ? m.writeRoles : action === 'edit' ? m.editRoles || m.writeRoles : m.deleteRoles || (['SCHOOL_ADMIN'] as Role[]);
  // Leave requests are made by teachers (for themselves) and parents only; the School Admin approves them.
  if (role === 'SCHOOL_ADMIN' && action === 'create' && m.key === 'leaves') return false;
  const builtIn = role === 'SCHOOL_ADMIN' || roles.includes(role);
  // Settings sent by the server in /school/tenant (same rules as the website):
  //  School Admin – full access unless the Super Admin narrowed it for this school
  //  Teacher      – the School Admin's Teacher setting, or this teacher's own access for the current year
  //  Parent       – can only be narrowed by the School Admin (never more than "own child")
  const p = perms && Array.isArray(perms[m.moduleKey]) ? perms[m.moduleKey] : null;
  if (!p) return builtIn;
  if (role === 'TEACHER' || role === 'SCHOOL_ADMIN') return p.includes(action);
  return builtIn && p.includes(action);
}

/** Modules that come free with another plan module but have their own access row (server: config/modules.js INCLUDED_WITH). */
export const INCLUDED_WITH: Record<string, string> = { CLASSES: 'STUDENTS', MARKS: 'EXAMS', QUESTION_PAPERS: 'EXAMS' };  // Classes & Group master now share the Students row on the server
/** Rows split out of an existing one: old saved access follows the parent (server: INHERIT_ACCESS). */
export const INHERIT_ACCESS: Record<string, string> = { CLASSES: 'STUDENTS' };
/** Adds the included modules, and lets settings saved before the split follow the parent module (also works with older servers). */
export function withIncluded(list: string[], perms: Record<string, string[]> | null): { modules: Set<string>; permissions: Record<string, string[]> | null } {
  const modules = new Set(list);
  const permissions = perms ? { ...perms } : null;
  for (const [child, parent] of Object.entries(INCLUDED_WITH)) {
    if (modules.has(parent)) modules.add(child);
  }
  for (const [child, parent] of Object.entries(INHERIT_ACCESS)) {
    if (permissions && !Array.isArray(permissions[child]) && Array.isArray(permissions[parent])) permissions[child] = [...permissions[parent]];
  }
  return { modules, permissions };
}

export function visibleModules(role: Role | undefined, entitled: Set<string>, perms: Record<string, string[]> | null = null): SchoolModule[] {
  if (!role) return [];
  return SCHOOL_MODULES.filter((m) => entitled.has(m.moduleKey) && can(role, perms, m, 'view'));
}

const LABELS: Record<string, string> = {
  dueDate: 'Due', fromDate: 'From', toDate: 'To', startDate: 'Starts', endDate: 'Ends', date: 'Date', scheduledAt: 'When',
  issuedOn: 'Issued', admissionNo: 'Adm. no', rollNo: 'Roll', staffId: 'Staff ID', vehicleNo: 'Vehicle', driverName: 'Driver',
  driverPhone: 'Phone', applicantType: 'For', appliedClass: 'Class', serialNo: 'Serial', amount: '₹', day: 'Day', period: 'Period',
  endTime: 'Until', capacity: 'Capacity', applicantName: 'Name', code: 'Code', maxMarks: 'Max marks', classTeacherId: 'Class teacher', subjectId: 'Subject', classId: 'Class', studentId: 'Student', academicYearId: 'Academic year',
  parentName: 'Parent', parentPhone: 'Mobile', employmentStatus: 'Status', billingType: 'Billing', feeSummary: 'Fees', balance: 'Balance ₹', studentNames: 'Children',
  appliedGroup: 'Group', group: 'Group', level: 'Level', position: 'Award', minStock: 'Min stock', audience: 'To', classIds: 'Classes',
  phone: 'Phone', month: 'Month', remark: 'Remarks', activity: 'Activity', assignedTeacherId: 'Teacher', transportRouteId: 'Bus route', transportStop: 'Pickup point', transportDropStop: 'Drop point', transportStatus: 'Transport facility', transportFeeApplicable: 'Transport fee', transportFeeAmount: 'Own transport fee', startWorkflow: 'Trip start', routeNumber: 'Route no', driverUserId: 'Driver login', morningStart: 'Morning start', eveningStart: 'Evening start', runDays: 'Runs on',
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

const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** One value, ready to show: names instead of ids, 12-hour times, weekday names, Student / Staff … */
export function showField(key: string, v: any, names: Record<string, string> = {}): string {
  if (v === null || v === undefined || v === '') return '—';
  // The server may send a linked record (class, year, student …) as an object instead of its id.
  if (v && typeof v === 'object' && !Array.isArray(v) && v._id) return names[String(v._id)] || (key === 'classId' ? classLabel(v) : v.name || v.title || '—');
  if (REF_KEYS[key]) return names[String(v?._id ?? v)] || v?.name || (/^[a-f\d]{24}$/i.test(String(v)) ? '…' : formatValue(v)); // never show a raw record id
  if (key === 'startTime' || key === 'endTime') return fmtTime(v);
  if (key === 'day' && Number(v) >= 1 && Number(v) <= 7) return DAYS[Number(v)];
  if (key === 'applicantType') return v === 'STAFF' ? 'Staff' : v === 'STUDENT' ? 'Student' : String(v);
  if (key === 'applicantName' || key === 'name') return capWords(v);
  return formatValue(v);
}

const money = (n: any) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
/** A value as people should read it: select labels, class names for several classes, fee balances, route totals … */
export function display(m: SchoolModule | undefined, key: string, item: any, names: Record<string, string> = {}): string {
  const v = item?.[key];
  const fl = m ? [...m.fields, ...(m.editFields || [])].find((x) => x.key === key) : undefined;
  if (fl?.type === 'chips' && Array.isArray(v)) return v.map((x) => fl.labels?.[x] || x).join(', ') || '—';
  if ((fl?.type === 'datetime' || ['requestedAt', 'completedAt', 'decidedAt'].includes(key)) && v) return new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  if (fl?.type === 'photo') return v ? 'Photo added' : '—';
  if (fl?.type === 'password') return v ? '••••••••' : '—';
  // notices sent to a chosen person (results, fee reminders, leave decisions …): readable for parents
  if (m?.key === 'notifications' && key === 'audience' && v === 'TARGETED') return 'For you';
  if (m?.key === 'gate-passes' && key === 'status') return ({ PENDING: 'Pending approval', APPROVED: 'Approved', REJECTED: 'Rejected' } as Record<string, string>)[v] || v;
  if (fl?.labels && v !== undefined && v !== null && v !== '') return fl.labels[String(v)] || String(v);
  if (m?.key === 'fee-invoices') {
    if (key === 'balance') return money(Math.max(0, (item.amount || 0) - (item.discount || 0) - (item.paid || 0)));
    if (key === 'amount') return money(Math.max(0, (v || 0) - (item.discount || 0)));
    if (key === 'status') return v === 'PAID' ? 'Fully paid' : v === 'PARTIAL' ? 'Partial' : v === 'UNPAID' ? 'Unpaid' : String(v ?? '—');
    if (key === 'category') return v === 'TRANSPORT' ? 'Transport' : 'Fees';
  }
  if (m?.key === 'fee-structures' && key === 'components' && Array.isArray(v)) return `${v.length} component${v.length === 1 ? '' : 's'} · total ${money(v.reduce((a: number, c: any) => a + (Number(c.amount) || 0), 0))}`;
  if (key === 'feeSummary' && v) return `${money(v.collected)} of ${money(v.billed)} collected · ${v.unpaid || 0} unpaid`;
  if (key === 'billingType') return v === 'TERM' ? `Term · ${money(item.termFee)}` : `Monthly · ${money(item.monthlyFee)}`;
  if (key === 'classIds' && Array.isArray(v)) return v.map((id) => names[String(id)] || '…').join(', ') || '—';
  if (key === 'studentNames' && Array.isArray(v)) return v.join(', ') || '—';
  if (key === 'scheduledAt' && v) return new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  if (key === 'audience' && v) return ({ ALL: m?.key === 'meetings' ? 'All' : 'Everyone', PARENTS: 'Parents', TEACHERS: 'Teachers', STUDENTS: 'Students', CLASS: 'A class' } as Record<string, string>)[v] || v;
  if (key === 'isActive' && m?.key === 'groups') return v === false ? 'Inactive' : 'Active';
  if (key === 'employmentStatus') return ({ WORKING: 'Working', NOTICE_PERIOD: 'Notice period', RELIEVED: 'Relieved' } as Record<string, string>)[v] || 'Working';
  if (key === 'appliedClass' || (key === 'name' && m?.key === 'classes')) return CLASS_OPTIONS.find(([x]) => x === v)?.[1] || capWords(v);
  if (key === 'leaveType') return ({ LEAVE: 'Leave', OD: 'On duty (OD)', PERMISSION: 'Permission' } as Record<string, string>)[v] || 'Leave';
  if (key === 'net' || key === 'basic') return money(v);
  if (key === 'previousInstitutionCertificates' && Array.isArray(v)) return v.map((c: any) => [c.name, c.institution, c.year].filter(Boolean).join(' · ')).join('\n') || '—';
  return showField(key, v, names);
}

/** Main line of a record in lists / details (with sensible fallbacks). */
export function recordTitle(m: SchoolModule, item: any, names: Record<string, string> = {}): string {
  const v = item?.[m.titleField];
  if (v !== undefined && v !== null && v !== '') return display(m, m.titleField, item, names);
  if (m.key === 'leaves') return item?.reason ? capWords(item.reason) : 'Leave request';
  if (m.key === 'timetable') return item?.period ? `Period ${item.period}` : 'Period';
  return '—';
}

/** Values computed from other fields (shown even though the record has no such field). */
const VIRTUAL: Record<string, string[]> = { 'fee-invoices': ['balance'] };
export function subtitle(m: SchoolModule, item: any, names: Record<string, string> = {}): string {
  return m.subtitleFields
    .filter((k) => k !== m.titleField && ((VIRTUAL[m.key] || []).includes(k) || (item[k] !== undefined && item[k] !== null && item[k] !== '' && !(Array.isArray(item[k]) && !item[k].length))))
    .map((k) => (['body', 'description', 'notes', 'reason', 'applicantType', 'leaveType', 'day', 'classId', 'studentId', 'classIds', 'studentNames', 'feeSummary', 'billingType', 'audience', 'scheduledAt', 'category', 'level'].includes(k)
      ? display(m, k, item, names) : `${LABELS[k] || k}: ${display(m, k, item, names)}`))
    .join(' · ');
}

/** The pick-lists a module's list / details need names from. */
export function refSourcesOf(m: SchoolModule): RefSource[] {
  const keys = [m.titleField, ...m.subtitleFields, ...m.fields.map((f) => f.key), ...m.fields.flatMap((f) => (f.sub || []).map((c) => c.key))];
  const out = new Set(keys.filter((k) => REF_KEYS[k]).map((k) => REF_KEYS[k]));
  if (keys.includes('classIds') || m.fields.some((f) => f.type === 'classStudent' || f.type === 'invoiceStudents')) out.add('classes');
  if (m.fields.some((f) => f.type === 'classStudent' || f.type === 'invoiceStudents')) out.add('students');
  return [...out];
}

export function labelFor(m: SchoolModule, key: string): string {
  return m.fields.find((x) => x.key === key)?.label || LABELS[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}
