import { getSupabase } from "./lib/supabase.js";
import {
  signIn, getMyContext, getCurrentSession, getCurrentUser, getMfaAssurance,
  getVerifiedTotpFactors, verifyManagerTotp, enrollManagerTotp, verifyEnrolledTotp, changeInitialPassword, signOut
} from "./services/auth.js";
import { loadDashboard, loadNotifications, markNotificationRead } from "./services/dashboard.js";
import { roleLabel } from "./domain/permissions.js";
import { loadModuleData, runModuleAction } from "./services/modules.js";
import { renderNavigation, renderModule, moduleTitle } from "./ui/modules.js";
import { escapeHtml, formatDateTime, formatNumber } from "./utils/format.js";
import { config } from "../config.js";

const root = document.getElementById("app");
const state = {
  user: null, session: null, context: null, dashboard: null, dashboardError: "",
  notifications: [], notificationError: "", showNotifications: false, loading: false,
  loginError: "", mfaError: "", mfaFactors: [], sidebarOpen: false, theme: "light",
  toast: "", view: "login", mfaEnrollment: null, activeModule: "dashboard", moduleArgs: {}, moduleData: null, moduleError: "", moduleLoading: false
};

const ICONS = {
  school: '<path d="M3 10.5 12 4l9 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5z"/><path d="M9 21v-6h6v6M8 10h.01M16 10h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  teacher: '<path d="M4 20h16M6 17V5l6-2 6 2v12M9 9h6M9 13h6"/><path d="M10 20v-3h4v3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
};

function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.grid) + "</svg>";
}

function setTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("school-manager-theme", theme); } catch {}
}

function showToast(message) {
  state.toast = message;
  render();
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    state.toast = "";
    render();
  }, 3200);
}

function renderLoading(message = "در حال دریافت اطلاعات…") {
  root.innerHTML = '<main class="boot-screen"><img src="./assets/logo.svg" alt="" width="64" height="64"><span>' + escapeHtml(message) + "</span></main>";
}

function renderLogin() {
  root.innerHTML = '<main class="login-page">' +
    '<section class="login-panel"><div class="login-card">' +
      '<div class="brand"><img src="./assets/logo.svg" alt="نشان مدرسه"><div><div class="brand-name">' + escapeHtml(config.schoolName) + '</div><div class="brand-subtitle">محیط یکپارچه آموزش و مدیریت</div></div></div>' +
      '<div class="login-heading"><h1>ورود به سامانه</h1><p>شناسه کاربری و رمز عبور حساب مدرسه را وارد کنید.</p></div>' +
      (state.loginError ? '<div class="notice error" role="alert">' + escapeHtml(state.loginError) + "</div>" : "") +
      '<form id="login-form" autocomplete="on">' +
        '<label class="field">نام کاربری یا کد ملی<span class="input-wrap">' + icon("users") + '<input name="identifier" dir="ltr" autocomplete="username" required maxlength="80" placeholder="نام کاربری یا کد ملی"></span></label>' +
        '<label class="field">رمز عبور<span class="input-wrap">' + icon("lock") + '<input id="login-password" name="password" dir="ltr" type="password" autocomplete="current-password" required maxlength="128" placeholder="رمز عبور"><button class="input-action" type="button" data-action="toggle-password" aria-label="نمایش یا مخفی کردن رمز">' + icon("eye") + "</button></span></label>" +
        '<button class="primary-button" type="submit" ' + (state.loading ? "disabled" : "") + '>' + (state.loading ? "در حال ورود…" : "ورود امن به سامانه") + "</button>" +
      "</form>" +
      '<p class="login-footnote">در صورت نداشتن اطلاعات ورود یا مشاهده خطای دسترسی، با مدیر مدرسه تماس بگیرید.</p>' +
    "</div></section>" +
    '<aside class="login-visual"><div class="visual-copy"><h2>مدیریت هوشمند،<br>آموزش یکپارچه</h2><p>پرونده آموزشی، امور اجرایی، برنامه‌ها و ارتباطات مدرسه در یک محیط امن و یکپارچه.</p></div><img class="visual-logo" src="./assets/logo.svg" alt=""><div class="visual-footer">School Manager · نسخه در حال توسعه</div></aside>' +
    "</main>";
}

function renderAccessState() {
  const pending = state.context?.access_state === "pending_review";
  const disabled = state.context?.access_state === "disabled";
  const title = disabled ? "حساب کاربری غیرفعال است" : pending ? "حساب در انتظار تأیید است" : "دسترسی این حساب هنوز تعریف نشده است";
  const message = disabled
    ? "این حساب در سامانه غیرفعال شده است. برای بررسی وضعیت با مدیر مدرسه تماس بگیرید."
    : pending
      ? "نقش مدیریتی این حساب هنوز تأیید نشده است. تا پایان بررسی، دسترسی مدیریتی فعال نخواهد شد."
      : "ورود انجام شد، اما برای این حساب هنوز نقش معتبر در سامانه مرکزی ثبت نشده است. هیچ اطلاعاتی نمایش داده نمی‌شود.";
  root.innerHTML = '<main class="center-page"><section class="center-card"><img src="./assets/logo.svg" alt=""><h1>' + title + '</h1><p>' + message + '</p><button class="primary-button" data-action="logout">خروج از حساب</button></section></main>';
}

