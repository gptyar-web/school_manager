-- Guard score and attendance writes against cross-class student IDs.
-- This migration is additive: legacy RPCs remain intact and are wrapped by stricter checks.

create or replace function public.sm_save_score(
  p_student uuid,
  p_class uuid,
  p_subject uuid,
  p_period text,
  p_continuous numeric,
  p_final numeric
)
returns public.scores
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  perform public.require_account_ready();

  if not (public.is_manager() or public.teacher_has_access(p_class, p_subject)) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.class_students cs
    where cs.class_id = p_class
      and cs.student_id = p_student
  ) then
    raise exception 'STUDENT_NOT_IN_CLASS' using errcode = '42501';
  end if;

  return public.save_score(
    p_student, p_class, p_subject, p_period, p_continuous, p_final
  );
end;
$function$;

create or replace function public.sm_save_attendance(
  p_class uuid,
  p_subject uuid,
  p_date date,
  p_records jsonb,
  p_schedule uuid default null
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_record jsonb;
  v_student uuid;
begin
  perform public.require_account_ready();

  if not public.can_manage_class(p_class, p_subject) then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;

  if jsonb_typeof(p_records) <> 'array'
     or jsonb_array_length(p_records) not between 1 and 500 then
    raise exception 'INVALID_DATA';
  end if;

  if (
    select count(distinct value->>'student_id')
    from jsonb_array_elements(p_records)
  ) <> jsonb_array_length(p_records) then
    raise exception 'INVALID_DATA';
  end if;

  if p_schedule is not null and not exists (
    select 1 from public.timetable_entries te
    where te.id = p_schedule and te.class_id = p_class and te.subject_id = p_subject
  ) then
    raise exception 'INVALID_SCHEDULE';
  end if;

  for v_record in select value from jsonb_array_elements(p_records)
  loop
    v_student := (v_record->>'student_id')::uuid;
    if not exists (
      select 1
      from public.class_students cs
      where cs.class_id = p_class
        and cs.student_id = v_student
    ) then
      raise exception 'STUDENT_NOT_IN_CLASS' using errcode = '42501';
    end if;
  end loop;

  return public.save_attendance(p_class, p_subject, p_date, p_records, p_schedule);
end;
$function$;

revoke all on function public.sm_save_score(uuid, uuid, uuid, text, numeric, numeric) from public, anon;
revoke all on function public.sm_save_attendance(uuid, uuid, date, jsonb, uuid) from public, anon;
grant execute on function public.sm_save_score(uuid, uuid, uuid, text, numeric, numeric) to authenticated;
grant execute on function public.sm_save_attendance(uuid, uuid, date, jsonb, uuid) to authenticated;

comment on function public.sm_save_score(uuid, uuid, uuid, text, numeric, numeric)
  is 'School Manager guarded score write; verifies the student is enrolled in the selected class.';
comment on function public.sm_save_attendance(uuid, uuid, date, jsonb, uuid)
  is 'School Manager guarded attendance write; verifies every student is enrolled in the selected class.';
