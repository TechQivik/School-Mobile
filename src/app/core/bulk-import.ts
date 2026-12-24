/**
 * Bulk CSV upload – same columns, name matching and checks as the website's "Bulk upload",
 * so one CSV works on both. Columns come from the website (School-Frontend moduleConfig).
 */
import { EXTRA_CATEGORIES, EXTRA_LEVELS, capWords, classLabel } from './modules';

/** [key, label, type, options | ref source | sub-columns, '*' when required] */
export type BulkField = [string, string, string, any, string];

export const BULK_FIELDS: Record<string, BulkField[]> = {"students": [["admissionNo", "Admission No", "text", null, "*"], ["name", "Name", "text", null, "*"], ["classId", "Class / section", "ref", "classes", "*"], ["rollNo", "Roll No", "text", null, ""], ["parentName", "Parent name", "text", null, "*"], ["parentOccupation", "Parent occupation", "text", null, ""], ["parentPhone", "Parent mobile number", "text", "*", ""], ["guardianName", "Guardian name", "text", null, ""], ["dob", "DOB", "date", null, ""], ["gender", "Gender", "select", [["MALE", "Male"], ["FEMALE", "Female"], ["OTHER", "Other"]], ""], ["status", "Status", "select", [["ACTIVE", "Active"], ["TC_ISSUED", "TC issued"], ["ALUMNI", "Alumni"]], ""], ["transportRouteId", "Transport route (if the student uses the school bus)", "ref", "transport-routes", ""], ["address", "Address", "text", null, ""]], "teachers": [["staffCategory", "Staff category", "select", [["TEACHER", "Teaching Staff"], ["OFFICE_STAFF", "Office Staff"]], "*"], ["staffId", "Staff ID", "text", null, "*"], ["name", "Name", "text", null, "*"], ["phone", "Phone", "text", null, ""], ["email", "Email", "text", null, ""], ["qualification", "Qualification", "text", null, ""], ["joiningDate", "Joining date", "date", null, ""], ["experienceYears", "Years of experience", "number", null, ""], ["guardianName", "Guardian name", "text", null, ""], ["guardianPhone", "Guardian phone", "text", null, ""], ["maritalStatus", "Marital status", "select", [["MARRIED", "Married"], ["UNMARRIED", "Unmarried"]], ""], ["employmentStatus", "Working status", "select", [["WORKING", "Working"], ["NOTICE_PERIOD", "Notice period"], ["RELIEVED", "Relieved"]], ""], ["noticePeriodDays", "Notice period (days)", "number", null, ""], ["basicSalary", "Basic salary", "number", null, ""], ["salaryAllowances", "Salary allowances", "number", null, ""], ["salaryDeductions", "Salary deductions", "number", null, ""]], "parents": [["name", "Name", "text", null, "*"], ["phone", "Mobile number", "text", null, "*"], ["email", "Username / email", "text", null, "*"], ["password", "Password (minimum 10 characters)", "password", null, "*"], ["occupation", "Occupation", "text", null, ""], ["guardianName", "Guardian name", "text", null, ""], ["studentIds", "Children / students", "custom", null, "*"]], "classes": [["name", "Class", "select", [["Pre-KG", "Pre-KG"], ["LKG", "LKG"], ["UKG", "UKG"], ["1", "1st Std"], ["2", "2nd Std"], ["3", "3rd Std"], ["4", "4th Std"], ["5", "5th Std"], ["6", "6th Std"], ["7", "7th Std"], ["8", "8th Std"], ["9", "9th Std"], ["10", "10th Std"], ["11", "11th Std"], ["12", "12th Std"]], "*"], ["group", "Group (11th and 12th only)", "ref", "groups", ""], ["section", "Section", "text", null, ""], ["board", "Board", "select", ["MATRIC", "CBSE", "ICSE", "ISC", "STATE", "IGCSE"], "*"], ["academicYearId", "Academic year", "ref", "academic-years", "*"], ["classTeacherId", "Class teacher", "ref", "teachers", ""], ["capacity", "Capacity", "number", null, ""]], "subjects": [["name", "Subject", "text", null, "*"], ["code", "Code", "text", null, ""], ["classId", "Class", "ref", "classes", ""], ["teacherId", "Teaching Staff", "ref", "teachers", ""], ["maxMarks", "Max marks", "number", null, ""]], "admissions": [["applicantName", "Applicant", "text", null, "*"], ["appliedClass", "Applied class", "select", [["Pre-KG", "Pre-KG"], ["LKG", "LKG"], ["UKG", "UKG"], ["1", "1st Std"], ["2", "2nd Std"], ["3", "3rd Std"], ["4", "4th Std"], ["5", "5th Std"], ["6", "6th Std"], ["7", "7th Std"], ["8", "8th Std"], ["9", "9th Std"], ["10", "10th Std"], ["11", "11th Std"], ["12", "12th Std"]], ""], ["appliedGroup", "Group", "ref", "groups", ""], ["parentName", "Parent name", "text", null, ""], ["parentOccupation", "Parent occupation", "text", null, ""], ["guardianName", "Guardian name", "text", null, ""], ["phone", "Parent mobile number", "text", null, ""], ["status", "Status", "select", ["APPLIED", "SHORTLISTED", "APPROVED", "REJECTED"], ""]], "exams": [["name", "Exam name", "text", null, "*"], ["classId", "Class / section", "ref", "classes", "*"], ["term", "Term", "text", null, ""], ["startDate", "Start date", "date", null, ""], ["endDate", "End date", "date", null, ""], ["schedule", "Subjects & marks (needed for marks entry)", "lines", [["subjectId", "Subject", "classSubject", "subjects", ""], ["date", "Exam date", "date", null, ""], ["startTime", "Start time", "time", null, ""], ["endTime", "End time", "time", null, ""], ["maxMarks", "Max marks", "number", null, ""], ["passMarks", "Min marks", "number", null, ""]], ""]], "fee-structures": [["name", "Name", "text", null, "*"], ["academicYearId", "Academic year", "ref", "academic-years", "*"], ["classIds", "Classes (select all sections sharing these fees)", "multiRef", "classes", "*"], ["components", "Fee components", "lines", [["title", "Title", "text", null, ""], ["amount", "Amount", "number", null, ""], ["dueDate", "Due date", "date", null, ""]], ""]], "fee-invoices": [["studentId", "Student", "ref", "students-all", "*"], ["title", "Title", "text", null, "*"], ["amount", "Amount", "number", null, "*"], ["discount", "Discount", "number", null, ""], ["dueDate", "Due date", "date", null, ""]], "transport": [["name", "Route", "text", null, "*"], ["vehicleNo", "Vehicle no", "text", null, ""], ["driverName", "Driver name", "text", null, ""], ["driverPhone", "Driver phone", "text", null, ""], ["billingType", "Billing cycle", "select", [["MONTHLY", "Monthly"], ["TERM", "Term"]], "*"], ["monthlyFee", "Monthly fee", "number", null, "*"], ["termFee", "Fee per term", "number", null, "*"]], "inventory": [["name", "Item", "text", null, "*"], ["category", "Category", "text", null, ""], ["quantity", "Quantity", "number", null, ""], ["minStock", "Min stock", "number", null, ""], ["unit", "Unit", "text", null, ""]]};