function renderMfa() {
  const hasFactor = state.mfaFactors.length > 0;
  const enrollment = state.mfaEnrollment;
  const enrollmentPanel = enrollment
    ? '<div class="mfa-setup"><p>کد QR را با برنامه احراز هویت اسکن کنید. اگر امکان اسکن ندارید، کلید زیر را به‌صورت دستی وارد کنید.</p>' +
      '<img class="mfa-qr" src="' + escapeHtml(enrollment.qrCode) + '" alt="کد QR احراز هویت">' +
      '<div class="mfa-secret"><span>کلید دستی</span><code dir="ltr">' + escapeHtml(enrollment.secret) + '</code></div>' +
      '<form id="mfa-enroll-form"><input type="hidden" name="factor_id" value="' + escapeHtml(enrollment.factorId) + '">' +
      '<input type="hidden" name="challenge_id" value="' + escapeHtml(enrollment.challengeId || "") + '">' +
      '<label class="field">کد شش‌رقمی برنامه احراز هویت<span class="input-wrap">' + icon("lock") + '<input name="code" inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="8" required></span></label>' +
      '<button class="primary-button" type="submit">تأیید و فعال‌سازی MFA</button></form></div>'
    : hasFactor
      ? '<form id="mfa-form"><label class="field">کد شش‌رقمی برنامه احراز هویت<span class="input-wrap">' + icon("lock") + '<input name="code" inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="8" required></span></label><button class="primary-button" type="submit">تأیید و ادامه</button></form>'
      : '<div class="notice warning">برای این حساب هنوز عامل TOTP تأییدشده‌ای وجود ندارد. ابتدا برنامه احراز هویت را متصل و کد آن را تأیید کنید.</div><button class="primary-button" data-action="enroll-mfa" type="button">راه‌اندازی احراز هویت دومرحله‌ای</button>';
  root.innerHTML = '<main class="center-page"><section class="center-card"><img src="./assets/logo.svg" alt=""><h1>تأیید دومرحله‌ای مدیر</h1>' +
    '<p>برای دسترسی مدیریتی، سطح اطمینان AAL2 الزامی است. این کنترل در سمت سرور نیز اعمال می‌شود.</p>' +
    (state.mfaError ? '<div class="notice error">' + escapeHtml(state.mfaError) + "</div>" : "") +
    enrollmentPanel + '<button class="text-button" data-action="logout">خروج از حساب</button></section></main>';
}

function renderPasswordChange() {
  root.innerHTML = '<main class="center-page"><section class="center-card"><img src="./assets/logo.svg" alt=""><h1>تغییر رمز عبور اولیه</h1><p>برای ادامه استفاده از سامانه، رمز اولیه را با رمز جدید و قوی جایگزین کنید.</p>' +
    (state.loginError ? '<div class="notice error">' + escapeHtml(state.loginError) + "</div>" : "") +
    '<form id="password-form">' +
      '<label class="field">رمز فعلی<span class="input-wrap">' + icon("lock") + '<input name="current_password" type="password" autocomplete="current-password" required></span></label>' +
      '<label class="field">رمز جدید<span class="input-wrap">' + icon("lock") + '<input name="new_password" type="password" autocomplete="new-password" minlength="8" required></span></label>' +
      '<label class="field">تکرار رمز جدید<span class="input-wrap">' + icon("lock") + '<input name="confirm_password" type="password" autocomplete="new-password" minlength="8" required></span></label>' +
      '<button class="primary-button" type="submit">ثبت رمز جدید</button>' +
    '</form><button class="text-button" data-action="logout">خروج از حساب</button></section></main>';
}

function statCard(label, value, iconName, detail) {
  return '<article class="stat-card"><div class="stat-top"><span>' + escapeHtml(label) + '</span><span class="stat-icon">' + icon(iconName) + '</span></div><div class="stat-value">' + formatNumber(value) + '</div><div class="stat-detail">' + escapeHtml(detail || "آخرین داده ثبت‌شده در سامانه") + "</div></article>";
}

function renderDashboard() {
  const profile = state.context?.profile || {};
  if (profile.source_system === "kh2") {
    return '<section class="page-heading"><div><h1>داشبورد</h1><p>خوش آمدید، ' + escapeHtml(state.context.display_name || profile.full_name || "کاربر مدرسه") + '</p></div><div class="date-pill">' + escapeHtml(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "full", timeZone: config.timeZone }).format(new Date())) + '</div></section>' +
      '<div class="notice">هویت و نقش این حساب از سامانه اجرایی تأیید شده است. داشبورد اختصاصی و اتصال ماژول‌های اجرایی در مرحله بعدی توسعه قرار دارد؛ تا آن زمان اطلاعات آموزشی خارج از مجوز این حساب نمایش داده نمی‌شود.</div>';
  }
  const stats = state.dashboard?.stats || {};
  const cards = [
    statCard("دانش‌آموزان", stats.students, "users", "پرونده‌های آموزشی"),
    statCard("دبیران", stats.teachers, "teacher", "حساب‌های دبیر"),
    statCard("کلاس‌ها", stats.classes, "school", "کلاس‌های قابل مشاهده"),
    statCard("غیبت‌های امروز", stats.absences_today, "calendar", "بر اساس حضور و غیاب آموزشی"),
    statCard("آزمون‌های فعال", stats.exams, "check", "آزمون‌های منتشرشده"),
    statCard("تکالیف فعال", stats.homework, "grid", "تکالیف دارای مهلت آینده")
  ].join("");
  return '<section class="page-heading"><div><h1>داشبورد مرکزی</h1><p>خلاصه وضعیت آموزشی و اجرایی مدرسه</p></div><div class="date-pill">' + escapeHtml(new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle: "full", timeZone: config.timeZone }).format(new Date())) + '</div></section>' +
    (state.dashboardError ? '<div class="notice error">' + escapeHtml(state.dashboardError) + "</div>" : "") +
    '<section class="stats-grid" aria-label="آمار سامانه">' + cards + "</section>" +
    '<section class="dashboard-note">آمار این صفحه از RPC موجود Supabase دریافت می‌شود. بخش‌های آموزشی، اجرایی و ارتباطی به‌صورت مرحله‌ای و پس از آزمون مجوزها به این داشبورد افزوده خواهند شد.</section>';
}

