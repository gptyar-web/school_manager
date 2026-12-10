import { getSupabase } from "../lib/supabase.js";

const rpc = async (name, args = {}) => {
  const { data, error } = await getSupabase().rpc(name, args);
  if (error) throw error;
  return data;
};
const rows = async query => {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
};
const today = () => new Date().toISOString().slice(0, 10);
const offsetDay = days => {
  const value = new Date();
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
};
async function bootstrap() { return (await rpc("get_app_bootstrap")) || {}; }
async function kh2Overview() { return (await rpc("kh2_overview")) || {}; }

async function loadKh2Module(key, args = {}) {
  if (key === "dashboard") {
    const overview = await kh2Overview();
    const role = overview.me?.role;
    const [coursework, staff, inbox] = await Promise.all([
      role === "student" ? rpc("kh2_student_coursework").catch(() => null) : Promise.resolve(null),
      ["admin", "teacher", "deputy"].includes(role) ? rpc("kh2_staff_directory").catch(() => null) : Promise.resolve(null),
      rpc("kh2_inbox").catch(() => null)
    ]);
    return { overview, coursework, staff, inbox };
  }
  if (["students", "delays", "appeals", "executive"].includes(key)) return { overview: await kh2Overview() };
  if (key === "staff") return { directory: await rpc("kh2_staff_directory") };
  if (key === "inbox") return { inbox: await rpc("kh2_inbox") };
  if (key === "ledger") {
    if (!args.assignmentId) return { directory: await rpc("kh2_staff_directory") };
    const date = args.date || today();
    return { assignmentId: args.assignmentId, date, ledger: await rpc("kh2_teaching_ledger", { p_assignment: args.assignmentId, p_date: date }) };
  }
  if (key === "grades" || key === "attendance") {
    if (args.role === "student") return { coursework: await rpc("kh2_student_coursework") };
    if (args.studentId) return { grades: await rpc("kh2_grades_for", { p_student: args.studentId }) };
    return { overview: await kh2Overview() };
  }
  if (key === "reports") return { followup: await rpc("kh2_followup") };
  if (key === "student-profile") {
    if (!args.studentId) return { overview: await kh2Overview() };
    return { record: await rpc("kh2_student_record", { p_student: args.studentId }) };
  }
  return { overview: await kh2Overview() };
}

