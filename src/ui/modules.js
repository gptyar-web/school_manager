import { hasCapability } from "../domain/permissions.js";
import { escapeHtml, formatDate, formatDateTime, formatNumber } from "../utils/format.js";

const e = escapeHtml;
const ROLE_LABELS = { admin: "مدیر اجرایی", deputy: "معاون", teacher: "دبیر", student: "دانش‌آموز", gate: "نماینده درب", manager: "مدیر کل" };
const TITLES = {
  dashboard: "داشبورد", "dashboard-kh2": "داشبورد اجرایی", students: "دانش‌آموزان", "students-kh2": "دانش‌آموزان اجرایی", teachers: "دبیران", staff: "کارکنان اجرایی", classes: "کلاس‌ها", behavior: "رفتار و انضباط", "question-bank": "بانک سؤال",
  grades: "نمرات و کارنامه", "grades-kh2": "نمرات سامانه اجرایی", attendance: "حضور و غیاب", "attendance-kh2": "حضور دفتر دیجیتال", delays: "تأخیرهای ورود", appeals: "اعتراض‌ها",
  assignments: "تکالیف", exams: "آزمون‌ها", "exam-session": "شرکت در آزمون", timetable: "برنامه هفتگی",
  calendar: "تقویم مدرسه", forms: "فرم‌ها", "form-fill": "تکمیل فرم", polls: "نظرسنجی‌ها",
  "poll-results": "نتایج نظرسنجی", extracurricular: "فوق‌برنامه", appointments: "ملاقات اولیا",
  reports: "گزارش‌ها", "reports-kh2": "گزارش‌های اجرایی", "student-profile-kh2": "پرونده اجرایی دانش‌آموز", search: "جست‌وجوی سراسری", inbox: "صندوق پیام", "inbox-kh2": "صندوق پیام اجرایی", ledger: "دفتر دیجیتال", "access-review": "تأیید نقش‌های واردشده",
  "student-profile": "پرونده دانش‌آموز", "bale-link": "اتصال به بازوی بله", "school-bells": "مدیریت زنگ‌ها و پیام‌رسان‌ها", settings: "تنظیمات"
};
const NAV = [
  { id: "dashboard", label: "داشبورد", group: "عمومی", icon: "grid", caps: ["dashboard:read"], kh2: false },
  { id: "dashboard-kh2", label: "داشبورد اجرایی", group: "عمومی", icon: "grid", caps: ["dashboard:read"], kh2: true },
  { id: "search", label: "جست‌وجوی سراسری", group: "عمومی", icon: "search", caps: ["dashboard:read"], kh2: false },
  { id: "students", label: "دانش‌آموزان", group: "آموزشی", icon: "users", caps: ["students:read", "students:read:assigned", "profile:read:self"], kh2: false },
  { id: "students-kh2", label: "دانش‌آموزان اجرایی", group: "آموزشی", icon: "users", caps: ["students:read", "delays:create:others"], kh2: true },
  { id: "teachers", label: "دبیران", group: "آموزشی", icon: "teacher", caps: ["users:manage", "classes:read"], kh2: false },
  { id: "staff", label: "کارکنان اجرایی", group: "اجرایی", icon: "users", caps: ["students:read", "ledger:manage", "users:manage"], kh2: true },
  { id: "classes", label: "کلاس‌ها و پایه‌ها", group: "آموزشی", icon: "school", caps: ["classes:read", "class:read"], kh2: false },
  { id: "grades", label: "نمرات و کارنامه", group: "آموزشی", icon: "check", caps: ["grades:write", "grades:read:self"], kh2: false },
  { id: "grades-kh2", label: "نمرات سامانه اجرایی", group: "آموزشی", icon: "check", caps: ["grades:read:self", "users:manage"], kh2: true },
  { id: "attendance", label: "حضور و غیاب", group: "آموزشی", icon: "calendar", caps: ["attendance:write", "attendance:manage", "attendance:read:self"], kh2: false },
  { id: "attendance-kh2", label: "حضور دفتر دیجیتال", group: "آموزشی", icon: "calendar", caps: ["attendance:read:self"], kh2: true },
  { id: "behavior", label: "رفتار و انضباط", group: "آموزشی", icon: "check", caps: ["students:read:assigned", "profile:read:self", "users:manage"], kh2: false },
  { id: "assignments", label: "تکالیف", group: "آموزشی", icon: "book", caps: ["assignments:manage", "assignments:submit"], kh2: false },
  { id: "exams", label: "آزمون‌ها", group: "آموزشی", icon: "check", caps: ["exams:manage", "exams:take"], kh2: false },
  { id: "question-bank", label: "بانک سؤال", group: "آموزشی", icon: "book", caps: ["exams:manage"], kh2: false },
  { id: "timetable", label: "برنامه هفتگی", group: "آموزشی", icon: "calendar", caps: ["classes:read", "class:read"], kh2: false },
  { id: "delays", label: "تأخیرهای ورود", group: "اجرایی", icon: "clock", caps: ["delays:manage", "delays:read:own", "delays:create:others", "appeals:review:limited", "appeals:create"], kh2: true },
  { id: "appeals", label: "اعتراض‌های تأخیر", group: "اجرایی", icon: "message", caps: ["delays:manage", "delays:read:own", "appeals:review:limited", "appeals:create"], kh2: true },
  { id: "ledger", label: "دفتر دیجیتال دبیر", group: "اجرایی", icon: "book", caps: ["ledger:manage"], kh2: true },
  { id: "inbox", label: "اعلان‌ها و پیام‌ها", group: "ارتباطات", icon: "bell", caps: ["dashboard:read"], kh2: false },
  { id: "inbox-kh2", label: "صندوق پیام اجرایی", group: "ارتباطات", icon: "bell", caps: ["dashboard:read"], kh2: true },
  { id: "calendar", label: "تقویم مدرسه", group: "ارتباطات", icon: "calendar", caps: ["dashboard:read"], kh2: false },
  { id: "forms", label: "فرم‌ها", group: "ارتباطات", icon: "file", caps: ["dashboard:read"], kh2: false },
  { id: "polls", label: "نظرسنجی‌ها", group: "ارتباطات", icon: "message", caps: ["dashboard:read"], kh2: false },
  { id: "extracurricular", label: "فوق‌برنامه", group: "امور مدرسه", icon: "school", caps: ["dashboard:read"], kh2: false },
  { id: "appointments", label: "ملاقات اولیا", group: "امور مدرسه", icon: "calendar", caps: ["dashboard:read"], kh2: false },
  { id: "reports", label: "گزارش‌ها", group: "مدیریت", icon: "chart", caps: ["reports:read"], kh2: false },
  { id: "reports-kh2", label: "گزارش‌های اجرایی", group: "مدیریت", icon: "chart", caps: ["reports:read"], kh2: true },
  { id: "bale-link", label: "اتصال به بازوی بله", group: "حساب کاربری", icon: "link", caps: ["dashboard:read"], kh2: true },
  { id: "school-bells", label: "مدیریت زنگ‌ها و پیام‌رسان‌ها", group: "مدیریت", icon: "bell", caps: ["users:manage"], kh2: true },
  { id: "access-review", label: "تأیید نقش‌های واردشده", group: "مدیریت", icon: "check", caps: ["users:manage"], kh2: false },
  { id: "settings", label: "تنظیمات سامانه", group: "مدیریت", icon: "settings", caps: ["users:manage"], kh2: false }
];

