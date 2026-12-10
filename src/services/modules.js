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
    const [record, overview] = await Promise.all([
      rpc("kh2_student_record", { p_student: args.studentId }),
      kh2Overview()
    ]);
    const student = (Array.isArray(overview?.students) ? overview.students : []).find(item => item.id === args.studentId) || null;
    return { record, student };
  }
  return { overview: await kh2Overview() };
}

export async function loadModuleData(key, context, args = {}) {
  const source = context?.profile?.source_system || "system";
  if (key === "access-review") return { pendingRoles: await rpc("sm_list_pending_roles") };
  if (key === "bale-link") return { ready: true };
  if (key.endsWith("-kh2")) {
    const kh2Key = key.slice(0, -4);
    const overview = await kh2Overview();
    return loadKh2Module(kh2Key, { ...args, role: overview?.me?.role });
  }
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

  if (key === "access-review") return { pendingRoles: await rpc("sm_list_pending_roles") };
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
    const [data, core, questionBank] = await Promise.all([
      rows(supabase.from("exams").select("id,title,description,class_id,subject_id,teacher_id,start_at,end_at,duration_minutes,max_score,published,show_result_after_submit,created_at").order("start_at", { ascending: false }).limit(100)),
      bootstrap(),
      rows(supabase.from("question_bank").select("id,teacher_id,subject_id,question_type,question_text,default_score").order("created_at", { ascending: false }).limit(500))
    ]);
    return { rows: data, bootstrap: core, questionBank };
  }
  if (key === "exam-session") {
    if (!args.attemptId) throw new Error("EXAM_ATTEMPT_MISSING");
    return { attempt: await rpc("get_exam_attempt", { p_attempt: args.attemptId }) };
  }
  if (key === "assignments") {
    const [data, core, submissions] = await Promise.all([
      rows(supabase.from("assignments").select("id,title,description,class_id,subject_id,teacher_id,due_at,created_at").order("due_at", { ascending: false }).limit(150)),
      bootstrap(),
      rows(supabase.from("assignment_submissions").select("id,assignment_id,student_id,file_path,original_name,status,score,feedback,attempt,submitted_at,reviewed_at").order("submitted_at", { ascending: false }).limit(250))
    ]);
    return { rows: data, bootstrap: core, submissions };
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
    const [classes, counts, core, enrollments] = await Promise.all([
      rows(supabase.from("extracurricular_classes").select("id,title,description,category,teacher_id,capacity,location,starts_at,ends_at,registration_start,registration_end,active").order("starts_at")),
      rpc("extracurricular_counts"),
      bootstrap(),
      rows(supabase.from("extracurricular_enrollments").select("id,class_id,student_id,status,registered_at").order("registered_at", { ascending: false }).limit(250))
    ]);
    return { classes, counts: counts || {}, bootstrap: core, enrollments };
  }
  if (key === "behavior") {
    const [events, categories, core] = await Promise.all([
      rows(supabase.from("behavior_events").select("id,student_id,class_id,subject_id,event_date,category,event_type,title,description,points,recorded_by,created_at").order("event_date", { ascending: false }).limit(250)),
      rows(supabase.from("behavior_categories").select("id,title,event_type,default_points,active").order("title")),
      bootstrap()
    ]);
    return { events, categories, bootstrap: core };
  }
  if (key === "question-bank") {
    const [questions, core] = await Promise.all([
      rows(supabase.from("question_bank").select("id,teacher_id,subject_id,question_type,question_text,default_score,created_at").order("created_at", { ascending: false }).limit(500)),
      bootstrap()
    ]);
    return { questions, bootstrap: core };
  }
  if (key === "appointments") {
    const [slots, appointments, core] = await Promise.all([
      rows(supabase.from("appointment_slots").select("id,staff_id,date,start_time,end_time,location,capacity,active").order("date").order("start_time").limit(250)),
      rows(supabase.from("appointments").select("id,slot_id,requester_id,subject,description,status,created_at,approved_at").order("created_at", { ascending: false }).limit(150)),
      bootstrap()
    ]);
    return { slots, appointments, bootstrap: core };
  }
  if (key === "reports") {
    const kind = args.kind || "attendance";
    const [result, alerts, core] = await Promise.all([
      rpc("school_report", { p_kind: kind, p_filters: args.filters || {}, p_offset: 0, p_limit: 200 }),
      rpc("get_absence_alerts", { p_from: offsetDay(-30), p_to: today() }).catch(() => []),
      bootstrap()
    ]);
    return { ...result, alerts, kind, bootstrap: core };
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
    case "create-exam": return rpc("create_school_exam", { p_exam: payload.exam, p_questions: payload.questions });
    case "create-form": return rpc("create_school_form", { p_form: payload.form, p_fields: payload.fields });
    case "toggle-form":
      return rows(supabase.from("forms").update({ active: Boolean(payload.active) }).eq("id", payload.form_id).select("id"));
    case "create-poll": return rpc("create_school_poll", { p_poll: payload.poll, p_options: payload.options });
    case "toggle-poll-results":
      return rows(supabase.from("polls").update({ show_results: Boolean(payload.show_results) }).eq("id", payload.poll_id).select("id"));
    case "create-appointment-slot": {
      const { data, error } = await supabase.from("appointment_slots").insert({
        staff_id: payload.staff_id, date: payload.date, start_time: payload.start_time,
        end_time: payload.end_time, location: payload.location || null, capacity: Number(payload.capacity || 1)
      }).select("id").single();
      if (error) throw error;
      return data;
    }
    case "create-extra-class": {
      const { data, error } = await supabase.from("extracurricular_classes").insert(payload).select("id").single();
      if (error) throw error;
      return data;
    }
    case "create-behavior-event":
      return rpc("sm_record_behavior_event", {
        p_student: payload.student_id, p_class: payload.class_id, p_subject: payload.subject_id || null,
        p_event_date: payload.event_date, p_category: payload.category_id, p_title: payload.title,
        p_description: payload.description || "", p_points: Number(payload.points)
      });
    case "create-behavior-category": {
      const { data, error } = await supabase.from("behavior_categories").insert(payload).select("id").single();
      if (error) throw error;
      return data;
    }
    case "save-bank-question": return rpc("save_bank_question", { p_question: payload.question, p_options: payload.options || [] });
    case "submit-assignment": {
      const file = payload.file;
      if (!file || !payload.user_id) throw new Error("INVALID_DATA");
      if (file.size > 20 * 1024 * 1024) throw new Error("FILE_TOO_LARGE");
      const safeName = String(file.name || "assignment").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120) || "assignment";
      const path = payload.user_id + "/" + payload.assignment_id + "/" + Date.now() + "-" + safeName;
      const { error: uploadError } = await supabase.storage.from("assignment-files").upload(path, file, {
        upsert: false, contentType: file.type || "application/octet-stream"
      });
      if (uploadError) throw uploadError;
      try {
        return await rpc("submit_assignment", { p_assignment: payload.assignment_id, p_file_path: path, p_original_name: file.name || safeName });
      } catch (error) {
        await supabase.storage.from("assignment-files").remove([path]).catch(() => {});
        throw error;
      }
    }
    case "review-assignment-submission":
      return rpc("review_assignment_submission", {
        p_submission: payload.submission_id, p_status: payload.status,
        p_score: payload.status === "graded" ? Number(payload.score) : null,
        p_feedback: payload.feedback || null
      });
    case "signed-assignment-file": {
      const { data, error } = await supabase.storage.from("assignment-files").createSignedUrl(payload.file_path, 90);
      if (error) throw error;
      return data.signedUrl;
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
    case "kh2-mark-inbox": return rpc("kh2_inbox", { p_mark_read: !payload.item_id, p_item: payload.item_id || null });
    case "review-role": return rpc("sm_review_role", {
      p_user: payload.user_id, p_source_system: payload.source_system, p_role_key: payload.role_key,
      p_decision: payload.decision, p_reason: payload.reason || null
    });
    case "link-bale-account": {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData?.session?.access_token) throw new Error("SESSION_REQUIRED");
      const { data, error } = await supabase.functions.invoke("school-bells-v2", {
        body: {
          path: "/bale/link-account",
          method: "POST",
          data: {
            app: payload.app,
            code: String(payload.code || "").trim().toLowerCase(),
            confirm: true,
            access_token: sessionData.session.access_token
          }
        }
      });
      if (error) throw error;
      if (data?.error || data?.ok === false) throw new Error(data.error || "BALE_LINK_FAILED");
      return data;
    }
    case "read-notification": return rpc("read_notifications", { p_id: payload.notification_id || null });
    default: throw new Error("UNKNOWN_MODULE_ACTION");
  }
}