export async function loadModuleData(key, context, args = {}) {
  const source = context?.profile?.source_system || "system";
  if (source === "kh2") return loadKh2Module(key, { ...args, role: context?.profile?.role });
  const supabase = getSupabase();

  if (key === "school-bells") return {
    adapterPending: true,
    message: "پنل قدیمی زنگ‌ها هنوز از نشست مدیریتی مستقل استفاده می‌کند. تا آماده شدن adapter احراز هویت یکپارچه، عملیات نوشتن از این پنل فعال نمی‌شود."
  };
  if (["delays", "appeals", "executive"].includes(key)) {
    try { return { overview: await kh2Overview() }; }
    catch { return { unavailable: true, message: "این حساب به ماژول اجرایی KH2 متصل نیست یا نقش مجاز آن در سامانه مبدأ ثبت نشده است." }; }
  }
  if (key === "ledger") {
    try { return await loadKh2Module("ledger", args); }
    catch { return { unavailable: true, message: "دفتر دیجیتال برای این حساب در سامانه اجرایی فعال نیست." }; }
  }

  if (key === "dashboard") return {};
  if (["students", "teachers", "classes"].includes(key)) return { bootstrap: await bootstrap() };
  if (key === "grades") {
    const [data, core] = await Promise.all([
      rows(supabase.from("scores").select("id,student_id,class_id,subject_id,period,continuous_score,final_score,lesson_score,continuous_locked,final_locked,updated_at").order("updated_at", { ascending: false }).limit(250)),
      bootstrap()
    ]);
    return { rows: data, bootstrap: core };
  }
  if (key === "attendance") {
    const [data, core] = await Promise.all([
      rows(supabase.from("attendance_records").select("id,student_id,class_id,subject_id,attendance_date,status,delay_minutes,note,recorded_by,created_at").order("attendance_date", { ascending: false }).limit(250)),
      bootstrap()
    ]);
    return { rows: data, bootstrap: core };
  }
  if (key === "exams") {
    const [data, core] = await Promise.all([
      rows(supabase.from("exams").select("id,title,description,class_id,subject_id,teacher_id,start_at,end_at,duration_minutes,max_score,published,show_result_after_submit,created_at").order("start_at", { ascending: false }).limit(100)),
      bootstrap()
    ]);
    return { rows: data, bootstrap: core };
  }
  if (key === "exam-session") {
    if (!args.attemptId) throw new Error("EXAM_ATTEMPT_MISSING");
    return { attempt: await rpc("get_exam_attempt", { p_attempt: args.attemptId }) };
  }
  if (key === "assignments") {
    const [data, core] = await Promise.all([
      rows(supabase.from("assignments").select("id,title,description,class_id,subject_id,teacher_id,due_at,created_at").order("due_at", { ascending: false }).limit(150)),
      bootstrap()
    ]);
    return { rows: data, bootstrap: core };
  }
  if (key === "timetable") {
    const [entries, periods, core] = await Promise.all([
      rows(supabase.from("timetable_entries").select("id,class_id,subject_id,teacher_id,weekday,period_id,academic_year").order("weekday")),
      rows(supabase.from("school_periods").select("id,title,period_order,start_time,end_time,active").order("period_order")),
      bootstrap()
    ]);
    return { entries, periods, bootstrap: core };
  }
  if (key === "calendar") {
    const from = new Date();
    const to = new Date(from.getTime() + 45 * 86400000);
    return { events: await rpc("get_school_calendar", { p_from: from.toISOString(), p_to: to.toISOString() }) };
  }
  if (key === "forms") {
    const [forms, fields] = await Promise.all([
      rows(supabase.from("forms").select("id,title,description,target_type,opens_at,closes_at,active,allow_multiple,created_at").order("created_at", { ascending: false }).limit(100)),
      rows(supabase.from("form_fields").select("id,form_id,field_type,label,placeholder,required,options,sort_order").order("sort_order"))
    ]);
    return { forms, fields };
  }
  if (key === "form-fill") {
    const [forms, fields] = await Promise.all([
      rows(supabase.from("forms").select("id,title,description,active,opens_at,closes_at,allow_multiple").eq("id", args.formId).limit(1)),
      rows(supabase.from("form_fields").select("id,form_id,field_type,label,placeholder,required,options,sort_order").eq("form_id", args.formId).order("sort_order"))
    ]);
    return { form: forms[0] || null, fields };
  }
  if (key === "polls") {
    const [polls, options] = await Promise.all([
      rows(supabase.from("polls").select("id,title,description,starts_at,ends_at,anonymous,show_results,created_at").order("starts_at", { ascending: false }).limit(100)),
      rows(supabase.from("poll_options").select("id,poll_id,option_text,sort_order").order("sort_order"))
    ]);
    return { polls, options };
  }
  if (key === "poll-results") return { result: await rpc("school_poll_results", { p_poll: args.pollId }) };
  if (key === "extracurricular") {
    const [classes, counts, core] = await Promise.all([
      rows(supabase.from("extracurricular_classes").select("id,title,description,category,teacher_id,capacity,location,starts_at,ends_at,registration_start,registration_end,active").order("starts_at")),
      rpc("extracurricular_counts"),
      bootstrap()
    ]);
    return { classes, counts: counts || {}, bootstrap: core };
  }
  if (key === "appointments") {
    const [slots, appointments] = await Promise.all([
      rows(supabase.from("appointment_slots").select("id,staff_id,date,start_time,end_time,location,capacity,active").order("date").order("start_time").limit(250)),
      rows(supabase.from("appointments").select("id,slot_id,requester_id,subject,description,status,created_at,approved_at").order("created_at", { ascending: false }).limit(150))
    ]);
    return { slots, appointments };
  }
  if (key === "reports") {
    const kind = args.kind || "attendance";
    const result = await rpc("school_report", { p_kind: kind, p_filters: args.filters || {}, p_offset: 0, p_limit: 200 });
    const alerts = await rpc("get_absence_alerts", { p_from: offsetDay(-30), p_to: today() }).catch(() => []);
    return { ...result, alerts, kind };
  }
  if (key === "search") {
    const query = String(args.query || "").trim();
    return { query, results: query ? await rpc("global_search", { p_query: query }) : [] };
  }
  if (key === "student-profile") return { profile: await rpc("get_student_profile", { p_student: args.studentId }) };
  if (key === "settings") {
    const settings = await rows(supabase.from("school_settings").select("school_name,report_cards_open,objections_open,passing_score,absence_alert_threshold,updated_at").eq("id", true).limit(1));
    return { settings: settings[0] || null };
  }
  if (key === "inbox") {
    const notifications = await rows(supabase.from("notifications").select("id,type,title,body,link,created_at,read_at").order("created_at", { ascending: false }).limit(50));
    return { notifications };
  }
  return {};
}