function renderNotificationsPanel() {
  if (!state.showNotifications) return "";
  const unread = state.notifications.filter(item => !item.read_at).length;
  const rows = state.notifications.length
    ? state.notifications.map(item => '<article class="notification-row ' + (!item.read_at ? "unread" : "") + '"><strong>' + escapeHtml(item.title || "اعلان مدرسه") + '</strong><p>' + escapeHtml(item.body || "") + '</p><time>' + escapeHtml(formatDateTime(item.created_at, config.timeZone)) + '</time>' +
      (!item.read_at ? '<button class="text-button" data-action="mark-notification" data-id="' + escapeHtml(item.id) + '">علامت‌گذاری به‌عنوان خوانده‌شده</button>' : "") + "</article>").join("")
    : '<div class="empty-state">اعلان خوانده‌نشده‌ای وجود ندارد.</div>';
  return '<aside class="notifications-panel" aria-label="مرکز اعلان‌ها"><div class="notifications-head"><h2>اعلان‌ها (' + formatNumber(unread) + ' خوانده‌نشده)</h2><button class="text-button" data-action="mark-all">خواندن همه</button></div>' + rows + "</aside>";
}

function renderShell() {
  const name = state.context?.display_name || state.context?.profile?.full_name || state.user?.email || "کاربر مدرسه";
  const role = roleLabel(state.context);
  const unread = state.notifications.filter(item => !item.read_at).length;
  const initial = String(name).trim().charAt(0) || "م";
  const isKh2 = state.context?.profile?.source_system === "kh2";
  const migrationNotice = state.context?.migration_required
    ? '<div class="notice warning migration-notice">این حساب در حالت سازگاری موقت است. Migrationهای هویت و محافظت از عملیات نوشتن هنوز روی پایگاه داده اجرا نشده‌اند؛ ثبت نمره، حضور و رفتار و بررسی نقش‌های معلق تا اجرای Migrationهای مستندشده فعال نمی‌شوند.</div>'
    : "";
  const content = state.moduleLoading
    ? '<div class="module-loading"><span class="loading-spinner"></span><p>در حال دریافت اطلاعات این بخش…</p></div>'
    : state.moduleError
      ? '<section class="module-page"><header class="page-heading"><div><h1>' + escapeHtml(moduleTitle(state.activeModule)) + '</h1></div></header><div class="notice error">' + escapeHtml(state.moduleError) + '</div></section>'
      : state.activeModule === "dashboard" && !isKh2
        ? renderDashboard()
        : renderModule(state.activeModule || "dashboard", state.moduleData, state.context);
  root.innerHTML = '<div class="app-layout ' + (state.sidebarOpen ? "sidebar-open" : "") + '">' +
    '<aside class="sidebar"><div class="sidebar-brand"><img src="./assets/logo.svg" alt=""><div><strong>School Manager</strong><small>سامانه جامع مدیریت مدرسه</small></div></div>' +
      '<nav class="sidebar-navigation" aria-label="ماژول‌های سامانه">' + renderNavigation(state.context, state.activeModule) + '</nav>' +
      '<div class="sidebar-bottom">نسخه در حال توسعه<br>تمام مجوزها در Supabase کنترل می‌شوند.</div></aside>' +
    '<main class="main-area"><header class="topbar"><div class="topbar-left"><button class="icon-button mobile-menu" data-action="sidebar" aria-label="باز کردن منو">' + icon("menu") + '</button><div><div class="topbar-title">' + escapeHtml(moduleTitle(state.activeModule || "dashboard")) + '</div><div class="topbar-subtitle">' + escapeHtml(config.schoolName) + '</div></div></div>' +
      '<div class="topbar-actions"><button class="icon-button" data-action="notifications" aria-label="اعلان‌ها">' + icon("bell") + (unread ? '<span class="notification-count">' + formatNumber(unread) + "</span>" : "") + '</button><button class="icon-button" data-action="theme" aria-label="تغییر پوسته">' + icon(state.theme === "dark" ? "sun" : "moon") + '</button><div class="user-chip"><span class="avatar">' + escapeHtml(initial) + '</span><span><strong>' + escapeHtml(name) + '</strong><small>' + escapeHtml(role) + '</small></span></div><button class="icon-button" data-action="logout" aria-label="خروج">' + icon("logout") + "</button></div></header>" +
      '<div class="content">' + migrationNotice + content + "</div>" + renderNotificationsPanel() +
    "</main></div>" + (state.toast ? '<div class="toast" role="status">' + escapeHtml(state.toast) + "</div>" : "");
}
function render() {
  if (state.view === "loading") return renderLoading();
  if (state.view === "login") return renderLogin();
  if (state.view === "access") return renderAccessState();
  if (state.view === "mfa") return renderMfa();
  if (state.view === "password") return renderPasswordChange();
  return renderShell();
}