export function moduleTitle(key) { return TITLES[key] || "سامانه مدرسه"; }
export function getVisibleModules(context) {
  const kh2Only = context?.profile?.source_system === "kh2";
  const kh2RoleKeys = (context?.roles || []).filter(role => role.source_system === "kh2").map(role => role.role_key);
  const hasKh2Role = kh2RoleKeys.length > 0;
  return NAV.filter(item => {
    if (kh2Only && !item.kh2) return false;
    if (item.id === "access-review" && context?.profile?.role !== "manager") return false;
    if (item.id === "bale-link") return hasCapability(context, "dashboard:read", { sourceSystem: "system" }) || hasCapability(context, "dashboard:read", { sourceSystem: "kh2" });
    if (item.id === "school-bells") {
      return hasCapability(context, "users:manage", { sourceSystem: "system" }) ||
        hasCapability(context, "users:manage", { sourceSystem: "kh2" });
    }
    if (item.id === "students-kh2" && !(kh2RoleKeys.includes("manager") || kh2RoleKeys.includes("gate_representative") || context?.profile?.gate_assigned_at)) return false;
    if (item.id === "grades-kh2" && !(kh2RoleKeys.includes("manager") || kh2RoleKeys.includes("student"))) return false;
    if (item.id === "attendance-kh2" && !kh2RoleKeys.includes("student")) return false;
    if (!kh2Only && item.kh2 && !hasKh2Role) return false;
    if (item.kh2 && !item.caps.some(capability => hasCapability(context, capability, { sourceSystem: "kh2" }))) return false;
    if (!item.kh2 && !item.caps.some(capability => hasCapability(context, capability, { sourceSystem: "system" }))) return false;
    return true;
  });
}
export function renderNavigation(context, active) {
  const items = getVisibleModules(context);
  const groups = [...new Set(items.map(item => item.group))];
  return groups.map(group => '<section class="nav-group"><div class="nav-label">' + e(group) + '</div>' +
    items.filter(item => item.group === group).map(item =>
      '<button type="button" class="nav-item ' + (active === item.id ? "active" : "") +
      '" data-action="open-module" data-module="' + e(item.id) + '"><span class="nav-icon">' +
      navIcon(item.icon) + '</span><span>' + e(item.label) + '</span></button>'
    ).join("") + '</section>').join("");
}
function navIcon(name) {
  const paths = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    teacher: '<path d="M4 20h16M6 17V5l6-2 6 2v12M9 9h6M9 13h6"/>',
    school: '<path d="M3 10.5 12 4l9 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/><path d="M9 21v-6h6v6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 5.5v16.5M8 7h8M8 11h8"/>',
    message: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    chart: '<path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 6-7"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.8.2l-.2.1h-3.4l-.1-.2a1.7 1.7 0 0 0-1.7-.9l-.2.1-2.9-1.7.1-.2a1.7 1.7 0 0 0-.2-1.8l-.1-.2v-3.4l.2-.1a1.7 1.7 0 0 0 .9-1.7l-.1-.2 1.7-2.9.2.1a1.7 1.7 0 0 0 1.8-.2l.2-.1h3.4l.1.2a1.7 1.7 0 0 0 1.7.9l.2-.1 2.9 1.7-.1.2a1.7 1.7 0 0 0 .2 1.8l.1.2z"/>'
  };
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.grid) + "</svg>";
}
function page(title, description, body) {
  return '<section class="module-page"><header class="page-heading"><div><h1>' + e(title) + '</h1><p>' + e(description || "") + '</p></div></header>' + body + '</section>';
}
function empty(message) { return '<div class="empty-state">' + e(message || "موردی برای نمایش وجود ندارد.") + '</div>'; }
function table(headers, data) {
  if (!data?.length) return empty("رکوردی برای نمایش وجود ندارد.");
  return '<div class="table-wrap"><table><thead><tr>' + headers.map(x => '<th>' + e(x) + '</th>').join("") +
    '</tr></thead><tbody>' + data.map(row => '<tr>' + row.map(cell => '<td>' + (cell == null ? "—" : String(cell)) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
}
function select(name, items, label, value = "", required = true) {
  const options = (items || []).map(item => {
    const id = typeof item === "string" ? item : item.id;
    const title = typeof item === "string" ? item : (label ? label(item) : item.title || item.full_name || item.name || id);
    return '<option value="' + e(id) + '" ' + (String(id) === String(value) ? "selected" : "") + '>' + e(title) + '</option>';
  }).join("");
  return '<select name="' + e(name) + '" ' + (required ? "required" : "") + '><option value="">انتخاب کنید</option>' + options + '</select>';
}
function field(name, label, type = "text", required = true, attrs = "") {
  return '<label class="module-field"><span>' + e(label) + '</span><input name="' + e(name) + '" type="' + e(type) + '" ' + (required ? "required" : "") + " " + attrs + '></label>';
}
function textarea(name, label, required = false, attrs = "") {
  return '<label class="module-field"><span>' + e(label) + '</span><textarea name="' + e(name) + '" ' + (required ? "required" : "") + " " + attrs + '></textarea></label>';
}
function card(title, body) { return '<section class="module-card"><div class="module-card-head"><h2>' + e(title) + '</h2></div>' + body + '</section>'; }
function profileMap(core) { return new Map((core?.profiles || []).map(person => [person.id, person])); }
function classMap(core) { return new Map((core?.classes || []).map(item => [item.id, item])); }
function subjectMap(core) { return new Map((core?.subjects || []).map(item => [item.id, item])); }
function displayDate(value) { return formatDate(value); }
function displayTime(value) { return formatDateTime(value); }
function safeList(value) { return Array.isArray(value) ? value : []; }

function renderKh2Dashboard(data) {
  const overview = data?.overview || {}, me = overview.me || {};
  const students = safeList(overview.students), delays = safeList(overview.delays), appeals = safeList(overview.appeals);
  const coursework = safeList(data?.coursework?.entries);
  const stats = [["دانش‌آموزان قابل مشاهده", students.length], ["سوابق تأخیر", delays.length],
    ["اعتراض‌های در انتظار", appeals.filter(x => x.status === "pending").length], ["سوابق دفتر دیجیتال", coursework.length]];
  return page("داشبورد اجرایی", "نمای خلاصه بر اساس نقش و مجوزهای سامانه مبدأ",
    '<div class="stats-grid">' + stats.map(([label, value]) => '<article class="stat-card"><div class="stat-top">' + e(label) + '</div><div class="stat-value">' + formatNumber(value) + '</div></article>').join("") + '</div>' +
    '<section class="module-card profile-summary"><h2>حساب فعال</h2><p><strong>' + e(me.full_name || "کاربر مدرسه") + '</strong> · ' + e(ROLE_LABELS[me.role] || me.role || "کاربر") + '</p><p>کلاس: ' + e(me.class_name || "—") + '</p></section>' +
    (data?.staff?.assignments?.length ? card("تخصیص‌های تدریس", table(["کلاس", "درس", "وضعیت"], data.staff.assignments.map(x => [e(x.class_name), e(x.subject), x.archived_at ? "بایگانی" : "فعال"]))) : "") +
    (data?.inbox?.items?.length ? card("پیام‌های اخیر", table(["نوع", "تاریخ", "پیام"], data.inbox.items.slice(0, 5).map(x => [e(x.kind), displayDate(x.date_on), e(x.message || x.kind)]))) : "")
  );
}

function renderStudents(data) {
  if (data?.overview) return page("دانش‌آموزان اجرایی", "فهرست محدود به دسترسی حساب فعلی",
    table(["نام", "کلاس", "وضعیت", "پرونده"], safeList(data.overview.students).map(p => [e(p.full_name), e(p.class_name || "—"), p.active === false ? "غیرفعال" : "فعال", '<button class="small-button" data-action="kh2-student-profile" data-id="' + e(p.id) + '">مشاهده</button>'])));
  const core = data?.bootstrap || {}, students = safeList(core.profiles).filter(p => p.role === "student"), classes = classMap(core);
  return page("دانش‌آموزان", "پرونده‌های قابل مشاهده طبق سیاست‌های دسترسی پایگاه داده",
    table(["نام و نام خانوادگی", "کلاس", "وضعیت", "پرونده"], students.map(p => [
      e(p.full_name), e(classes.get((core.classStudents || []).find(x => x.student_id === p.id)?.class_id)?.title || "—"),
      p.active === false ? "غیرفعال" : "فعال",
      '<button class="small-button" data-action="student-profile" data-id="' + e(p.id) + '">مشاهده</button>'
    ]))
  );
}

function renderTeachers(data) {
  const core = data?.bootstrap || {}, teachers = safeList(core.profiles).filter(p => p.role === "teacher");
  const assignments = safeList(core.assignments), classes = classMap(core);
  return page("دبیران", "دبیران و تخصیص‌های آموزشی قابل مشاهده",
    table(["نام دبیر", "تعداد تخصیص", "کلاس‌ها", "وضعیت"], teachers.map(person => {
      const own = assignments.filter(a => a.teacher_id === person.id);
      const names = [...new Set(own.map(a => classes.get(a.class_id)?.title).filter(Boolean))].join("، ");
      return [e(person.full_name), formatNumber(own.length), e(names || "—"), person.active === false ? "غیرفعال" : "فعال"];
    }))
  );
}

function renderClasses(data) {
  const core = data?.bootstrap || {}, classes = safeList(core.classes), members = safeList(core.classStudents);
  const grades = new Map(safeList(core.grades).map(x => [x.id, x.title])), people = profileMap(core);
  const representatives = safeList(core.representatives);
  return page("کلاس‌ها و پایه‌ها", "نمایش کلاس‌ها، تعداد عضویت‌ها و نماینده فعال هر کلاس",
    table(["کلاس", "پایه", "سال تحصیلی", "دانش‌آموزان", "نماینده کلاس"], classes.map(item => {
      const rep = representatives.find(x => x.class_id === item.id && x.active !== false);
      return [
        e(item.title), e(grades.get(item.grade_id) || "—"), e(item.academic_year || "—"),
        formatNumber(members.filter(x => x.class_id === item.id).length),
        e(people.get(rep?.student_id)?.full_name || "—")
      ];
    }))
  );
}

function renderGrades(data, context) {
  if (data?.overview) return page("نمرات اجرایی", "دانش‌آموز را برای مشاهده نمرات ثبت‌شده انتخاب کنید.", card("انتخاب دانش‌آموز", '<form data-module-form="kh2-student-grades" class="inline-book-form">' + select("student_id", safeList(data.overview.students), x => x.full_name) + '<button class="small-button" type="submit">نمایش نمرات</button></form>'));
  if (data?.coursework) return page("نمرات و دفتر دیجیتال", "نمرات ثبت‌شده در دفتر دبیران",
    table(["تاریخ", "درس", "دبیر", "نمره"], safeList(data.coursework.entries).filter(x => x.score != null).map(x => [displayDate(x.date_on), e(x.subject), e(x.teacher_name), formatNumber(x.score)])));
  if (data?.grades) return page("نمرات اجرایی", "نمرات ثبت‌شده در سامانه اجرایی",
    table(["درس", "نوبت", "نمره"], safeList(data.grades).map(x => [e(x.subject), e(x.term), formatNumber(x.score)])));
  const core = data?.bootstrap || {}, people = profileMap(core), classes = classMap(core), subjects = subjectMap(core), scores = safeList(data?.rows);
  const canWrite = hasCapability(context, "grades:write"), students = safeList(core.profiles).filter(p => p.role === "student");
  const form = canWrite ? card("ثبت یا ویرایش نمره", '<form data-module-form="score" class="module-form"><div class="module-form-grid">' +
    select("student_id", students, p => p.full_name) + select("class_id", core.classes, p => p.title) +
    select("subject_id", core.subjects, p => p.title) + select("period", ["نوبت اول", "نوبت دوم"]) +
    field("continuous_score", "نمره تکوینی", "number", false, 'min="0" max="20" step="0.25"') +
    field("final_score", "نمره پایانی", "number", false, 'min="0" max="20" step="0.25"') +
    '</div><button class="primary-button compact" type="submit">ذخیره نمره</button></form>') : "";
  return page("نمرات و کارنامه", "ثبت نمره از مسیر RPC و با کنترل قفل نمره انجام می‌شود.",
    form + card("آخرین نمرات", table(["دانش‌آموز", "کلاس", "درس", "نوبت", "تکوینی", "پایانی", "نهایی", "به‌روزرسانی"], scores.map(x => [
      e(people.get(x.student_id)?.full_name || "—"), e(classes.get(x.class_id)?.title || "—"), e(subjects.get(x.subject_id)?.title || "—"),
      e(x.period), formatNumber(x.continuous_score), formatNumber(x.final_score), formatNumber(x.lesson_score), displayTime(x.updated_at)
    ])))
  );
}

function renderAttendance(data, context) {
  if (data?.coursework) return page("حضور و غیاب دفتر دیجیتال", "این سابقه مستقل از تأخیر ورود به مدرسه است.",
    table(["تاریخ", "درس", "دبیر", "وضعیت"], safeList(data.coursework.entries).map(x => [displayDate(x.date_on), e(x.subject), e(x.teacher_name), e(x.attendance || "—")])));
  const core = data?.bootstrap || {}, people = safeList(core.profiles).filter(p => p.role === "student");
  const classes = classMap(core), subjects = subjectMap(core);
  const canWrite = hasCapability(context, "attendance:write") || hasCapability(context, "attendance:manage");
  const form = canWrite ? card("ثبت حضور یک دانش‌آموز", '<form data-module-form="attendance" class="module-form"><div class="module-form-grid">' +
    select("class_id", core.classes, p => p.title) + select("student_id", people, p => p.full_name) + select("subject_id", core.subjects, p => p.title) +
    field("attendance_date", "تاریخ", "date", true, 'value="' + new Date().toISOString().slice(0, 10) + '"') +
    select("status", ["present", "absent", "excused", "unexcused", "late", "early_departure"], x => ({
      present: "حاضر", absent: "غایب", excused: "غیبت موجه", unexcused: "غیبت غیرموجه", late: "تأخیر در جلسه", early_departure: "خروج زودهنگام"
    })[x]) + field("delay_minutes", "دقیقه تأخیر/خروج", "number", false, 'min="0" max="720" value="0"') +
    '</div>' + textarea("note", "توضیح", false, 'maxlength="2000"') + '<button class="primary-button compact" type="submit">ثبت حضور و غیاب</button></form>') : "";
  return page("حضور و غیاب آموزشی", "این رویداد با تأخیر ورودی مدرسه و دفتر دیجیتال دبیران ادغام نمی‌شود.",
    form + card("آخرین سوابق", table(["تاریخ", "دانش‌آموز", "کلاس", "درس", "وضعیت", "دقیقه", "توضیح"], safeList(data?.rows).map(x => [
      displayDate(x.attendance_date), e(profileMap(core).get(x.student_id)?.full_name || "—"), e(classes.get(x.class_id)?.title || "—"),
      e(subjects.get(x.subject_id)?.title || "—"), e(x.status), formatNumber(x.delay_minutes), e(x.note || "—")
    ])))
  );
}

function renderExams(data, context) {
  const core = data?.bootstrap || {}, classes = classMap(core), subjects = subjectMap(core), people = profileMap(core);
  const student = context?.profile?.role === "student";
  const questionBank = safeList(data?.questionBank);
  const canCreate = hasCapability(context, "exams:manage");
  const teacherField = hasCapability(context, "users:manage")
    ? select("teacher_id", safeList(core.profiles).filter(p => p.role === "teacher"), p => p.full_name)
    : '<input type="hidden" name="teacher_id" value="' + e(context?.user_id || "") + '">';
  const createForm = canCreate ? card("طراحی آزمون", '<form data-module-form="exam-create" class="module-form">' +
    '<div class="module-form-grid">' + field("title", "عنوان آزمون") + select("class_id", core.classes, x => x.title) +
    select("subject_id", core.subjects, x => x.title) + teacherField +
    field("start_at", "شروع", "datetime-local") + field("end_at", "پایان", "datetime-local") +
    field("duration_minutes", "مدت (دقیقه)", "number", true, 'min="1" max="360" value="60"') +
    '</div>' + textarea("description", "توضیح", false) +
    '<div class="module-form-grid"><label class="choice-line"><input type="checkbox" name="published" checked><span>انتشار پس از ساخت</span></label><label class="choice-line"><input type="checkbox" name="show_result_after_submit" checked><span>نمایش نتیجه پس از تصحیح</span></label></div>' +
    '<h3>انتخاب سؤال و بارم</h3><div class="question-picker">' + questionBank.map(q =>
      '<label class="exam-question-row"><input type="checkbox" name="question_ids" value="' + e(q.id) + '"><span>' + e(q.question_text) + '<small>' + e(subjects.get(q.subject_id)?.title || "درس") + ' · ' + e(q.question_type) + '</small></span><input aria-label="بارم" type="number" name="score_' + e(q.id) + '" min="0.01" step="0.01" value="' + e(q.default_score) + '"></label>'
    ).join("") + '</div><button class="primary-button compact" type="submit">ساخت آزمون</button></form>') : "";
  return page("آزمون‌ها", "آزمون‌های منتشرشده، ساخت آزمون و ورود به جلسه",
    createForm + table(["عنوان", "کلاس", "درس", "دبیر", "شروع", "پایان", "مدت", "وضعیت", "عملیات"], safeList(data?.rows).map(x => [
      e(x.title), e(classes.get(x.class_id)?.title || "—"), e(subjects.get(x.subject_id)?.title || "—"),
      e(people.get(x.teacher_id)?.full_name || "—"), displayTime(x.start_at), displayTime(x.end_at),
      formatNumber(x.duration_minutes) + " دقیقه", x.published ? "منتشرشده" : "پیش‌نویس",
      student && x.published ? '<button class="small-button" data-action="start-exam" data-id="' + e(x.id) + '">شروع آزمون</button>' :
        canCreate ? '<button class="small-button" data-action="toggle-exam" data-id="' + e(x.id) + '" data-published="' + String(!x.published) + '">' + (x.published ? "لغو انتشار" : "انتشار") + '</button>' : "—"
    ]))
  );
}

function renderAssignments(data, context) {
  const core = data?.bootstrap || {}, classes = classMap(core), subjects = subjectMap(core), people = profileMap(core);
  const submissions = safeList(data?.submissions), student = context?.profile?.role === "student";
  const canWrite = hasCapability(context, "assignments:manage");
  const teacherField = hasCapability(context, "users:manage")
    ? select("teacher_id", safeList(core.profiles).filter(p => p.role === "teacher"), p => p.full_name)
    : '<input type="hidden" name="teacher_id" value="' + e(context?.user_id || "") + '">';
  const form = canWrite ? card("تکلیف جدید", '<form data-module-form="assignment" class="module-form"><div class="module-form-grid">' +
    field("title", "عنوان تکلیف") + select("class_id", core.classes, x => x.title) + select("subject_id", core.subjects, x => x.title) +
    teacherField + field("due_at", "مهلت تحویل", "datetime-local") + '</div>' + textarea("description", "توضیحات", false) +
    '<button class="primary-button compact" type="submit">ثبت تکلیف</button></form>') : "";
  const assignmentRows = safeList(data?.rows).map(x => {
    const own = submissions.find(s => s.assignment_id === x.id && s.student_id === context?.user_id);
    const submissionCell = student
      ? '<div class="submission-state">' + e(own?.status || "ثبت نشده") + (own?.score != null ? ' · نمره ' + formatNumber(own.score) : "") + '</div>' +
        (own?.status === "graded" ? "" : '<form data-module-form="assignment-submit" data-assignment-id="' + e(x.id) + '" class="inline-book-form"><input type="file" name="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" required><button class="small-button" type="submit">ارسال فایل</button></form>')
      : formatNumber(submissions.filter(s => s.assignment_id === x.id).length) + " ارسال";
    return [e(x.title), e(classes.get(x.class_id)?.title || "—"), e(subjects.get(x.subject_id)?.title || "—"),
      e(people.get(x.teacher_id)?.full_name || "—"), displayTime(x.due_at), e(x.description || "—"), submissionCell];
  });
  const submissionTable = !student && canWrite ? card("ارسال‌های دانش‌آموزان", table(["دانش‌آموز", "تکلیف", "فایل", "ارسال", "وضعیت", "نمره و بازخورد"], submissions.map(s => {
    const assignment = safeList(data?.rows).find(a => a.id === s.assignment_id);
    return [e(people.get(s.student_id)?.full_name || s.student_id), e(assignment?.title || "—"),
      '<button class="small-button" data-action="download-assignment" data-path="' + e(s.file_path) + '">دریافت فایل</button>',
      displayTime(s.submitted_at), e(s.status), '<form data-module-form="review-submission" data-submission-id="' + e(s.id) + '" class="inline-review-form">' +
      '<select name="status"><option value="graded">نمره‌دهی</option><option value="needs_revision">نیازمند اصلاح</option></select>' +
      '<input name="score" type="number" min="0" max="20" step="0.25" placeholder="نمره">' +
      '<input name="feedback" placeholder="بازخورد">' +
      '<button class="small-button" type="submit">ثبت</button></form>'];
  }))) : "";
  return page("تکالیف", "ثبت تکلیف، ارسال فایل دانش‌آموز و بازبینی دبیر",
    form + table(["عنوان", "کلاس", "درس", "دبیر", "مهلت", "توضیح", "ارسال"], assignmentRows) + submissionTable
  );
}

function renderTimetable(data) {
  const core = data?.bootstrap || {}, classes = classMap(core), subjects = subjectMap(core), people = profileMap(core);
  const periods = new Map(safeList(data?.periods).map(p => [p.id, p]));
  const days = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
  return page("برنامه هفتگی", "برنامه ثبت‌شده مدرسه بر اساس روز، کلاس، دبیر و زنگ",
    table(["روز", "زنگ", "کلاس", "درس", "دبیر", "سال تحصیلی"], safeList(data?.entries).map(x => {
      const period = periods.get(x.period_id) || {};
      return [e(days[Number(x.weekday)] || "—"), e(period.title || "—"), e(classes.get(x.class_id)?.title || "—"),
        e(subjects.get(x.subject_id)?.title || "—"), e(people.get(x.teacher_id)?.full_name || "—"), e(x.academic_year)];
    }))
  );
}

function renderCalendar(data, context) {
  const form = hasCapability(context, "users:manage") ? card("رویداد جدید", '<form data-module-form="calendar-event" class="module-form"><div class="module-form-grid">' +
    field("title", "عنوان رویداد") + select("event_type", ["exam", "holiday", "parents_meeting", "trip", "competition", "cultural", "school_meeting", "deadline", "other"], x => ({
      exam: "امتحان", holiday: "تعطیلی", parents_meeting: "جلسه اولیا", trip: "اردو", competition: "مسابقه", cultural: "فرهنگی", school_meeting: "جلسه مدرسه", deadline: "مهلت مهم", other: "سایر"
    })[x]) + field("start_at", "شروع", "datetime-local") + field("end_at", "پایان", "datetime-local") +
    '</div>' + textarea("description", "توضیح", false) + '<button class="primary-button compact" type="submit">ثبت رویداد</button></form>') : "";
  return page("تقویم مدرسه", "رویدادها، مهلت تکالیف، آزمون‌ها و برنامه‌های فوق‌برنامه",
    form + table(["عنوان", "نوع", "شروع", "پایان"], safeList(data?.events).map(x => [e(x.title), e(x.type), displayTime(x.start_at), displayTime(x.end_at)]))
  );
}

function formFieldRow() {
  return '<div class="builder-row"><input name="field_label" placeholder="عنوان فیلد" required>' +
    select("field_type", ["short_text", "long_text", "number", "date", "time", "single_choice", "multiple_choice", "boolean"], x => ({
      short_text: "متن کوتاه", long_text: "متن بلند", number: "عدد", date: "تاریخ", time: "ساعت",
      single_choice: "انتخاب تکی", multiple_choice: "انتخاب چندگانه", boolean: "بله / خیر"
    })[x]) +
    '<input name="field_placeholder" placeholder="راهنمای ورودی (اختیاری)"><label class="choice-line"><input name="field_required" type="checkbox"><span>اجباری</span></label>' +
    '<textarea name="field_options" placeholder="گزینه‌ها؛ هر گزینه در یک خط (برای انتخابی‌ها)"></textarea>' +
    '<button type="button" class="small-button secondary" data-action="remove-form-field">حذف فیلد</button></div>';
}
function renderForms(data, context) {
  const fields = safeList(data?.fields), canCreate = hasCapability(context, "users:manage");
  const builder = canCreate ? card("ساخت فرم جدید", '<form data-module-form="create-form" class="module-form">' +
    '<div class="module-form-grid">' + field("title", "عنوان فرم") + field("opens_at", "شروع", "datetime-local") +
    field("closes_at", "پایان", "datetime-local") + '<label class="choice-line"><input name="active" type="checkbox" checked><span>فعال</span></label>' +
    '<label class="choice-line"><input name="allow_multiple" type="checkbox"><span>امکان چند پاسخ</span></label></div>' +
    textarea("description", "توضیحات", false) + '<h3>فیلدهای فرم</h3><div id="form-field-list">' + formFieldRow() + '</div>' +
    '<button type="button" class="small-button secondary" data-action="add-form-field">افزودن فیلد</button>' +
    '<button class="primary-button compact" type="submit">ساخت فرم</button></form>') : "";
  return page("فرم‌ها", "ساخت فرم، تکمیل پاسخ و کنترل وضعیت",
    builder + table(["عنوان", "توضیح", "مهلت", "وضعیت", "فیلدها", "عملیات"], safeList(data?.forms).map(f => [
      e(f.title), e(f.description || "—"), displayTime(f.closes_at), f.active ? "فعال" : "غیرفعال",
      formatNumber(fields.filter(x => x.form_id === f.id).length),
      (canCreate ? '<button class="small-button secondary" data-action="toggle-form" data-id="' + e(f.id) + '" data-active="' + String(!f.active) + '">' + (f.active ? "غیرفعال‌سازی" : "فعال‌سازی") + '</button> ' : "") +
      (f.active ? '<button class="small-button" data-action="fill-form" data-id="' + e(f.id) + '">تکمیل فرم</button>' : "—")
    ]))
  );
}

function renderFormFill(data) {
  const form = data?.form;
  if (!form) return page("تکمیل فرم", "فرم موردنظر در دسترس نیست.", empty("فرم پیدا نشد یا دسترسی آن پایان یافته است."));
  const controls = safeList(data.fields).map(item => {
    const name = e(item.id), label = e(item.label), type = item.field_type, required = item.required ? "required" : "";
    if (type === "textarea" || type === "long_text") return '<label class="module-field"><span>' + label + '</span><textarea name="' + name + '" ' + required + '></textarea></label>';
    if (type === "single_choice") return '<label class="module-field"><span>' + label + '</span>' + select(name, safeList(item.options), x => typeof x === "string" ? x : x.label || x.value, "", item.required) + '</label>';
    if (type === "multiple_choice") return '<fieldset class="module-field"><legend>' + label + '</legend>' + safeList(item.options).map(option => {
      const value = typeof option === "string" ? option : option.value || option.label;
      const title = typeof option === "string" ? option : option.label || option.value;
      return '<label class="choice-line"><input type="checkbox" name="' + name + '" value="' + e(value) + '"><span>' + e(title) + '</span></label>';
    }).join("") + '</fieldset>';
    if (type === "boolean") return '<label class="module-field"><span>' + label + '</span><select name="' + name + '" ' + required + '><option value="">انتخاب کنید</option><option value="true">بله</option><option value="false">خیر</option></select></label>';
    const inputType = ["number", "date", "time", "email"].includes(type) ? type : "text";
    return '<label class="module-field"><span>' + label + '</span><input name="' + name + '" type="' + inputType + '" ' + required + ' placeholder="' + e(item.placeholder || "") + '"></label>';
  }).join("");
  return page(form.title, form.description || "پاسخ‌های فرم به‌صورت تراکنشی ثبت می‌شوند.",
    '<form data-module-form="form-fill" data-form-id="' + e(form.id) + '" class="module-card module-form">' + controls +
    '<button class="primary-button compact" type="submit">ارسال پاسخ</button><button type="button" class="text-button" data-action="open-module" data-module="forms">بازگشت به فرم‌ها</button></form>'
  );
}

function renderPolls(data, context) {
  const options = safeList(data?.options), canCreate = hasCapability(context, "users:manage");
  const builder = canCreate ? card("نظرسنجی جدید", '<form data-module-form="create-poll" class="module-form"><div class="module-form-grid">' +
    field("title", "عنوان") + field("starts_at", "شروع", "datetime-local") + field("ends_at", "پایان", "datetime-local") +
    '<label class="choice-line"><input name="anonymous" type="checkbox" checked><span>رأی ناشناس</span></label>' +
    '<label class="choice-line"><input name="show_results" type="checkbox"><span>نمایش نتایج به شرکت‌کنندگان</span></label></div>' +
    textarea("description", "توضیح", false) + textarea("options", "گزینه‌ها (هر گزینه در یک خط)", true, 'minlength="3"') +
    '<button class="primary-button compact" type="submit">ساخت نظرسنجی</button></form>') : "";
  const content = safeList(data?.polls).map(p => {
    const choices = options.filter(x => x.poll_id === p.id);
    return card(p.title, '<p class="module-description">' + e(p.description || "") + '</p><p class="module-meta">پایان: ' + displayTime(p.ends_at) + ' · ' + (p.anonymous ? "ناشناس" : "غیرناشناس") + '</p>' +
      '<form data-module-form="poll-vote" data-poll-id="' + e(p.id) + '" class="module-form">' + select("option_id", choices, x => x.option_text) +
      '<button class="small-button" type="submit">ثبت رأی</button></form>' +
      (canCreate ? '<button type="button" class="small-button secondary" data-action="toggle-poll-results" data-id="' + e(p.id) + '" data-show="' + String(!p.show_results) + '">' + (p.show_results ? "پنهان‌کردن نتایج" : "نمایش نتایج") + '</button> ' : "") +
      '<button type="button" class="text-button" data-action="poll-results" data-id="' + e(p.id) + '">مشاهده نتایج</button>');
  }).join("");
  return page("نظرسنجی‌ها", "ساخت نظرسنجی، ثبت رأی و مشاهده نتایج", builder + (content || empty("نظرسنجی قابل مشاهده‌ای وجود ندارد.")));
}
function renderPollResults(data) {
  const result = data?.result || {};
  return page("نتایج نظرسنجی", "خروجی مطابق تنظیمات نمایش نتایج",
    '<p class="module-meta">شرکت‌کنندگان: ' + formatNumber(result.participants) + '</p>' +
    table(["گزینه", "رأی", "درصد"], safeList(result.options).map(x => [e(x.option_text), formatNumber(x.votes), formatNumber(x.percent) + "٪"]))
  );
}

function renderExtracurricular(data, context) {
  const people = profileMap(data?.bootstrap), student = context?.profile?.role === "student";
  const canManage = hasCapability(context, "users:manage") || context?.profile?.role === "teacher";
  const teacherField = hasCapability(context, "users:manage")
    ? select("teacher_id", safeList(data?.bootstrap?.profiles).filter(p => p.role === "teacher"), p => p.full_name)
    : '<input type="hidden" name="teacher_id" value="' + e(context?.user_id || "") + '">';
  const builder = canManage ? card("کلاس فوق‌برنامه جدید", '<form data-module-form="create-extra-class" class="module-form"><div class="module-form-grid">' +
    field("title", "عنوان") + field("category", "دسته") + teacherField + field("capacity", "ظرفیت", "number", true, 'min="1" max="500" value="20"') +
    field("location", "محل", "text", false) + field("starts_at", "شروع کلاس", "datetime-local") + field("ends_at", "پایان کلاس", "datetime-local") +
    field("registration_start", "شروع ثبت‌نام", "datetime-local") + field("registration_end", "پایان ثبت‌نام", "datetime-local") +
    '<label class="choice-line"><input name="active" type="checkbox" checked><span>فعال</span></label></div>' +
    textarea("description", "توضیح", false) + '<button class="primary-button compact" type="submit">ثبت کلاس</button></form>') : "";
  const classes = safeList(data?.classes);
  const classTable = table(["عنوان", "دسته", "مسئول", "زمان", "ظرفیت", "ثبت‌نام"], classes.map(item => [
    e(item.title), e(item.category), e(people.get(item.teacher_id)?.full_name || "—"), displayTime(item.starts_at),
    formatNumber(data.counts?.[item.id] || 0) + " / " + formatNumber(item.capacity),
    student && item.active ? '<button class="small-button" data-action="register-extra" data-id="' + e(item.id) + '">درخواست ثبت‌نام</button>' : "—"
  ]));
  const enrollments = safeList(data?.enrollments).map(x => [
    e(people.get(x.student_id)?.full_name || x.student_id), e(classes.find(c => c.id === x.class_id)?.title || "—"), e(x.status), displayTime(x.registered_at)
  ]);
  const ownEnrollments = safeList(data?.enrollments).filter(x => x.student_id === context?.user_id);
  return page("فوق‌برنامه", "مدیریت کلاس‌ها، ظرفیت و درخواست‌های ثبت‌نام",
    builder + card("کلاس‌ها", classTable) +
    (canManage ? card("ثبت‌نام‌ها", table(["دانش‌آموز", "کلاس", "وضعیت", "تاریخ"], enrollments)) :
      student ? card("ثبت‌نام‌های من", table(["کلاس", "وضعیت", "تاریخ"], ownEnrollments.map(x => [e(classes.find(c => c.id === x.class_id)?.title || "—"), e(x.status), displayTime(x.registered_at)]))) : "")
  );
}

function renderAppointments(data, context) {
  const student = context?.profile?.role === "student", slots = safeList(data?.slots), appointments = safeList(data?.appointments);
  const slotMap = new Map(slots.map(x => [x.id, x]));
  const canManage = hasCapability(context, "users:manage") || context?.profile?.role === "teacher";
  const staffField = hasCapability(context, "users:manage")
    ? select("staff_id", safeList(data?.bootstrap?.profiles).filter(p => p.role === "teacher" || p.role === "manager"), p => p.full_name)
    : '<input type="hidden" name="staff_id" value="' + e(context?.user_id || "") + '">';
  const slotBuilder = canManage ? card("ایجاد زمان ملاقات", '<form data-module-form="appointment-slot" class="module-form"><div class="module-form-grid">' +
    staffField + field("date", "تاریخ", "date") + field("start_time", "شروع", "time") + field("end_time", "پایان", "time") +
    field("capacity", "ظرفیت", "number", true, 'min="1" max="50" value="1"') + field("location", "محل", "text", false) +
    '</div><button class="primary-button compact" type="submit">ثبت زمان</button></form>') : "";
  const slotRows = slots.filter(x => x.active && x.date >= new Date().toISOString().slice(0, 10)).map(x => [
    displayDate(x.date), e(x.start_time + " تا " + x.end_time), e(x.location || "—"), formatNumber(x.capacity),
    student ? '<form data-module-form="appointment-book" data-slot-id="' + e(x.id) + '" class="inline-book-form"><input name="subject" required placeholder="موضوع ملاقات"><input name="description" placeholder="توضیح کوتاه"><button class="small-button" type="submit">درخواست</button></form>' : "—"
  ]);
  const people = profileMap(data?.bootstrap);
  const appointmentRows = appointments.map(a => {
    const slot = slotMap.get(a.slot_id) || {};
    const action = canManage ? '<button class="small-button" data-action="appointment-status" data-id="' + e(a.id) + '" data-status="approved">تأیید</button> <button class="small-button secondary" data-action="appointment-status" data-id="' + e(a.id) + '" data-status="rejected">رد</button>' : "—";
    return [e(a.subject), e(people.get(a.requester_id)?.full_name || "—"), e((slot.date || "—") + " " + (slot.start_time || "")), e(a.status), action];
  });
  return page("ملاقات اولیا", "رزرو زمان ملاقات و پیگیری درخواست‌ها",
    slotBuilder + card("زمان‌های قابل رزرو", table(["تاریخ", "ساعت", "محل", "ظرفیت", "درخواست"], slotRows)) +
    card("درخواست‌های ثبت‌شده", table(["موضوع", "درخواست‌دهنده", "زمان", "وضعیت", "عملیات"], appointmentRows))
  );
}

function renderReports(data) {
  if (data?.followup) {
    const overview = data.followup.overview || {}, delays = safeList(overview.delays), moves = safeList(data.followup.class_moves);
    return page("گزارش‌های اجرایی", "گزارش تأخیرهای ورود و تغییر کلاس‌ها",
      card("خلاصه تأخیرها", table(["تاریخ", "شناسه دانش‌آموز", "وضعیت", "موجه"], delays.map(x => [displayDate(x.date_on), e(x.student_id), e(x.status), x.excused ? "بله" : "خیر"]))) +
      card("تغییر کلاس‌ها", table(["تاریخ مؤثر", "کلاس قبلی", "کلاس جدید"], moves.map(x => [displayDate(x.effective_on), e(x.previous_class), e(x.new_class)])))
    );
  }
  const reportRows = safeList(data?.rows), alerts = safeList(data?.alerts), core = data?.bootstrap || {};
  const people = profileMap(core), classes = classMap(core), subjects = subjectMap(core);
  const kinds = ["students", "teachers", "classes", "scores", "averages", "attendance", "homework", "exams", "exam_results", "discipline", "behavior", "objections", "extracurricular", "forms", "polls"];
  const labels = {students:"دانش‌آموزان",teachers:"دبیران",classes:"کلاس‌ها",scores:"نمرات",averages:"میانگین‌ها",attendance:"حضور و غیاب",homework:"تکالیف",exams:"آزمون‌ها",exam_results:"نتایج آزمون",discipline:"انضباط",behavior:"رفتار",objections:"اعتراض‌ها",extracurricular:"فوق‌برنامه",forms:"فرم‌ها",polls:"نظرسنجی‌ها"};
  const filterForm = '<form data-module-form="report-filter" class="module-card module-form"><div class="module-form-grid">' +
    select("kind", kinds, x => labels[x], data?.kind || "attendance") +
    select("class_id", safeList(core.classes), x => x.title, "", false) +
    select("student_id", safeList(core.profiles).filter(p => p.role === "student"), x => x.full_name, "", false) +
    select("subject_id", safeList(core.subjects), x => x.title, "", false) +
    select("status", ["present","absent","excused","unexcused","late","submitted","graded","needs_revision","pending","approved","rejected"], x => x, "", false) +
    field("from", "از تاریخ", "date", false) + field("to", "تا تاریخ", "date", false) +
    '</div><button class="primary-button compact" type="submit">اجرای گزارش</button></form>';
  const reportTable = table(["شناسه", "شخص", "کلاس", "درس / عنوان", "وضعیت", "تاریخ"], reportRows.map(x => [
    e(x.id || x.student_id || x.teacher_id || "—"),
    e(x.full_name || people.get(x.student_id)?.full_name || people.get(x.teacher_id)?.full_name || x.title || "—"),
    e(classes.get(x.class_id)?.title || x.class_id || "—"),
    e(subjects.get(x.subject_id)?.title || x.title || x.category || "—"),
    e(x.status || x.event_type || "—"),
    displayDate(x.attendance_date || x.event_date || x.submitted_at || x.registered_at || x.start_at || x.created_at)
  ]));
  return page("گزارش‌ها", "گزارش‌های صفحه‌بندی‌شده با فیلتر تاریخ، کلاس، دانش‌آموز، درس و وضعیت",
    filterForm + '<div class="module-toolbar"><button class="small-button" data-action="export-report">خروجی CSV</button><span class="module-meta">نوع گزارش: ' + e(labels[data?.kind] || data?.kind || "attendance") + ' · ' + formatNumber(data?.total || reportRows.length) + ' ردیف</span></div>' +
    card("دانش‌آموزان دارای غیبت زیاد (۳۰ روز اخیر)", table(["دانش‌آموز", "کل", "موجه", "غیرموجه", "تأخیر"], alerts.map(x => [e(x.full_name), formatNumber(x.total), formatNumber(x.excused), formatNumber(x.unexcused), formatNumber(x.late)]))) +
    card("داده‌های گزارش", reportTable)
  );
}

function renderSearch(data) {
  const raw = data?.results;
  const results = Array.isArray(raw) ? raw : safeList(raw?.results || raw?.items);
  return page("جست‌وجوی سراسری", "جست‌وجو در منابعی که RPC برای این حساب مجاز می‌داند",
    '<form data-module-form="global-search" class="module-search"><input name="query" value="' + e(data?.query || "") + '" placeholder="نام، کلاس، درس، تکلیف یا آزمون" required><button class="primary-button compact" type="submit">جست‌وجو</button></form>' +
    (results.length ? table(["نوع", "عنوان", "جزئیات"], results.map(x => [e(x.type || x.entity_type || x.category || "—"), e(x.title || x.full_name || x.name || "—"), e(x.subtitle || x.description || x.class_name || "—")])) :
      empty(data?.query ? "نتیجه‌ای پیدا نشد." : "عبارت جست‌وجو را وارد کنید."))
  );
}

function renderSettings(data) {
  const s = data?.settings;
  if (!s) return page("تنظیمات سامانه", "تنظیمات قابل مشاهده از پایگاه داده", empty("تنظیمات در دسترس نیست."));
  return page("تنظیمات سامانه", "این صفحه فعلاً فقط‌خواندنی است.",
    table(["تنظیم", "مقدار"], [
      ["نام مدرسه", e(s.school_name)], ["نمایش کارنامه", s.report_cards_open ? "فعال" : "غیرفعال"],
      ["اعتراض نمره", s.objections_open ? "فعال" : "غیرفعال"], ["حد نصاب قبولی", formatNumber(s.passing_score)],
      ["آستانه هشدار غیبت", formatNumber(s.absence_alert_threshold)], ["آخرین تغییر", displayTime(s.updated_at)]
    ])
  );
}

function renderBells(data) {
  return page("مدیریت زنگ‌ها و پیام‌رسان‌ها", "وضعیت انتقال پنل مدیریتی School Bells",
    '<div class="notice warning">پنل مدیریت صف ارسال، برنامه زنگ‌ها، مقصدها و تنظیمات اتصال هنوز از نشست مدیریتی قدیمی استفاده می‌کند و در این نسخه به‌صورت عملیاتی باز نشده است.</div>' +
    '<section class="module-card"><h2>مرزهای امنیتی</h2><ul class="module-list"><li>مدیریت توکن بله/ایتا از مرورگر انجام نمی‌شود.</li><li>ارسال پیام و تغییر وضعیت صف از این صفحه فعال نیست.</li><li>اتصال شخصی کاربران از بخش «اتصال به بازوی بله» انجام می‌شود.</li></ul></section>'
  );
}
function renderBaleLink(context) {
  const linkForm = '<section class="module-card"><h2>اتصال حساب مدرسه به بازوی بله</h2><p class="module-description">در گفت‌وگوی خصوصی با بازوی بله، گزینه «اتصال حساب مدرسه» را انتخاب کنید. کد یک‌بارمصرف ۲۴ رقمی را در این فرم وارد کنید. رمز عبور مدرسه را در پیام‌رسان ارسال نکنید.</p>' +
    '<form data-module-form="bale-link-account" class="module-form"><div class="module-form-grid">' +
    select("app", ["system", "kh2"], x => x === "system" ? "سامانه آموزشی" : "سامانه اجرایی", context?.profile?.source_system === "kh2" ? "kh2" : "system") +
    field("code", "کد یک‌بارمصرف", "text", true, 'dir="ltr" minlength="24" maxlength="24" pattern="[a-fA-F0-9]{24}" autocomplete="one-time-code"') +
    '</div><button class="primary-button compact" type="submit">تأیید اتصال حساب</button></form></section>';
  return page("اتصال به بازوی بله", "اتصال امن حساب فعلی بدون ارسال رمز عبور",
    linkForm + '<section class="module-card"><h2>حفاظت از نشست</h2><ul class="module-list"><li>کد یک‌بارمصرف پس از استفاده حذف می‌شود.</li><li>توکن نشست فقط در Edge Function رمزگذاری و ذخیره می‌شود؛ در پایگاه داده مرورگر قرار نمی‌گیرد.</li><li>دسترسی حساس بازو به نشست معتبر کوتاه‌مدت محدود است.</li><li>این اتصال فقط روی مبدأ مجاز GitHub Pages فعال است.</li></ul></section>'
  );
}

function renderDelays(data, onlyAppeals = false) {
  const overview = data?.overview || data?.followup?.overview || {}, me = overview.me || {};
  const students = safeList(overview.students), delays = safeList(overview.delays), appeals = safeList(overview.appeals);
  const adminOrGate = ["admin", "gate"].includes(me.role) || Boolean(me.gate_assigned_at), student = me.role === "student";
  const register = adminOrGate ? card("ثبت تأخیر ورود", '<form data-module-form="delay-register" class="module-form"><div class="module-form-grid">' +
    select("student_id", students, x => x.full_name + (x.class_name ? " · " + x.class_name : "")) +
    field("date_on", "تاریخ", "date", true, 'value="' + new Date().toISOString().slice(0, 10) + '"') +
    field("note", "توضیح کوتاه", "text", false, 'maxlength="400"') +
    field("excuse_reason", "دلیل موجه بودن (اختیاری)", "text", false, 'maxlength="400"') +
    '</div><button class="primary-button compact" type="submit">ثبت تأخیر</button></form>') : "";
  const appealRows = appeals.filter(x => !onlyAppeals || x.status === "pending").map(x => {
    const person = students.find(p => p.id === x.student_id);
    const review = adminOrGate && x.status === "pending"
      ? '<form data-module-form="appeal-review" data-appeal-id="' + e(x.id) + '" class="inline-review-form"><input name="response" required maxlength="800" placeholder="پاسخ بررسی"><button class="small-button" name="status" value="approved">تأیید</button><button class="small-button secondary" name="status" value="rejected">رد</button></form>'
      : e(x.response || "—");
    return [e(person?.full_name || x.student_id), displayDate(x.date_on), e(x.reason), e(x.status), review];
  });
  const delayRows = delays.filter(x => !onlyAppeals || appeals.some(a => a.delay_id === x.id)).map(x => {
    const person = students.find(p => p.id === x.student_id);
    const appealForm = student && !appeals.some(a => a.delay_id === x.id) && x.status !== "cancelled"
      ? '<form data-module-form="delay-appeal" data-delay-id="' + e(x.id) + '" class="inline-review-form"><input name="reason" required minlength="5" maxlength="800" placeholder="دلیل اعتراض"><button class="small-button" type="submit">ثبت اعتراض</button></form>'
      : "—";
    return [displayDate(x.date_on), e(person?.full_name || (x.student_id === me.id ? "من" : x.student_id)), e(x.status), x.excused ? "بله" : "خیر", e(x.note || "—"), appealForm];
  });
  return page(onlyAppeals ? "اعتراض‌های تأخیر" : "تأخیرهای ورود", "تأخیر ورود به مدرسه مستقل از حضور و غیاب جلسه درس است.",
    register + card("سوابق تأخیر", table(["تاریخ", "دانش‌آموز", "وضعیت", "موجه", "توضیح", "اعتراض"], delayRows)) +
    card("اعتراض‌ها", table(["دانش‌آموز", "تاریخ", "دلیل", "وضعیت", "بررسی / پاسخ"], appealRows))
  );
}

function renderStaff(data) {
  if (data?.directory) {
    const directory = data.directory;
    return page("کارکنان اجرایی", "اطلاعات مجاز برای نقش فعلی",
      card("کارکنان", table(["نام", "نقش", "کد پرسنلی", "معاون"], safeList(directory.staff).map(x => [
        e(x.full_name), e(ROLE_LABELS[x.role] || x.role), e(x.personnel_code || "—"), x.deputy ? "بله" : "خیر"
      ]))) +
      card("تخصیص‌های تدریس", table(["کلاس", "درس", "وضعیت"], safeList(directory.assignments).map(x => [e(x.class_name), e(x.subject), x.archived_at ? "بایگانی" : "فعال"])))
    );
  }
  return renderTeachers(data);
}

function renderLedger(data) {
  if (data?.ledger) return page("دفتر دیجیتال دبیر", "سوابق یک جلسه از دفتر دیجیتال",
    '<p class="module-meta">تاریخ: ' + displayDate(data.date) + ' · موضوع: ' + e(data.ledger.topic || "—") + ' · نسخه: ' + formatNumber(data.ledger.revision) + '</p>' +
    table(["دانش‌آموز", "وضعیت حضور", "نمره", "یادداشت"], safeList(data.ledger.rows).map(x => [e(x.full_name), e(x.attendance || "—"), formatNumber(x.score), e(x.note || "—")]))
  );
  return page("دفتر دیجیتال دبیر", "یک تخصیص را برای مشاهده دفتر روزانه انتخاب کنید.",
    table(["کلاس", "درس", "وضعیت", "عملیات"], safeList(data?.directory?.assignments).map(x => [
      e(x.class_name), e(x.subject), x.archived_at ? "بایگانی" : "فعال",
      '<button class="small-button" data-action="open-ledger" data-id="' + e(x.id) + '">مشاهده امروز</button>'
    ]))
  );
}

function renderInbox(data) {
  if (data?.inbox) return page("صندوق پیام اجرایی", "اعلان‌های دفتر اجرایی",
    '<div class="module-toolbar"><p class="module-meta">خوانده‌نشده: ' + formatNumber(data.inbox.unread || 0) + '</p><button class="small-button secondary" data-action="kh2-mark-all">خواندن همه</button></div>' +
    table(["نوع", "تاریخ", "پیام", "وضعیت", "عملیات"], safeList(data.inbox.items).map(x => [
      e(x.kind), displayDate(x.date_on), e(x.message || x.kind), x.read_at ? "خوانده‌شده" : "جدید",
      x.read_at ? "—" : '<button class="small-button" data-action="kh2-mark-inbox" data-id="' + e(x.id) + '">خواندم</button>'
    ]))
  );
  return page("اعلان‌ها", "آخرین اعلان‌های شخصی حساب",
    table(["عنوان", "متن", "تاریخ", "وضعیت", "عملیات"], safeList(data?.notifications).map(x => [
      e(x.title), e(x.body || "—"), displayTime(x.created_at), x.read_at ? "خوانده‌شده" : "جدید",
      x.read_at ? "—" : '<button class="small-button" data-action="mark-notification" data-id="' + e(x.id) + '">خواندم</button>'
    ]))
  );
}

function renderKh2StudentProfile(data) {
  const record = data?.record || {}, details = record.details || {}, student = data?.student || {};
  const labels = {
    grade: "پایه", track: "رشته", enrollment: "وضعیت ثبت‌نام", guardian_name: "نام ولی",
    guardian_phone: "تلفن ولی", address: "نشانی", notes: "توضیحات"
  };
  const rows = Object.entries(details).map(([key, value]) => [
    e(labels[key] || key.replace(/_/g, " ")),
    e(value && typeof value === "object" ? JSON.stringify(value) : String(value ?? "—"))
  ]);
  if (record.national_id) rows.push(["شناسه ملی", e(record.national_id)]);
  return page("پرونده اجرایی دانش‌آموز", student.full_name || "پرونده",
    card("مشخصات اجرایی", table(["عنوان", "مقدار"], [
      ["نام", e(student.full_name || "—")], ["کلاس", e(record.class_name || student.class_name || "—")],
      ["وضعیت", student.active === false ? "غیرفعال" : "فعال"]
    ])) +
    card("جزئیات مجاز", rows.length ? table(["فیلد", "مقدار"], rows) : empty("جزئیات تکمیلی برای این پرونده ثبت نشده است."))
  );
}

function renderStudentProfile(data) {
  const p = data?.profile || {}, profile = p.profile || {}, subjects = new Map(safeList(data?.bootstrap?.subjects).map(x => [x.id, x.title])), classesMap = new Map(safeList(data?.bootstrap?.classes).map(x => [x.id, x.title]));
  return page("پرونده دانش‌آموز", profile.full_name || "پرونده",
    '<div class="stats-grid"><article class="stat-card"><div class="stat-top">غیبت و موارد ثبت‌شده</div><div class="stat-value">' + formatNumber(p.attendance_summary?.total) + '</div></article>' +
    '<article class="stat-card"><div class="stat-top">غیبت غیرموجه</div><div class="stat-value">' + formatNumber(p.attendance_summary?.unexcused) + '</div></article>' +
    '<article class="stat-card"><div class="stat-top">تأخیر در جلسه</div><div class="stat-value">' + formatNumber(p.attendance_summary?.late) + '</div></article>' +
    '<article class="stat-card"><div class="stat-top">رفتار مثبت</div><div class="stat-value">' + formatNumber(p.behavior_summary?.positive) + '</div></article>' +
    '<article class="stat-card"><div class="stat-top">رفتار منفی</div><div class="stat-value">' + formatNumber(p.behavior_summary?.negative) + '</div></article></div>' +
    card("مشخصات و کلاس‌ها", table(["عنوان", "سال تحصیلی"], safeList(p.classes).map(x => [e(x.title), e(x.academic_year)]))) +
    card("نمرات", table(["نوبت", "درس", "تکوینی", "پایانی", "نهایی"], safeList(p.scores).map(x => [e(x.period), e(subjects.get(x.subject_id) || x.subject_id), formatNumber(x.continuous_score), formatNumber(x.final_score), formatNumber(x.lesson_score)]))) +
    card("خلاصه کلاس‌ها", table(["کلاس", "غیبت", "غیرموجه", "تأخیر", "امتیاز مثبت", "امتیاز منفی"], safeList(p.class_summaries).map(x => [e(classesMap.get(x.class_id)?.title || x.class_id), formatNumber(x.total), formatNumber(x.unexcused), formatNumber(x.late), formatNumber(x.positive), formatNumber(x.negative)]))) +
    card("حضور و غیاب آموزشی", table(["تاریخ", "وضعیت", "دقیقه", "توضیح"], safeList(p.attendance).slice(0, 50).map(x => [displayDate(x.attendance_date), e(x.status), formatNumber(x.delay_minutes), e(x.note || "—")]))) +
    card("تکالیف و ارزیابی", table(["تکلیف", "نمره", "منبع", "آخرین تغییر"], safeList(p.homework).map(x => [e(x.title), formatNumber(x.score), e(x.source), displayTime(x.updated_at)]))) +
    card("آزمون‌ها", table(["آزمون", "وضعیت", "شروع", "ارسال", "نمره"], safeList(p.exams).map(x => [e(x.title), e(x.status), displayTime(x.started_at), displayTime(x.submitted_at), formatNumber(x.total_score)]))) +
    card("رفتار و انضباط", table(["تاریخ", "عنوان", "نوع", "امتیاز", "توضیح"], safeList(p.behavior).map(x => [displayDate(x.event_date), e(x.title), e(x.event_type), formatNumber(x.points), e(x.description || "—")]))) +
    card("اعتراض‌های نمره", table(["تاریخ", "بخش", "وضعیت", "دلیل", "پاسخ دبیر"], safeList(p.objections).map(x => [displayTime(x.created_at), e(x.component), e(x.status), e(x.reason), e(x.teacher_response || "—")]))) +
    card("فوق‌برنامه", table(["کلاس", "وضعیت", "ثبت‌نام"], safeList(p.extracurricular).map(x => [e(x.title), e(x.status), displayTime(x.registered_at)]))) +
    card("سوابق انضباطی", table(["کلاس", "امتیاز"], safeList(p.discipline).map(x => [e(classesMap.get(x.class_id) || x.class_id), formatNumber(x.score)]))) +
    card("فرم‌های ارسال‌شده", table(["فرم", "تاریخ"], safeList(p.forms).map(x => [e(x.title), displayTime(x.submitted_at)])))
  );
}

function renderBehavior(data, context) {
  const core = data?.bootstrap || {}, people = profileMap(core), classes = classMap(core), subjects = subjectMap(core);
  const categories = safeList(data?.categories).filter(x => x.active);
  const canWrite = hasCapability(context, "students:read:assigned") || hasCapability(context, "users:manage");
  const categoryOptions = categories.map(x => ({ id: x.id, title: x.title }));
  const form = canWrite ? card("ثبت رویداد رفتاری", '<form data-module-form="behavior-event" class="module-form"><div class="module-form-grid">' +
    select("class_id", core.classes, x => x.title) + select("student_id", safeList(core.profiles).filter(p => p.role === "student"), p => p.full_name) +
    select("subject_id", core.subjects, x => x.title, "", false) + select("category_id", categoryOptions, x => x.title) +
    field("event_date", "تاریخ", "date") + field("title", "عنوان رویداد") + field("points", "امتیاز", "number", true, 'step="1"') +
    '</div>' + textarea("description", "توضیح", false) + '<button class="primary-button compact" type="submit">ثبت رویداد</button></form>') : "";
  const categoryForm = hasCapability(context, "users:manage") ? card("دسته رفتاری جدید", '<form data-module-form="behavior-category" class="module-form"><div class="module-form-grid">' +
    field("title", "عنوان دسته") + select("event_type", ["positive", "negative", "neutral"], x => ({positive:"مثبت",negative:"منفی",neutral:"خنثی"})[x]) +
    field("default_points", "امتیاز پیش‌فرض", "number", true, 'step="1" value="0"') +
    '</div><button class="small-button" type="submit">افزودن دسته</button></form>') : "";
  return page("رفتار و انضباط", "ثبت و پیگیری رویدادهای رفتاری در محدوده کلاس‌های مجاز",
    form + categoryForm + table(["تاریخ", "دانش‌آموز", "کلاس", "درس", "دسته", "عنوان", "نوع", "امتیاز"], safeList(data?.events).map(x => [
      displayDate(x.event_date), e(people.get(x.student_id)?.full_name || "—"), e(classes.get(x.class_id)?.title || "—"),
      e(subjects.get(x.subject_id)?.title || "—"), e(categories.find(c => c.id === x.category)?.title || "—"),
      e(x.title), e(x.event_type), formatNumber(x.points)
    ]))
  );
}

function renderQuestionBank(data) {
  const core = data?.bootstrap || {}, subjects = safeList(core.subjects);
  const form = card("ثبت سؤال جدید", '<form data-module-form="bank-question" class="module-form"><div class="module-form-grid">' +
    select("subject_id", subjects, x => x.title) +
    select("question_type", ["multiple_choice", "true_false", "short_answer", "essay"], x => ({
      multiple_choice: "چهارگزینه‌ای", true_false: "صحیح و غلط", short_answer: "پاسخ کوتاه", essay: "تشریحی"
    })[x]) + field("default_score", "بارم پیش‌فرض", "number", true, 'min="0.01" step="0.01" value="1"') +
    '</div>' + textarea("question_text", "متن سؤال", true) + textarea("options", "گزینه‌ها (هر گزینه در یک خط؛ برای سؤال عینی)", false) +
    field("correct_index", "شماره گزینه صحیح (از صفر)", "number", false, 'min="0" step="1" value="0"') +
    '<button class="primary-button compact" type="submit">ذخیره سؤال</button></form>');
  return page("بانک سؤال", "سؤال‌های قابل استفاده در آزمون‌ها؛ دسترسی و مالکیت با RLS کنترل می‌شود.",
    form + table(["متن سؤال", "درس", "نوع", "بارم"], safeList(data?.questions).map(q => [
      e(q.question_text), e(subjects.find(s => s.id === q.subject_id)?.title || "—"), e(q.question_type), formatNumber(q.default_score)
    ]))
  );
}

function renderExamSession(data) {
  const attempt = data?.attempt || {}, answers = new Map(safeList(attempt.answers).map(x => [x.question_id, x]));
  const forms = safeList(attempt.questions).map((q, index) => {
    const type = q.question_type || q.type, questionId = q.question_id || q.id, answer = answers.get(questionId) || {};
    const input = ["multiple_choice", "true_false"].includes(type)
      ? safeList(q.options).map(o => {
        const id = o.id || o.option_id, label = o.text || o.option_text || o.label || id;
        return '<label class="choice-line"><input type="radio" name="option_id" value="' + e(id) + '" ' + (answer.selected_option_id === id ? "checked" : "") + '><span>' + e(label) + '</span></label>';
      }).join("")
      : '<textarea name="answer_text" rows="3" placeholder="پاسخ خود را بنویسید">' + e(answer.answer_text || "") + '</textarea>';
    return '<form data-module-form="exam-answer" data-question-id="' + e(questionId) + '" class="module-card module-form"><h3>سؤال ' + formatNumber(index + 1) + '</h3><p>' + e(q.question_text || q.text || "") + '</p>' + input + '<button class="small-button" type="submit">ذخیره پاسخ</button></form>';
  }).join("");
  return page("شرکت در آزمون", "پاسخ‌ها را ذخیره کنید؛ سپس آزمون را نهایی ارسال کنید.",
    '<div class="module-toolbar"><span class="module-meta">وضعیت: ' + e(attempt.status || "—") + '</span><button class="primary-button compact" data-action="submit-exam" data-id="' + e(attempt.id) + '">ارسال نهایی آزمون</button></div>' +
    (forms || empty("سؤالی برای این آزمون ثبت نشده است."))
  );
}

function renderAccessReview(data) {
  const pending = safeList(data?.pendingRoles);
  return page("تأیید نقش‌های واردشده", "فقط مدیر کل با MFA فعال می‌تواند نقش مدیر اجرایی KH2 را تأیید یا رد کند.",
    pending.length ? table(["نام", "منبع", "نقش در منبع", "درخواست", "دلیل", "عملیات"], pending.map(item => [
      e(item.full_name), e(item.source_system), e(item.source_role || item.role_key), displayTime(item.created_at), e(item.reason || "—"),
      '<form data-module-form="role-review" data-user-id="' + e(item.user_id) + '" data-source-system="' + e(item.source_system) + '" data-role-key="' + e(item.role_key) + '" class="inline-review-form">' +
      '<select name="decision"><option value="approve">تأیید</option><option value="reject">رد</option></select>' +
      '<input name="reason" placeholder="دلیل تصمیم" maxlength="500">' +
      '<button class="small-button" type="submit">ثبت تصمیم</button></form>'
    ])) : empty("درخواست نقش معلقی برای بررسی وجود ندارد.")
  );
}

export function renderModule(key, data, context) {
  if (data?.unavailable) return page(moduleTitle(key), "این بخش به منبع مربوط متصل نیست.", '<div class="notice warning">' + e(data.message) + '</div>');
  if (key === "dashboard" || key === "dashboard-kh2") return renderKh2Dashboard(data, context);
  if (key === "students" || key === "students-kh2") return renderStudents(data);
  if (key === "teachers") return renderTeachers(data);
  if (key === "staff") return renderStaff(data);
  if (key === "classes") return renderClasses(data);
  if (key === "grades" || key === "grades-kh2") return renderGrades(data, context);
  if (key === "attendance" || key === "attendance-kh2") return renderAttendance(data, context);
  if (key === "behavior") return renderBehavior(data, context);
  if (key === "exams") return renderExams(data, context);
  if (key === "question-bank") return renderQuestionBank(data);
  if (key === "exam-session") return renderExamSession(data);
  if (key === "assignments") return renderAssignments(data, context);
  if (key === "timetable") return renderTimetable(data);
  if (key === "calendar") return renderCalendar(data, context);
  if (key === "forms") return renderForms(data, context);
  if (key === "form-fill") return renderFormFill(data);
  if (key === "polls") return renderPolls(data, context);
  if (key === "poll-results") return renderPollResults(data);
  if (key === "extracurricular") return renderExtracurricular(data, context);
  if (key === "appointments") return renderAppointments(data, context);
  if (key === "delays" || key === "executive") return renderDelays(data, false);
  if (key === "appeals") return renderDelays(data, true);
  if (key === "ledger") return renderLedger(data);
  if (key === "inbox" || key === "inbox-kh2") return renderInbox(data);
  if (key === "reports" || key === "reports-kh2") return renderReports(data);
  if (key === "search") return renderSearch(data);
  if (key === "student-profile-kh2") return renderKh2StudentProfile(data);
  if (key === "student-profile") return renderStudentProfile(data);
  if (key === "bale-link") return renderBaleLink(context);
  if (key === "school-bells") return renderBells(data);
  if (key === "access-review") return renderAccessReview(data);
  if (key === "settings") return renderSettings(data);
  return page(moduleTitle(key), "بخش در حال آماده‌سازی است.", empty());
}