export async function runModuleAction(action, payload = {}) {
  const supabase = getSupabase();
  switch (action) {
    case "save-attendance":
      return rpc("sm_save_attendance", {
        p_class: payload.class_id, p_subject: payload.subject_id, p_date: payload.attendance_date,
        p_schedule: payload.schedule_entry_id || null,
        p_records: [{ student_id: payload.student_id, status: payload.status, delay_minutes: Number(payload.delay_minutes || 0), note: payload.note || "" }]
      });
    case "save-score":
      return rpc("sm_save_score", {
        p_student: payload.student_id, p_class: payload.class_id, p_subject: payload.subject_id,
        p_period: payload.period,
        p_continuous: payload.continuous_score === "" ? null : Number(payload.continuous_score),
        p_final: payload.final_score === "" ? null : Number(payload.final_score)
      });
    case "create-assignment": {
      const { data, error } = await supabase.from("assignments").insert({
        title: payload.title, description: payload.description || "", class_id: payload.class_id,
        subject_id: payload.subject_id, teacher_id: payload.teacher_id, due_at: payload.due_at
      }).select("id").single();
      if (error) throw error;
      return data;
    }
    case "create-calendar-event": {
      const { data, error } = await supabase.from("calendar_events").insert({
        title: payload.title, description: payload.description || "", event_type: payload.event_type || "other",
        start_at: payload.start_at, end_at: payload.end_at, all_day: Boolean(payload.all_day), target_type: "all"
      }).select("id").single();
      if (error) throw error;
      return data;
    }
    case "start-exam": return rpc("start_exam", { p_exam: payload.exam_id });
    case "save-exam-answer":
      return rpc("save_exam_answer", { p_attempt: payload.attempt_id, p_question: payload.question_id, p_option: payload.option_id || null, p_text: payload.answer_text || null });
    case "submit-exam": return rpc("submit_exam", { p_attempt: payload.attempt_id });
    case "toggle-exam":
      return rows(supabase.from("exams").update({ published: Boolean(payload.published) }).eq("id", payload.exam_id).select("id"));
    case "book-appointment":
      return rpc("book_appointment", { p_slot: payload.slot_id, p_subject: payload.subject, p_description: payload.description || "" });
    case "set-appointment-status":
      return rpc("set_appointment_status", { p_appointment: payload.appointment_id, p_status: payload.status });
    case "register-extracurricular": return rpc("register_extracurricular", { p_class: payload.class_id });
    case "vote-poll": return rpc("vote_school_poll", { p_poll: payload.poll_id, p_option: payload.option_id });
    case "submit-form": return rpc("submit_school_form", { p_form: payload.form_id, p_answers: payload.answers || {} });
    case "kh2-register-delay":
      return rpc("kh2_register_delays", { p_student_ids: [payload.student_id], p_dates: [payload.date_on], p_note: payload.note || "", p_excuse_reason: payload.excuse_reason || null });
    case "kh2-send-appeal":
      return rpc("kh2_act", { p_action: "send_appeal", p_data: { delay_id: payload.delay_id, reason: payload.reason } });
    case "kh2-review-appeal":
      return rpc("kh2_act", { p_action: "review_appeal", p_data: { appeal_id: payload.appeal_id, status: payload.status, response: payload.response } });
    case "kh2-mark-inbox": return rpc("kh2_inbox", { p_mark_read: false, p_item: payload.item_id });
    case "read-notification": return rpc("read_notifications", { p_id: payload.notification_id || null });
    default: throw new Error("UNKNOWN_MODULE_ACTION");
  }
}