async function loadWorkspace() {
  state.view = "shell";
  state.dashboard = null;
  state.dashboardError = "";
  state.notifications = [];
  state.notificationError = "";
  state.activeModule = state.context?.profile?.source_system === "kh2" ? "dashboard-kh2" : "dashboard";
  state.moduleArgs = {};
  state.moduleError = "";
  if (state.context?.profile?.source_system === "kh2") {
    state.moduleLoading = true;
    render();
    try {
      state.moduleData = await loadModuleData("dashboard-kh2", state.context);
    } catch (error) {
      state.moduleError = friendlyError(error);
    }
    state.moduleLoading = false;
    render();
    return;
  }
  state.moduleLoading = false;
  const results = await Promise.allSettled([loadDashboard(), loadNotifications(8)]);
  if (results[0].status === "fulfilled") state.dashboard = results[0].value;
  else state.dashboardError = "دریافت آمار از پایگاه داده انجام نشد.";
  if (results[1].status === "fulfilled") state.notifications = results[1].value;
  else state.notificationError = "دریافت اعلان‌ها انجام نشد.";
  state.moduleData = state.dashboard;
  render();
}

async function openModule(key, args = {}) {
  state.activeModule = key;
  state.moduleArgs = args;
  state.moduleError = "";
  state.moduleData = null;
  state.sidebarOpen = false;
  state.showNotifications = false;
  state.view = "shell";
  if (key === "dashboard" && state.context?.profile?.source_system !== "kh2") {
    state.moduleData = state.dashboard;
    render();
    return;
  }
  state.moduleLoading = true;
  render();
  try {
    state.moduleData = await loadModuleData(key, state.context, args);
  } catch (error) {
    state.moduleError = friendlyError(error);
  }
  state.moduleLoading = false;
  render();
}
async function applyAccessGates() {
  if (!state.context || state.context.access_state !== "active") {
    state.view = "access";
    render();
    return;
  }
  const isManager = (state.context.roles || []).some(role => ["manager", "kh2_admin"].includes(role.role_key));
  if (isManager) {
    const assurance = await getMfaAssurance();
    if (assurance?.currentLevel !== "aal2") {
      state.mfaFactors = await getVerifiedTotpFactors();
      state.view = "mfa";
      render();
      return;
    }
  }
  if (state.context.profile?.must_change_password) {
    state.loginError = "";
    state.view = "password";
    render();
    return;
  }
  await loadWorkspace();
}

async function loadAuthenticatedUser(user, context) {
  state.user = user;
  state.context = context || await getMyContext(user);
  await applyAccessGates();
}

async function handleLogin(form) {
  const data = new FormData(form);
  state.loading = true;
  state.loginError = "";
  render();
  try {
    const result = await signIn(data.get("identifier"), data.get("password"));
    state.loading = false;
    state.session = await getCurrentSession();
    await loadAuthenticatedUser(result.user, result.context);
  } catch (error) {
    state.loading = false;
    state.loginError = friendlyError(error);
    state.view = "login";
    render();
  }
}

async function handleMfa(form) {
  const data = new FormData(form);
  state.mfaError = "";
  try {
    await verifyManagerTotp(data.get("code"));
    await applyAccessGates();
  } catch (error) {
    state.mfaError = friendlyError(error);
    state.view = "mfa";
    render();
  }
}

async function handlePasswordChange(form) {
  const data = new FormData(form);
  const currentPassword = String(data.get("current_password") || "");
  const newPassword = String(data.get("new_password") || "");
  const confirmation = String(data.get("confirm_password") || "");
  if (newPassword.length < 8) {
    state.loginError = "رمز جدید باید حداقل ۸ نویسه داشته باشد.";
    render();
    return;
  }
  if (newPassword !== confirmation) {
    state.loginError = "تکرار رمز جدید با رمز واردشده یکسان نیست.";
    render();
    return;
  }
  if (newPassword === currentPassword) {
    state.loginError = "رمز جدید باید با رمز فعلی متفاوت باشد.";
    render();
    return;
  }
  state.loginError = "";
  try {
    await changeInitialPassword(currentPassword, newPassword);
    state.context = await getMyContext(state.user);
    showToast("رمز عبور با موفقیت تغییر کرد.");
    await applyAccessGates();
  } catch (error) {
    state.loginError = friendlyError(error);
    state.view = "password";
    render();
  }
}