/** Where each module's rows go and how the school branch is set. */
export const BULK_CFG: Record<string, { post: string; branch: 'pick' | 'none' }> = {
  students: { post: '/school/students', branch: 'pick' },
  teachers: { post: '/school/teachers/with-certificates', branch: 'pick' },
  parents: { post: '/school/parents/with-login', branch: 'none' },
  classes: { post: '/school/classes', branch: 'pick' },
  subjects: { post: '/school/subjects', branch: 'pick' },
  admissions: { post: '/school/admissions', branch: 'pick' },
  exams: { post: '/school/exams', branch: 'none' },
  'fee-structures': { post: '/school/fee-structures', branch: 'pick' },
  'fee-invoices': { post: '/school/fee-invoices', branch: 'none' },
  transport: { post: '/school/transport-routes', branch: 'pick' },
  inventory: { post: '/school/inventory', branch: 'pick' },
  // sheet 24 Dec #57
  'extra-curricular': { post: '/school/extra-curricular', branch: 'none' },
  events: { post: '/school/events', branch: 'pick' },
};
export const BULK_KEYS = new Set(Object.keys(BULK_CFG));

/** Attendance CSV (website: Attendance → Bulk upload). Rows are grouped per date + class and saved as whole sheets. */
const ATT: BulkField[] = [
  ['date', 'Date (YYYY-MM-DD)', 'date', null, '*'],
  ['classId', 'Class', 'ref', 'classes', '*'],
  ['person', 'Student name / admission no / ID or staff name / staff ID', 'text', null, '*'],
  ['forenoon', 'Forenoon (PRESENT or ABSENT)', 'select', ['PRESENT', 'ABSENT'], '*'],
  ['afternoon', 'Afternoon (PRESENT or ABSENT)', 'select', ['PRESENT', 'ABSENT'], '*'],
];
BULK_FIELDS['student-attendance'] = ATT;
BULK_FIELDS['staff-attendance'] = ATT.filter((f) => f[0] !== 'classId');
// Extra curricular: one row per student (admission no or exact name); Events / holidays
BULK_FIELDS['extra-curricular'] = [['studentId', 'Student (admission no or name)', 'ref', 'students-all', '*'], ['activity', 'Activity / event', 'text', null, '*'],
  ['category', 'Category', 'select', EXTRA_CATEGORIES, ''],
  ['level', 'Level', 'select', EXTRA_LEVELS, ''],
  ['position', 'Position / award', 'text', null, ''], ['achievement', 'Achievement details', 'text', null, ''], ['date', 'Date (YYYY-MM-DD)', 'date', null, ''], ['remarks', 'Remarks', 'text', null, '']];