function friendlyError(error) {
  const code = error?.message || error?.code || "";
  const map = {
    AUTH_USER_UNAVAILABLE: "اعتبارسنجی حساب انجام نشد. دوباره وارد شوید.",
    SUPABASE_SDK_UNAVAILABLE: "کتابخانه اتصال به Supabase بارگیری نشد. اتصال اینترنت را بررسی کنید.",
    SUPABASE_CONFIG_MISSING: "تنظیمات اتصال Supabase کامل نیست.",
    MFA_FACTOR_MISSING: "برای حساب مدیر عامل عامل MFA تأییدشده وجود ندارد.",
    MFA_ENROLLMENT_INVALID: "اطلاعات راه‌اندازی MFA از سرور کامل دریافت نشد.",
    mfa_verification_failed: "کد احراز هویت صحیح نیست؛ دوباره تلاش کنید.",
    MFA_REQUIRED: "برای ادامه، تأیید دومرحله‌ای مدیر الزامی است.",
    ACCOUNT_NOT_READY: "ابتدا رمز اولیه حساب را تغییر دهید.",
    WRONG_PASSWORD: "رمز فعلی صحیح نیست.",
    WEAK_PASSWORD: "رمز جدید ضعیف است یا با رمز فعلی/کد ملی یکسان است.",
    PASSWORD_UPDATE_FAILED: "تغییر رمز در سرور انجام نشد.",
    KH2_FORBIDDEN: "این حساب برای مشاهده یا تغییر این اطلاعات مجوز ندارد.",
    ACCESS_DENIED: "دسترسی به این عملیات برای نقش فعلی مجاز نیست.",
    EXAM_NOT_STARTED: "زمان شروع آزمون هنوز فرا نرسیده است.",
    EXAM_EXPIRED: "مهلت این آزمون پایان یافته است.",
    FORM_CLOSED: "مهلت پاسخ‌گویی به این فرم پایان یافته است.",
    FORM_ALREADY_SUBMITTED: "پاسخ این فرم قبلاً ثبت شده است.",
    CAPACITY_FULL: "ظرفیت این کلاس تکمیل شده است.",
    REGISTRATION_CLOSED: "بازه ثبت‌نام این کلاس پایان یافته است.",
    UNKNOWN_MODULE_ACTION: "این عملیات در نسخه فعلی فعال نیست.",
    FILE_TOO_LARGE: "حجم فایل باید حداکثر ۲۰ مگابایت باشد.",
    QUESTION_REQUIRED: "برای ساخت آزمون حداقل یک سؤال انتخاب کنید.",
    QUESTION_SUBJECT_MISMATCH: "سؤال انتخاب‌شده باید متعلق به درس آزمون باشد.",
    TEACHER_ASSIGNMENT_MISSING: "دبیر انتخاب‌شده برای این کلاس و درس تخصیص ندارد.",
    INVALID_SCORE: "نمره یا بارم واردشده معتبر نیست.",
    FEEDBACK_REQUIRED: "برای درخواست اصلاح، نوشتن بازخورد الزامی است.",
    FIELD_REQUIRED: "حداقل یک فیلد با عنوان معتبر تعریف کنید.",
    INVALID_OPTIONS: "گزینه‌های انتخابی باید حداقل دو گزینه داشته باشند؛ سؤال چهارگزینه‌ای دقیقاً چهار گزینه و نظرسنجی حداکثر بیست گزینه می‌پذیرد.",
    TOO_MANY_FIELDS: "هر فرم حداکثر ۱۰۰ فیلد می‌تواند داشته باشد.",
    STUDENT_NOT_IN_CLASS: "دانش‌آموز انتخاب‌شده عضو کلاس انتخابی نیست.",
    INVALID_BEHAVIOR_CATEGORY: "دسته رفتاری انتخاب‌شده فعال نیست.",
    INVALID_SCHEDULE: "زنگ انتخاب‌شده با کلاس یا درس انتخابی مطابقت ندارد.",
    INVALID_DATA: "اطلاعات واردشده معتبر نیست."
  };
  if (map[code]) return map[code];
  if (/failed to fetch|network/i.test(code)) return "ارتباط با سرور برقرار نشد. اتصال شبکه را بررسی کنید.";
  return "عملیات در سرور انجام نشد. اگر مشکل ادامه داشت، با مدیر سامانه تماس بگیرید.";
}

async function handleClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  try {
    if (action === "open-module") {
      await openModule(button.dataset.module);
    } else if (action === "student-profile") {
      await openModule("student-profile", { studentId: button.dataset.id });
    } else if (action === "kh2-student-profile") {
      await openModule("student-profile-kh2", { studentId: button.dataset.id });
    } else if (action === "fill-form") {
      await openModule("form-fill", { formId: button.dataset.id });
    } else if (action === "start-exam") {
      const attemptId = await runModuleAction("start-exam", { exam_id: button.dataset.id });
      await openModule("exam-session", { attemptId: String(attemptId) });
    } else if (action === "toggle-exam") {
      await runModuleAction("toggle-exam", { exam_id: button.dataset.id, published: button.dataset.published === "true" });
      showToast("وضعیت انتشار آزمون به‌روزرسانی شد.");
      await openModule("exams");
    } else if (action === "submit-exam") {
      await runModuleAction("submit-exam", { attempt_id: button.dataset.id });
      showToast("پاسخ‌های ذخیره‌شده برای تصحیح ارسال شدند.");
      await openModule("exams");
    } else if (action === "register-extra") {
      await runModuleAction("register-extracurricular", { class_id: button.dataset.id });
      showToast("درخواست ثبت‌نام ارسال شد.");
      await openModule("extracurricular");
    } else if (action === "poll-results") {
      await openModule("poll-results", { pollId: button.dataset.id });
    } else if (action === "toggle-form") {
      await runModuleAction("toggle-form", { form_id: button.dataset.id, active: button.dataset.active === "true" });
      showToast("وضعیت فرم تغییر کرد.");
      await openModule("forms");
    } else if (action === "toggle-poll-results") {
      await runModuleAction("toggle-poll-results", { poll_id: button.dataset.id, show_results: button.dataset.show === "true" });
      showToast("تنظیم نمایش نتایج تغییر کرد.");
      await openModule("polls");
    } else if (action === "open-ledger") {
      await openModule("ledger", { assignmentId: button.dataset.id });
    } else if (action === "appointment-status") {
      await runModuleAction("set-appointment-status", { appointment_id: button.dataset.id, status: button.dataset.status });
      showToast("وضعیت درخواست ملاقات تغییر کرد.");
      await openModule("appointments");
    } else if (action === "kh2-mark-inbox" || action === "kh2-mark-all") {
      await runModuleAction("kh2-mark-inbox", { item_id: action === "kh2-mark-all" ? null : button.dataset.id });
      await openModule("inbox");
    } else if (action === "download-assignment") {
      const tab = window.open("about:blank", "_blank");
      try {
        const url = await runModuleAction("signed-assignment-file", { file_path: button.dataset.path });
        if (tab) tab.location.href = url;
        else window.location.href = url;
      } catch (error) {
        tab?.close();
        throw error;
      }
    } else if (action === "add-form-field") {
      const list = document.getElementById("form-field-list");
      const first = list?.querySelector(".builder-row");
      if (first) {
        const clone = first.cloneNode(true);
        clone.querySelectorAll("input,textarea").forEach(input => {
          if (input.type === "checkbox") input.checked = false;
          else input.value = "";
        });
        const type = clone.querySelector('select[name="field_type"]');
        if (type) type.value = "short_text";
        list.appendChild(clone);
      }
    } else if (action === "remove-form-field") {
      const list = document.getElementById("form-field-list");
      if (list?.querySelectorAll(".builder-row").length > 1) button.closest(".builder-row")?.remove();
    } else if (action === "export-report") {
      downloadRowsCsv(state.moduleData?.rows || []);
    } else if (action === "enroll-mfa") {
      state.mfaError = "";
      state.mfaEnrollment = await enrollManagerTotp();
      state.view = "mfa";
      render();
    } else if (action === "toggle-password") {
      const input = document.getElementById("login-password");
      if (input) input.type = input.type === "password" ? "text" : "password";
    } else if (action === "logout") {
      await signOut();
      state.user = null; state.session = null; state.context = null;
      state.moduleData = null; state.moduleError = ""; state.moduleArgs = {}; state.mfaEnrollment = null; state.mfaFactors = [];
      state.view = "login"; state.loginError = ""; state.loading = false;
      render();
    } else if (action === "theme") {
      setTheme(state.theme === "dark" ? "light" : "dark");
      render();
    } else if (action === "sidebar") {
      state.sidebarOpen = !state.sidebarOpen;
      render();
    } else if (action === "notifications") {
      state.showNotifications = !state.showNotifications;
      render();
    } else if (action === "mark-all") {
      await markNotificationRead(null);
      state.notifications = await loadNotifications(8);
      state.showNotifications = true;
      showToast("اعلان‌ها به‌روزرسانی شدند.");
    } else if (action === "mark-notification") {
      await markNotificationRead(button.dataset.id);
      state.notifications = await loadNotifications(8);
      state.showNotifications = true;
      render();
    }
  } catch (error) {
    showToast(friendlyError(error));
  }
}

function downloadRowsCsv(rows) {
  if (!Array.isArray(rows) || !rows.length) {
    showToast("داده‌ای برای خروجی وجود ندارد.");
    return;
  }
  const columns = [...new Set(rows.flatMap(row => Object.keys(row || {})))];
  const cell = value => '"' + String(value == null ? "" : typeof value === "object" ? JSON.stringify(value) : value).replace(/"/g, '""') + '"';
  const csv = "\uFEFF" + [columns.map(cell).join(","), ...rows.map(row => columns.map(key => cell(row[key])).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "school-manager-report.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function handleModuleForm(event, form) {
  const kind = form.dataset.moduleForm;
  const data = new FormData(form);
  const value = name => String(data.get(name) || "").trim();
  const checked = name => data.get(name) === "on";
  const stamp = name => {
    const date = new Date(value(name));
    if (!value(name) || Number.isNaN(date.getTime())) throw new Error("INVALID_DATA");
    return date.toISOString();
  };
  if (kind === "global-search") {
    await openModule("search", { query: value("query") });
    return;
  }
  let action, payload, nextModule = state.activeModule, nextArgs = state.moduleArgs;
  if (kind === "score") {
    action = "save-score";
    payload = {
      student_id: value("student_id"), class_id: value("class_id"), subject_id: value("subject_id"),
      period: value("period"), continuous_score: value("continuous_score"), final_score: value("final_score")
    };
  } else if (kind === "attendance") {
    const status = value("status");
    action = "save-attendance";
    payload = {
      student_id: value("student_id"), class_id: value("class_id"), subject_id: value("subject_id"),
      attendance_date: value("attendance_date"), status,
      delay_minutes: ["late", "early_departure"].includes(status) ? value("delay_minutes") : 0,
      note: value("note")
    };
  } else if (kind === "assignment") {
    action = "create-assignment";
    payload = {
      title: value("title"), description: value("description"), class_id: value("class_id"),
      subject_id: value("subject_id"), teacher_id: value("teacher_id") || state.context?.user_id,
      due_at: stamp("due_at")
    };
  } else if (kind === "assignment-submit") {
    const file = form.querySelector('input[type="file"]')?.files?.[0];
    if (!file) throw new Error("INVALID_DATA");
    action = "submit-assignment";
    payload = { assignment_id: form.dataset.assignmentId, file, user_id: state.context?.user_id };
    nextModule = "assignments"; nextArgs = {};
  } else if (kind === "review-submission") {
    action = "review-assignment-submission";
    payload = {
      submission_id: form.dataset.submissionId, status: value("status"),
      score: value("score"), feedback: value("feedback")
    };
    if (payload.status === "graded" && payload.score === "") throw new Error("INVALID_SCORE");
    if (payload.status === "needs_revision" && !payload.feedback) throw new Error("FEEDBACK_REQUIRED");
    nextModule = "assignments"; nextArgs = {};
  } else if (kind === "calendar-event") {
    const start = stamp("start_at"), end = stamp("end_at");
    if (new Date(end) <= new Date(start)) throw new Error("INVALID_DATA");
    action = "create-calendar-event";
    payload = { title: value("title"), event_type: value("event_type"), start_at: start, end_at: end, description: value("description") };
  } else if (kind === "exam-create") {
    const subjectId = value("subject_id"), classId = value("class_id");
    const selected = [...form.querySelectorAll(".exam-question-row")].filter(row => row.querySelector('input[type="checkbox"]')?.checked);
    if (!selected.length) throw new Error("QUESTION_REQUIRED");
    const bank = state.moduleData?.questionBank || [];
    const questions = selected.map(row => {
      const id = row.querySelector('input[type="checkbox"]').value;
      const question = bank.find(item => item.id === id);
      if (!question || question.subject_id !== subjectId) throw new Error("QUESTION_SUBJECT_MISMATCH");
      const score = Number(row.querySelector('input[type="number"]').value);
      if (!Number.isFinite(score) || score <= 0) throw new Error("INVALID_SCORE");
      return { question_id: id, score };
    });
    const teacherId = value("teacher_id") || state.context?.user_id;
    const assignments = state.moduleData?.bootstrap?.assignments || [];
    if (!assignments.some(a => a.class_id === classId && a.subject_id === subjectId && a.teacher_id === teacherId)) {
      throw new Error("TEACHER_ASSIGNMENT_MISSING");
    }
    const start = stamp("start_at"), end = stamp("end_at");
    if (new Date(end) <= new Date(start)) throw new Error("INVALID_DATA");
    action = "create-exam";
    payload = {
      exam: {
        title: value("title"), description: value("description"), class_id: classId, subject_id: subjectId,
        teacher_id: teacherId, start_at: start, end_at: end, duration_minutes: Number(value("duration_minutes")),
        published: checked("published"), show_result_after_submit: checked("show_result_after_submit")
      },
      questions
    };
    nextModule = "exams"; nextArgs = {};
  } else if (kind === "report-filter") {
    const filters = Object.fromEntries(["class_id", "student_id", "subject_id", "status", "from", "to"].filter(key => value(key)).map(key => [key, value(key)]));
    await openModule("reports", { kind: value("kind") || "attendance", filters });
    return;
  } else if (kind === "create-form") {
    const fields = [...form.querySelectorAll(".builder-row")].map(row => {
      const fieldType = row.querySelector('[name="field_type"]').value;
      const options = row.querySelector('[name="field_options"]').value.split("\n").map(x => x.trim()).filter(Boolean);
      return {
        field_type: fieldType,
        label: row.querySelector('[name="field_label"]').value.trim(),
        placeholder: row.querySelector('[name="field_placeholder"]').value.trim(),
        required: row.querySelector('[name="field_required"]').checked,
        options: ["single_choice", "multiple_choice"].includes(fieldType) ? options : []
      };
    }).filter(x => x.label);
    if (!fields.length) throw new Error("FIELD_REQUIRED");
    if (fields.length > 100) throw new Error("TOO_MANY_FIELDS");
    if (fields.some(x => ["single_choice", "multiple_choice"].includes(x.field_type) && x.options.length < 2)) throw new Error("INVALID_OPTIONS");
    const opensAt = stamp("opens_at"), closesAt = stamp("closes_at");
    if (new Date(closesAt) <= new Date(opensAt)) throw new Error("INVALID_DATA");
    action = "create-form";
    payload = {
      form: {
        title: value("title"), description: value("description"), target_type: "all",
        opens_at: opensAt, closes_at: closesAt,
        active: checked("active"), allow_multiple: checked("allow_multiple")
      },
      fields
    };
    nextModule = "forms"; nextArgs = {};
  } else if (kind === "create-poll") {
    const options = value("options").split("\n").map(x => x.trim()).filter(Boolean);
    if (options.length < 2 || options.length > 20) throw new Error("INVALID_OPTIONS");
    const startsAt = stamp("starts_at"), endsAt = stamp("ends_at");
    if (new Date(endsAt) <= new Date(startsAt)) throw new Error("INVALID_DATA");
    action = "create-poll";
    payload = {
      poll: {
        title: value("title"), description: value("description"), target_type: "all",
        starts_at: startsAt, ends_at: endsAt,
        anonymous: checked("anonymous"), show_results: checked("show_results")
      },
      options
    };
    nextModule = "polls"; nextArgs = {};
  } else if (kind === "poll-vote") {
    action = "vote-poll";
    payload = { poll_id: form.dataset.pollId, option_id: value("option_id") };
  } else if (kind === "appointment-slot") {
    if (!value("date") || !value("start_time") || !value("end_time") || value("end_time") <= value("start_time")) throw new Error("INVALID_DATA");
    action = "create-appointment-slot";
    payload = {
      staff_id: value("staff_id") || state.context?.user_id, date: value("date"),
      start_time: value("start_time"), end_time: value("end_time"),
      location: value("location"), capacity: Number(value("capacity") || 1)
    };
  } else if (kind === "appointment-book") {
    action = "book-appointment";
    payload = { slot_id: form.dataset.slotId, subject: value("subject"), description: value("description") };
  } else if (kind === "create-extra-class") {
    const startsAt = stamp("starts_at"), endsAt = stamp("ends_at");
    const registrationStart = stamp("registration_start"), registrationEnd = stamp("registration_end");
    if (new Date(endsAt) <= new Date(startsAt) || new Date(registrationEnd) <= new Date(registrationStart)) throw new Error("INVALID_DATA");
    action = "create-extra-class";
    payload = {
      title: value("title"), category: value("category"), teacher_id: value("teacher_id") || state.context?.user_id,
      capacity: Number(value("capacity") || 1), location: value("location") || null,
      starts_at: startsAt, ends_at: endsAt,
      registration_start: registrationStart, registration_end: registrationEnd,
      description: value("description"), active: checked("active")
    };
  } else if (kind === "behavior-event") {
    const category = (state.moduleData?.categories || []).find(x => x.id === value("category_id"));
    if (!category) throw new Error("INVALID_DATA");
    action = "create-behavior-event";
    payload = {
      student_id: value("student_id"), class_id: value("class_id"), subject_id: value("subject_id") || null,
      event_date: value("event_date"), category_id: category.id,
      title: value("title"), description: value("description"), points: Number(value("points"))
    };
  } else if (kind === "behavior-category") {
    action = "create-behavior-category";
    payload = { title: value("title"), event_type: value("event_type"), default_points: Number(value("default_points")) };
  } else if (kind === "bank-question") {
    const type = value("question_type");
    const rawOptions = value("options").split("\n").map(x => x.trim()).filter(Boolean);
    const correctIndex = Number(value("correct_index"));
    if ((type === "multiple_choice" && rawOptions.length !== 4) ||
        (type === "true_false" && rawOptions.length !== 2) ||
        (["multiple_choice", "true_false"].includes(type) && (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= rawOptions.length))) {
      throw new Error("INVALID_OPTIONS");
    }
    const options = rawOptions.map((option, index) => ({
      option_text: option, is_correct: index === correctIndex
    }));
    action = "save-bank-question";
    payload = {
      question: {
        subject_id: value("subject_id"), question_type: type,
        question_text: value("question_text"), default_score: Number(value("default_score"))
      },
      options: ["multiple_choice", "true_false"].includes(type) ? options : []
    };
  } else if (kind === "kh2-student-grades") {
    await openModule("grades-kh2", { studentId: value("student_id") });
    return;
  } else if (kind === "role-review") {
    action = "review-role";
    payload = { user_id: form.dataset.userId, source_system: form.dataset.sourceSystem, role_key: form.dataset.roleKey, decision: value("decision"), reason: value("reason") };
    nextModule = "access-review"; nextArgs = {};
  } else if (kind === "bale-link-account") {
    action = "link-bale-account";
    payload = { app: value("app"), code: value("code") };
    nextModule = "school-bells"; nextArgs = {};
  } else if (kind === "delay-register") {
    action = "kh2-register-delay";
    payload = { student_id: value("student_id"), date_on: value("date_on"), note: value("note"), excuse_reason: value("excuse_reason") };
  } else if (kind === "delay-appeal") {
    action = "kh2-send-appeal";
    payload = { delay_id: form.dataset.delayId, reason: value("reason") };
  } else if (kind === "appeal-review") {
    action = "kh2-review-appeal";
    payload = { appeal_id: form.dataset.appealId, status: event.submitter?.value || "approved", response: value("response") };
  } else if (kind === "form-fill") {
    const answers = {};
    for (const item of state.moduleData?.fields || []) {
      if (item.field_type === "multiple_choice") answers[item.id] = data.getAll(item.id);
      else if (item.field_type === "boolean") answers[item.id] = data.get(item.id) === "true";
      else if (data.has(item.id)) answers[item.id] = data.get(item.id);
    }
    action = "submit-form";
    payload = { form_id: form.dataset.formId, answers };
    nextModule = "forms"; nextArgs = {};
  } else if (kind === "exam-answer") {
    action = "save-exam-answer";
    payload = {
      attempt_id: state.moduleArgs?.attemptId, question_id: form.dataset.questionId,
      option_id: value("option_id"), answer_text: value("answer_text")
    };
  } else {
    return;
  }
  await runModuleAction(action, payload);
  showToast(kind === "exam-answer" ? "پاسخ ذخیره شد." : kind === "bale-link-account" ? "حساب به بازوی بله متصل شد." : kind === "role-review" ? "تصمیم نقش ثبت و ممیزی شد." : "عملیات با موفقیت ثبت شد.");
  await openModule(nextModule, nextArgs);
}

async function handleSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (form.id === "mfa-enroll-form") {
    event.preventDefault();
    try {
      const data = new FormData(form);
      await verifyEnrolledTotp(data.get("factor_id"), data.get("challenge_id"), data.get("code"));
      state.mfaEnrollment = null;
      state.mfaError = "";
      await applyAccessGates();
    } catch (error) {
      state.mfaError = friendlyError(error);
      state.view = "mfa";
      render();
    }
  } else if (form.dataset.moduleForm) {
    event.preventDefault();
    try { await handleModuleForm(event, form); }
    catch (error) { showToast(friendlyError(error)); }
  } else if (form.id === "login-form") {
    event.preventDefault();
    await handleLogin(form);
  } else if (form.id === "mfa-form") {
    event.preventDefault();
    await handleMfa(form);
  } else if (form.id === "password-form") {
    event.preventDefault();
    await handlePasswordChange(form);
  }
}
async function mountApp() {
  try {
    getSupabase();
    try {
      const savedTheme = localStorage.getItem("school-manager-theme");
      if (savedTheme === "dark" || savedTheme === "light") state.theme = savedTheme;
    } catch {}
    setTheme(state.theme);
    root.addEventListener("click", handleClick);
    root.addEventListener("submit", handleSubmit);
    const supabase = getSupabase();
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        state.user = null; state.session = null; state.context = null; state.mfaEnrollment = null; state.mfaFactors = [];
        state.view = "login"; state.loginError = ""; render();
      } else if (event === "TOKEN_REFRESHED") {
        state.session = session;
      }
    });
    const session = await getCurrentSession();
    if (!session) {
      state.view = "login";
      render();
      return;
    }
    state.session = session;
    const user = await getCurrentUser();
    const context = await getMyContext(user);
    await loadAuthenticatedUser(user, context);
  } catch (error) {
    await signOut().catch(() => {});
    state.view = "login";
    state.loginError = friendlyError(error);
    render();
  }
}

export { mountApp };