BULK_FIELDS['events'] = [['name', 'Event / holiday name', 'text', null, '*'], ['type', 'Type', 'select', [['EVENT', 'Event'], ['HOLIDAY', 'Holiday']], '*'], ['date', 'Date (YYYY-MM-DD)', 'date', null, '*'],
  ['endDate', 'To date (YYYY-MM-DD)', 'date', null, ''], ['description', 'Description', 'text', null, '']];
export const isAttendanceKey = (k: string) => k === 'student-attendance' || k === 'staff-attendance';
export function validAttendanceDate(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
}

/** Group attendance rows into sheets (same checks as the website). */
export function groupAttendance(key: string, rows: { line: number; payload: any }[], people: any[], classes: any[], branchId: string) {
  const student = key === 'student-attendance';
  const failures: string[] = [];
  const groups = new Map<string, { type: string; date: string; classId: string; branchId: string; rows: { line: number; value: any }[]; seen: Set<string> }>();
  for (const r of rows) {
    const row = r.payload, raw = String(row.person || '').trim().toLowerCase();
    const hits = people.filter((p) => String(p._id) === String(row.person) || String(p.name || '').trim().toLowerCase() === raw
      || String((student ? p.admissionNo : p.staffId) || '').trim().toLowerCase() === raw);
    if (hits.length !== 1) { failures.push(`Row ${r.line}: ${hits.length ? 'Person matches multiple records; use an ID.' : 'Person not found; check the name, admission no, staff ID, or ID.'}`); continue; }
    const person = hits[0];
    const cls = student ? classes.find((c) => String(c._id) === String(row.classId)) : null;
    if (student && !cls) { failures.push(`Row ${r.line}: Class not found.`); continue; }
    const type = student ? 'STUDENT' : 'STAFF', b = student ? String(cls.branchId?._id || cls.branchId || '') : branchId;
    const gk = [type, row.date, cls?._id || '', b].join('|');
    const g = groups.get(gk) || { type, date: row.date, classId: cls?._id || '', branchId: b, rows: [] as { line: number; value: any }[], seen: new Set<string>() };
    if (g.seen.has(String(person._id))) { failures.push(`Row ${r.line}: Person is repeated for the same date and class.`); continue; }
    g.seen.add(String(person._id));
    g.rows.push({ line: r.line, value: { personId: person._id, forenoon: row.forenoon, afternoon: row.afternoon } });
    groups.set(gk, g);
  }
  return { failures, groups: [...groups.values()] };
}

/** Linked lists the CSV names are matched against. */
export const BULK_REFS: Record<string, { path: string; query?: Record<string, any>; label: (x: any) => string; value?: (x: any) => string }> = {
  classes: { path: '/school/classes', label: classLabel },
  'transport-routes': { path: '/school/transport-routes', label: (r) => capWords(r.name) },
  teachers: { path: '/school/teachers', label: (t) => `${capWords(t.name)}${t.staffId ? ' (' + t.staffId + ')' : ''}` },
  groups: { path: '/school/groups', query: { active: true }, label: (g) => g.name, value: (g) => g.name },
  'academic-years': { path: '/school/academic-years', label: (y) => `${y.name}${y.isCurrent ? ' (current)' : ''}` },
  subjects: { path: '/school/subjects', label: (s) => capWords(s.name) },
  'students-all': { path: '/school/students', label: (s) => `${capWords(s.name)}${s.admissionNo ? ' (' + s.admissionNo + ')' : ''}` },
};

const norm = (v: any) => String(v).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
export const csvHeader = (f: BulkField) => (f[0] === 'classId' ? 'Class' : f[0] === 'classIds' ? 'Classes' : f[1]);

export function sampleCsv(key: string): string {
  return '\uFEFF' + BULK_FIELDS[key].map((f) => (/[",]/.test(csvHeader(f)) ? `"${csvHeader(f).replace(/"/g, '""')}"` : csvHeader(f))).join(',') + '\r\n';
}

/** Which linked lists a module's CSV needs. */
export function refKeys(key: string): string[] {
  const fs = BULK_FIELDS[key] || [];
  const out = fs.flatMap((f) => (f[2] === 'lines' ? [f, ...f[3]] : [f])).filter((f: BulkField) => ['ref', 'multiRef', 'uniqueRef', 'classSubject'].includes(f[2])).map((f: BulkField) => f[3]);
  if (fs.some((f) => f[0] === 'studentIds')) out.push('students-all');
  return [...new Set(out)];
}

export function parseCsv(text: string, fields: BulkField[]): { line: number; values: Record<string, string> }[] {
  const rows: string[][] = [];
  let row: string[] = [], value = '', quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { value += '"'; i++; }
      else if (ch === '"') quoted = false;
      else value += ch;
    } else if (ch === '"' && value === '') quoted = true;
    else if (ch === ',') { row.push(value); value = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      row.push(value); value = '';
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else value += ch;
  }
  if (quoted) throw new Error('The CSV file has an unclosed quoted value.');
  row.push(value);
  if (row.some((c) => c.trim())) rows.push(row);
  if (!rows.length) throw new Error('The CSV file is empty.');
  const headers = rows[0].map((h) => h.trim());
  if (!headers[0] || new Set(headers).size !== headers.length) throw new Error('CSV column names must be present and unique.');
  const map = new Map<string, string>();
  for (const f of fields) { map.set(norm(f[0]), f[0]); map.set(norm(csvHeader(f)), f[0]); }
  const mapped = headers.map((h) => map.get(norm(h)) || h);
  if (new Set(mapped).size !== mapped.length) throw new Error('CSV contains duplicate columns for the same field.');
  return rows.slice(1).map((cells, idx) => {
    if (cells.length > headers.length) throw new Error(`Row ${idx + 2} has more values than the header.`);
    return { line: idx + 2, values: Object.fromEntries(mapped.map((h, i) => [h, (cells[i] || '').trim()])) };
  }).filter((r) => Object.values(r.values).some(Boolean));
}

function match(raw: string, src: string, lists: Record<string, any[]>): string {
  if (!raw) return '';
  const items = lists[src] || [], s = BULK_REFS[src];
  const val = s.value || ((x: any) => x._id);
  const exact = items.find((x) => String(val(x)) === raw);
  if (exact) return String(val(exact));
  const hits = items.filter((x) => String(s.label(x)).trim().toLowerCase() === raw.toLowerCase());
  if (hits.length === 1) return String(val(hits[0]));
  if (hits.length > 1) throw new Error(`"${raw}" matches multiple ${src}; use its ID instead.`);
  if (src.startsWith('students')) {   // students: admission number, then plain name
    const v = raw.trim().toLowerCase();
    let more = items.filter((x) => String(x.admissionNo || '').trim().toLowerCase() === v);
    if (!more.length) more = items.filter((x) => String(x.name || '').trim().toLowerCase() === v);
    if (more.length === 1) return String(val(more[0]));
    if (more.length > 1) throw new Error(`"${raw}" matches several students; use the admission number.`);
  }
  throw new Error(`"${raw}" was not found in ${src}. Use an exact name or ID.`);
}

export function parseField(raw: string, f: BulkField, lists: Record<string, any[]>): any {
  const [key, , type, options] = f;
  if (!raw) return undefined;
  if (type === 'number') { const n = Number(raw); if (!Number.isFinite(n)) throw new Error(`${key} must be a number.`); return n; }
  if (type === 'checkbox') {
    if (/^(true|yes|1)$/i.test(raw)) return true;
    if (/^(false|no|0)$/i.test(raw)) return false;
    throw new Error(`${key} must be TRUE or FALSE.`);
  }
  if (type === 'select') {
    const choice = (options || []).map((o: any) => (Array.isArray(o) ? o : [o, o])).find(([v, s]: any) => String(v).toLowerCase() === raw.toLowerCase() || String(s).toLowerCase() === raw.toLowerCase());
    if (!choice) throw new Error(`${key} must match one of its listed options.`);
    return choice[0];
  }
  if (type === 'ref' || type === 'uniqueRef' || type === 'classSubject') return match(raw, options, lists);
  if (type === 'multiRef') return raw.split('|').map((v) => v.trim()).filter(Boolean).map((v) => match(v, options, lists));
  if (type === 'lines') {
    let rows: any;
    try { rows = JSON.parse(raw); } catch { throw new Error(`${key} must be a JSON array.`); }
    if (!Array.isArray(rows)) throw new Error(`${key} must be a JSON array.`);
    return rows.map((row: any, i: number) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`${key} item ${i + 1} must be a JSON object.`);
      return Object.fromEntries((options as BulkField[]).map((sf) => [sf[0], parseField(row[sf[0]] == null ? '' : String(row[sf[0]]), sf, lists)]).filter(([, v]) => v !== undefined));
    });
  }
  if (type === 'custom' && key === 'studentIds') {
    let vals: any[];
    if (raw.startsWith('[')) {
      try { vals = JSON.parse(raw); } catch { throw new Error(`${key} must be a JSON array or values separated by |.`); }
      if (!Array.isArray(vals)) throw new Error(`${key} must be a JSON array.`);
    } else vals = raw.split('|').map((v) => v.trim()).filter(Boolean);
    return vals.map((v) => match(String(v), 'students-all', lists));
  }
  return raw;
}

/** Same checks as the website before a row is sent. */
export function validateRow(key: string, v: any): string {
  if (isAttendanceKey(key)) return !validAttendanceDate(v.date) ? 'Date must be a valid date in YYYY-MM-DD format.' : key === 'student-attendance' && !v.classId ? 'Choose a class for student attendance.' : '';
  if (key === 'teachers' && ['experienceYears', 'noticePeriodDays', 'basicSalary', 'salaryAllowances', 'salaryDeductions'].some((k) => v[k] !== undefined && v[k] !== '' && Number(v[k]) < 0)) return 'Experience, notice period and salary values cannot be negative.';
  if (key === 'parents') return !v.studentIds?.length ? 'Select at least one student for this parent.' : v.password && v.password.length < 10 ? 'Password must be at least 10 characters.' : '';
  if (key === 'exams') {
    if (v.startDate && v.endDate && v.endDate < v.startDate) return 'The end date cannot be before the start date.';
    const sch = v.schedule || [], ids = sch.map((r: any) => r.subjectId).filter(Boolean).map(String);
    if (new Set(ids).size !== ids.length) return 'Choose a subject only once in the exam schedule.';
    for (const r of sch) {
      if (!r.subjectId && Object.values(r).some((x) => x !== '' && x != null)) return 'Choose a subject for every schedule row.';
      if (r.subjectId && (!r.startTime || !r.endTime)) return 'Choose both start and end times for every scheduled subject.';
      if (r.startTime && r.endTime && r.endTime <= r.startTime) return 'Each subject end time must be after its start time.';
      if (r.maxMarks !== undefined && r.passMarks !== undefined && Number(r.passMarks) > Number(r.maxMarks)) return 'Min marks cannot be more than the max marks.';
    }
  }
  return '';
}
export function toBody(key: string, v: any): any {
  if (key === 'teachers' && v.employmentStatus !== 'NOTICE_PERIOD') delete v.noticePeriodDays;
  return v;
}
export function confirmText(key: string, rows: { payload: any }[]): string {
  if (isAttendanceKey(key)) return 'Attendance upload replaces the saved attendance sheet for each date and class included. Continue?';
  if (key === 'admissions' && rows.some((r) => r.payload.status === 'APPROVED')) return 'This CSV includes approved admission applications. Continue importing them as approved?';
  return '';
}
