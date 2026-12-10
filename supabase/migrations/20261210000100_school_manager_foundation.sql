-- School Manager foundation.
-- Additive only: creates new sm_* objects; does not alter or copy legacy rows.
-- Do not apply to production until a restorable backup and staging regression exist.

begin;

do $preflight$
begin
  if exists (select 1 from pg_namespace where nspname = 'sm_private') then
    raise exception 'SM_SCHEMA_ALREADY_EXISTS: review before continuing';
  end if;
  if exists (
    select 1
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and left(c.relname, 3) = 'sm_'
      and c.relkind in ('r','v','m','S','f')
  ) then
    raise exception 'SM_OBJECT_NAME_COLLISION: review before continuing';
  end if;
  if to_regprocedure('public.sm_current_context()') is not null
     or to_regprocedure('public.sm_dashboard_summary()') is not null then
    raise exception 'SM_RPC_NAME_COLLISION: review before continuing';
  end if;
end
$preflight$;

create schema sm_private;
revoke all on schema sm_private from public, anon, authenticated;
grant usage on schema sm_private to service_role;

create table public.sm_account_links (
  source_auth_user_id uuid primary key references auth.users(id) on delete restrict,
  canonical_user_id uuid not null references auth.users(id) on delete restrict,
  source_systems text[] not null check (
    cardinality(source_systems) > 0
    and source_systems <@ array['system','kh2']::text[]
  ),
  verification_method text not null check (
    verification_method in ('dual_credentials_identifier_match','manager_review')
  ),
  verified_at timestamptz not null default clock_timestamp(),
  verified_by uuid references auth.users(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  check (source_auth_user_id <> canonical_user_id)
);

create index sm_account_links_canonical_idx
  on public.sm_account_links(canonical_user_id) where active;

create table public.sm_external_account_links (
  source_system text not null check (source_system = 'school_bells'),
  source_account_hash text not null check (source_account_hash ~ '^[0-9a-f]{64}$'),
  canonical_user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role = 'manager'),
  verification_method text not null check (verification_method in ('legacy_password_plus_manager_mfa','manager_review')),
  verified_at timestamptz not null default clock_timestamp(),
  verified_by uuid references auth.users(id) on delete restrict,
  active boolean not null default true,
  primary key (source_system, source_account_hash)
);

create index sm_external_account_links_user_idx
  on public.sm_external_account_links(canonical_user_id) where active;

create table public.sm_people (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  birth_date date,
  contact_phone text,
  photo_bucket text,
  photo_path text,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create table public.sm_person_sources (
  source_system text not null check (source_system in ('system','kh2','school_bells')),
  source_person_id text not null,
  person_id uuid not null references public.sm_people(id) on delete restrict,
  verification_method text not null check (
    verification_method in ('self_authenticated','dual_credentials_identifier_match','bale_otp','manager_review')
  ),
  verified_at timestamptz,
  verified_by uuid references auth.users(id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  primary key (source_system, source_person_id)
);

create index sm_person_sources_person_idx
  on public.sm_person_sources(person_id) where active;

create table public.sm_student_events (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.sm_people(id) on delete restrict,
  source_system text not null check (source_system in ('system','kh2','school_bells')),
  source_record_id text not null,
  event_kind text not null check (
    event_kind in (
      'instructional_attendance','school_gate_delay','teacher_ledger_attendance',
      'discipline','homework','exam','appointment','extracurricular'
    )
  ),
  event_date date not null,
  source_class_key text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  unique (source_system, source_record_id)
);

create index sm_student_events_person_date_idx
  on public.sm_student_events(person_id, event_date desc);

create table public.sm_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users(id) on delete restrict,
  notification_type text not null,
  title text not null,
  body text,
  source_system text not null check (source_system in ('system','kh2','school_bells','school_manager')),
  source_record_id text,
  dedup_key text unique,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz
);

create index sm_notifications_recipient_idx
  on public.sm_notifications(recipient_user_id, created_at desc);

create table public.sm_identity_link_requests (
  id uuid primary key default gen_random_uuid(),
  requester_auth_id uuid not null references auth.users(id) on delete restrict,
  target_source_system text not null check (target_source_system in ('system','kh2','school_bells')),
  target_identifier_hash text not null check (target_identifier_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reason_code text,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp()
);

create index sm_identity_link_requests_status_idx
  on public.sm_identity_link_requests(status, created_at desc);

create table public.sm_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete restrict,
  action text not null,
  entity_type text not null,
  entity_id text,
  source_system text,
  request_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default clock_timestamp()
);

create index sm_audit_events_actor_created_idx
  on public.sm_audit_events(actor_user_id, created_at desc);

create table public.sm_import_batches (
  id uuid primary key default gen_random_uuid(),
  source_system text not null check (source_system in ('system','kh2','school_bells','school_manager')),
  file_name text not null,
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending','validated','committed','failed','cancelled')),
  row_count integer not null default 0 check (row_count >= 0),
  accepted_count integer not null default 0 check (accepted_count >= 0),
  rejected_count integer not null default 0 check (rejected_count >= 0),
  created_by uuid references auth.users(id) on delete restrict,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz
);

create table public.sm_auth_attempts (
  identifier_hash text primary key check (identifier_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  blocked_until timestamptz,
  updated_at timestamptz not null default clock_timestamp()
);

do $rls$
declare
  t text;
begin
  foreach t in array array[
    'sm_account_links','sm_external_account_links','sm_people','sm_person_sources',
    'sm_student_events','sm_notifications','sm_identity_link_requests',
    'sm_audit_events','sm_import_batches','sm_auth_attempts'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end
$rls$;

create or replace function sm_private.normalize_identifier(p_value text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select regexp_replace(
    translate(
      coalesce(p_value,''),
      '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩',
      '01234567890123456789'
    ),
    '\s+',
    '',
    'g'
  )
$$;

create or replace function sm_private.canonical_user_id(p_actor uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select l.canonical_user_id
     from public.sm_account_links l
     where l.source_auth_user_id = p_actor and l.active),
    p_actor
  )
$$;

create or replace function sm_private.source_user_ids(p_actor uuid)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct x.id), array[p_actor]::uuid[])
  from (
    select p_actor as id
    union all
    select sm_private.canonical_user_id(p_actor)
    union all
    select l.source_auth_user_id
    from public.sm_account_links l
    where l.canonical_user_id = sm_private.canonical_user_id(p_actor)
      and l.active
  ) x
$$;

revoke all on function sm_private.normalize_identifier(text) from public, anon, authenticated;
revoke all on function sm_private.canonical_user_id(uuid) from public, anon, authenticated;
revoke all on function sm_private.source_user_ids(uuid) from public, anon, authenticated;

create or replace function public.sm_consume_auth_attempt(p_identifier_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.sm_auth_attempts%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_identifier_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_RATE_LIMIT_KEY';
  end if;

  insert into public.sm_auth_attempts(
    identifier_hash, window_started_at, attempt_count, blocked_until, updated_at
  ) values (p_identifier_hash, v_now, 1, null, v_now)
  on conflict (identifier_hash) do update
  set window_started_at = case
        when public.sm_auth_attempts.window_started_at <= v_now - interval '15 minutes'
        then v_now else public.sm_auth_attempts.window_started_at end,
      attempt_count = case
        when public.sm_auth_attempts.window_started_at <= v_now - interval '15 minutes'
        then 1 else public.sm_auth_attempts.attempt_count + 1 end,
      blocked_until = case
        when public.sm_auth_attempts.window_started_at <= v_now - interval '15 minutes'
        then null
        when public.sm_auth_attempts.attempt_count + 1 > 8
        then coalesce(public.sm_auth_attempts.blocked_until, v_now + interval '15 minutes')
        else public.sm_auth_attempts.blocked_until end,
      updated_at = v_now
  returning * into v;

  return v.attempt_count <= 8
     and (v.blocked_until is null or v.blocked_until <= v_now);
end
$$;

create or replace function public.sm_current_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_canonical uuid;
  v_ids uuid[];
  v_roles text[];
  v_sources text[];
  v_display_name text;
  v_must_change boolean := false;
  v_aal text := coalesce(auth.jwt()->>'aal','aal1');
begin
  if v_actor is null or auth.role() is distinct from 'authenticated' then
    raise exception 'AUTH_REQUIRED';
  end if;

  if not exists (
    select 1 from auth.users u
    where u.id = v_actor
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= clock_timestamp())
  ) then
    raise exception 'ACCOUNT_DISABLED';
  end if;

  v_canonical := sm_private.canonical_user_id(v_actor);
  v_ids := sm_private.source_user_ids(v_actor);

  select array_agg(distinct r.role order by r.role)
  into v_roles
  from (
    select case p.role::text
      when 'manager' then 'manager'
      when 'teacher' then 'teacher'
      when 'student' then 'student'
      else null end as role
    from public.profiles p
    where p.id = any(v_ids) and p.active

    union all

    select case k.role
      when 'admin' then 'manager'
      when 'deputy' then 'deputy'
      when 'teacher' then 'teacher'
      when 'student' then 'student'
      when 'gate' then case when k.gate_revoked_at is null then 'gate_representative' else null end
      else null end as role
    from public.kh2_people k
    where k.id = any(v_ids)

    union all

    select 'gate_representative'::text
    from public.kh2_people k
    where k.id = any(v_ids)
      and k.gate_assigned_at is not null
      and k.gate_revoked_at is null

    union all

    select 'class_representative'::text
    from public.class_representatives cr
    where cr.student_id = any(v_ids)
  ) r
  where r.role is not null;

  if coalesce(cardinality(v_roles),0) = 0 then
    raise exception 'ACCOUNT_NOT_LINKED';
  end if;

  select
    coalesce((select p.must_change_password from public.profiles p where p.id = v_actor), false)
    or exists (
      select 1
      from public.kh2_people k
      join auth.users u on u.id = k.id
      where k.id = v_actor
        and u.encrypted_password <> ''
        and u.encrypted_password = extensions.crypt(k.username, u.encrypted_password)
    )
  into v_must_change;

  if 'manager' = any(v_roles) then
    if v_aal is distinct from 'aal2'
       or not exists (
         select 1
         from auth.sessions s
         where s.id = nullif(auth.jwt()->>'session_id','')::uuid
           and s.user_id = v_actor
           and s.aal = 'aal2'
           and s.not_after > clock_timestamp()
       ) then
      raise exception 'MFA_REQUIRED';
    end if;
  end if;

  select coalesce(
    (select p.full_name from public.profiles p
     where p.id = any(v_ids) and p.active
     order by (p.id = v_canonical) desc limit 1),
    (select k.full_name from public.kh2_people k
     where k.id = any(v_ids)
     order by (k.id = v_canonical) desc limit 1),
    'کاربر'
  ) into v_display_name;

  select coalesce(array_agg(distinct s.source_system order by s.source_system), '{}'::text[])
  into v_sources
  from (
    select 'system'::text as source_system
    from public.profiles p where p.id = any(v_ids) and p.active
    union all
    select 'kh2'::text
    from public.kh2_people k where k.id = any(v_ids)
    union all
    select 'school_bells'::text
    from public.sm_external_account_links e
    where e.canonical_user_id = v_canonical and e.active
  ) s;

  return jsonb_build_object(
    'user_id', v_canonical,
    'display_name', v_display_name,
    'roles', coalesce(to_jsonb(v_roles), '[]'::jsonb),
    'source_systems', to_jsonb(v_sources),
    'must_change_password', v_must_change,
    'mfa_level', v_aal,
    'is_manager', 'manager' = any(v_roles)
  );
end
$$;

create or replace function public.sm_dashboard_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_context jsonb;
  v_roles text[];
  v_ids uuid[];
  v_today date;
  v_scope text;
begin
  v_context := public.sm_current_context();

  if coalesce((v_context->>'must_change_password')::boolean, false) then
    raise exception 'PASSWORD_CHANGE_REQUIRED';
  end if;

  select array_agg(value)
  into v_roles
  from jsonb_array_elements_text(v_context->'roles') as t(value);

  v_ids := sm_private.source_user_ids(auth.uid());
  v_today := (clock_timestamp() at time zone 'Asia/Tehran')::date;

  if 'manager' = any(v_roles) or 'deputy' = any(v_roles) then
    v_scope := case when 'manager' = any(v_roles) then 'manager' else 'deputy' end;

    return jsonb_build_object(
      'scope', v_scope,
      'school_date', v_today,
      'time_zone', 'Asia/Tehran',
      'educational', jsonb_build_object(
        'students', (select count(*) from public.profiles p where p.role::text = 'student' and p.active),
        'teachers', (select count(*) from public.profiles p where p.role::text = 'teacher' and p.active),
        'classes', (select count(*) from public.classes),
        'scores', (select count(*) from public.scores),
        'attendance_today', (select count(*) from public.attendance_records a where a.attendance_date = v_today),
        'absent_today', (select count(*) from public.attendance_records a where a.attendance_date = v_today and a.status in ('absent','excused','unexcused')),
        'late_today', (select count(*) from public.attendance_records a where a.attendance_date = v_today and a.status = 'late')
      ),
      'executive', jsonb_build_object(
        'students', (select count(*) from public.kh2_people k where k.role = 'student'),
        'staff', (select count(*) from public.kh2_people k where k.role in ('admin','deputy','teacher','gate')),
        'delays_today', (select count(*) from public.kh2_delays d where d.date_on = v_today and d.cancelled_at is null),
        'pending_appeals', (select count(*) from public.kh2_appeals a where a.status = 'pending')
      ),
      'bells', jsonb_build_object(
        'students', (select coalesce(jsonb_array_length(s.data->'students'),0) from public.sb2_state s where s.id = 1),
        'homework', (select coalesce(jsonb_array_length(s.data->'homework'),0) from public.sb2_state s where s.id = 1),
        'destinations', (select coalesce(jsonb_array_length(s.data->'destinations'),0) from public.sb2_state s where s.id = 1),
        'queue_pending', (select count(*) from public.sb2_jobs j where j.status = 'pending'),
        'queue_processing', (select count(*) from public.sb2_jobs j where j.status = 'processing'),
        'queue_sent', (select count(*) from public.sb2_jobs j where j.status = 'sent'),
        'queue_failed', (select count(*) from public.sb2_jobs j where j.status = 'failed'),
        'queue_cancelled', (select count(*) from public.sb2_jobs j where j.status = 'cancelled')
      ),
      'identity', jsonb_build_object(
        'linked_accounts', (select count(*) from public.sm_account_links l where l.active),
        'pending_link_requests', (select count(*) from public.sm_identity_link_requests r where r.status = 'pending'),
        'mapped_people', (select count(distinct s.person_id) from public.sm_person_sources s where s.active)
      )
    );
  end if;

  v_scope := case
    when 'teacher' = any(v_roles) then 'teacher'
    when 'student' = any(v_roles) then 'student'
    when 'gate_representative' = any(v_roles) then 'gate_representative'
    when 'class_representative' = any(v_roles) then 'class_representative'
    else 'limited'
  end;

  return jsonb_build_object(
    'scope', v_scope,
    'school_date', v_today,
    'time_zone', 'Asia/Tehran',
    'education', jsonb_build_object(
      'assigned_classes', (select count(*) from public.teacher_assignments t where t.teacher_id = any(v_ids)),
      'scores', (select count(*) from public.scores s where s.student_id = any(v_ids)),
      'attendance', (select count(*) from public.attendance_records a where a.student_id = any(v_ids))
    ),
    'executive', jsonb_build_object(
      'delays', (select count(*) from public.kh2_delays d where d.student_id = any(v_ids) and d.cancelled_at is null),
      'recorded_delays', (select count(*) from public.kh2_delays d where d.recorder_id = any(v_ids) and d.cancelled_at is null),
      'pending_appeals', (
        select count(*) from public.kh2_appeals a
        join public.kh2_delays d on d.id = a.delay_id
        where d.student_id = any(v_ids) and a.status = 'pending'
      )
    ),
    'representative', jsonb_build_object(
      'classes', (select count(*) from public.class_representatives cr where cr.student_id = any(v_ids))
    )
  );
end
$$;

create or replace function public.sm_link_auth_account(
  p_source_auth_user_id uuid,
  p_canonical_user_id uuid,
  p_source_system text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_canonical uuid;
  v_ids uuid[];
  v_primary_identifier text;
  v_secondary_identifier text;
  v_secondary_name text;
  v_primary_name text;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_source_system not in ('system','kh2') or p_source_auth_user_id is null or p_canonical_user_id is null then
    raise exception 'INVALID_LINK_REQUEST';
  end if;

  v_canonical := sm_private.canonical_user_id(p_canonical_user_id);
  if p_source_auth_user_id = v_canonical then
    raise exception 'SAME_ACCOUNT';
  end if;

  if not exists (
    select 1 from auth.users u
    where u.id = p_source_auth_user_id
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= clock_timestamp())
  ) then
    raise exception 'SOURCE_ACCOUNT_DISABLED';
  end if;

  if p_source_system = 'system' then
    select sm_private.normalize_identifier(p.national_id), p.full_name
    into v_secondary_identifier, v_secondary_name
    from public.profiles p
    where p.id = p_source_auth_user_id and p.active;
    if not found then raise exception 'SOURCE_ACCOUNT_NOT_FOUND'; end if;
    if exists (select 1 from public.profiles p where p.id = p_source_auth_user_id and p.must_change_password) then
      raise exception 'ACCOUNT_PASSWORD_CHANGE_REQUIRED';
    end if;
  else
    select sm_private.normalize_identifier(k.username), k.full_name
    into v_secondary_identifier, v_secondary_name
    from public.kh2_people k
    where k.id = p_source_auth_user_id;
    if not found then raise exception 'SOURCE_ACCOUNT_NOT_FOUND'; end if;
    if exists (
      select 1 from public.kh2_people k
      join auth.users u on u.id = k.id
      where k.id = p_source_auth_user_id
        and u.encrypted_password <> ''
        and u.encrypted_password = extensions.crypt(k.username, u.encrypted_password)
    ) then
      raise exception 'ACCOUNT_PASSWORD_CHANGE_REQUIRED';
    end if;
  end if;

  v_ids := sm_private.source_user_ids(v_canonical);

  select coalesce(
    (select sm_private.normalize_identifier(p.national_id)
     from public.profiles p where p.id = any(v_ids) and p.active
     order by (p.id = v_canonical) desc limit 1),
    (select sm_private.normalize_identifier(k.username)
     from public.kh2_people k where k.id = any(v_ids)
     order by (k.id = v_canonical) desc limit 1)
  ) into v_primary_identifier;

  if v_primary_identifier is null
     or v_secondary_identifier is null
     or v_primary_identifier <> v_secondary_identifier then
    raise exception 'IDENTITY_REVIEW_REQUIRED';
  end if;

  insert into public.sm_account_links(
    source_auth_user_id, canonical_user_id, source_systems,
    verification_method, verified_at, verified_by, active
  ) values (
    p_source_auth_user_id, v_canonical, array[p_source_system],
    'dual_credentials_identifier_match', clock_timestamp(), v_canonical, true
  )
  on conflict (source_auth_user_id) do update
    set canonical_user_id = excluded.canonical_user_id,
        source_systems = (
          select array_agg(distinct s)
          from unnest(public.sm_account_links.source_systems || excluded.source_systems) as t(s)
        ),
        verification_method = excluded.verification_method,
        verified_at = clock_timestamp(),
        verified_by = v_canonical,
        active = true
    where public.sm_account_links.canonical_user_id = excluded.canonical_user_id;

  if not exists (
    select 1 from public.sm_account_links l
    where l.source_auth_user_id = p_source_auth_user_id
      and l.canonical_user_id = v_canonical
      and l.active
  ) then
    raise exception 'ACCOUNT_ALREADY_LINKED';
  end if;

  v_ids := sm_private.source_user_ids(p_source_auth_user_id);

  select coalesce(
    (select p.full_name from public.profiles p where p.id = any(v_ids) and p.active
     order by (p.id = v_canonical) desc limit 1),
    (select k.full_name from public.kh2_people k where k.id = any(v_ids)
     order by (k.id = v_canonical) desc limit 1),
    v_secondary_name
  ) into v_primary_name;

  insert into public.sm_people(id, full_name)
  values (v_canonical, coalesce(v_primary_name, v_secondary_name))
  on conflict (id) do nothing;

  insert into public.sm_person_sources(
    source_system, source_person_id, person_id, verification_method, verified_at, verified_by
  )
  select 'system', p.id::text, v_canonical,
         case when p.id = v_canonical then 'self_authenticated' else 'dual_credentials_identifier_match' end,
         clock_timestamp(), v_canonical
  from public.profiles p
  where p.id = any(v_ids) and p.active
  on conflict (source_system, source_person_id) do nothing;

  insert into public.sm_person_sources(
    source_system, source_person_id, person_id, verification_method, verified_at, verified_by
  )
  select 'kh2', k.id::text, v_canonical,
         case when k.id = v_canonical then 'self_authenticated' else 'dual_credentials_identifier_match' end,
         clock_timestamp(), v_canonical
  from public.kh2_people k
  where k.id = any(v_ids)
  on conflict (source_system, source_person_id) do nothing;

  if exists (
    select 1 from public.sm_person_sources s
    where s.person_id <> v_canonical
      and (
        (s.source_system = 'system' and s.source_person_id in (select p.id::text from public.profiles p where p.id = any(v_ids)))
        or
        (s.source_system = 'kh2' and s.source_person_id in (select k.id::text from public.kh2_people k where k.id = any(v_ids)))
      )
  ) then
    raise exception 'PERSON_SOURCE_CONFLICT';
  end if;

  insert into public.sm_audit_events(
    actor_user_id, action, entity_type, entity_id, source_system, after_data
  ) values (
    v_canonical, 'IDENTITY_ACCOUNT_LINKED', 'auth_account',
    p_source_auth_user_id::text, p_source_system,
    jsonb_build_object('verification_method','dual_credentials_identifier_match')
  );
end
$$;

create or replace function public.sm_link_external_account(
  p_source_system text,
  p_source_account_hash text,
  p_canonical_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED';
  end if;
  if p_source_system is distinct from 'school_bells'
     or p_role is distinct from 'manager'
     or p_source_account_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_EXTERNAL_LINK';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_canonical_user_id
      and p.role::text = 'manager'
      and p.active
      and not p.must_change_password
  ) then
    raise exception 'MANAGER_REQUIRED';
  end if;

  insert into public.sm_external_account_links(
    source_system, source_account_hash, canonical_user_id, role,
    verification_method, verified_at, verified_by, active
  ) values (
    p_source_system, p_source_account_hash, p_canonical_user_id, p_role,
    'legacy_password_plus_manager_mfa', clock_timestamp(), p_canonical_user_id, true
  )
  on conflict (source_system, source_account_hash) do update
    set canonical_user_id = excluded.canonical_user_id,
        role = excluded.role,
        verification_method = excluded.verification_method,
        verified_at = clock_timestamp(),
        verified_by = excluded.verified_by,
        active = true
    where public.sm_external_account_links.canonical_user_id = excluded.canonical_user_id;

  if not exists (
    select 1 from public.sm_external_account_links e
    where e.source_system = p_source_system
      and e.source_account_hash = p_source_account_hash
      and e.canonical_user_id = p_canonical_user_id
      and e.active
  ) then
    raise exception 'EXTERNAL_ACCOUNT_ALREADY_LINKED';
  end if;

  insert into public.sm_audit_events(
    actor_user_id, action, entity_type, entity_id, source_system, after_data
  ) values (
    p_canonical_user_id, 'EXTERNAL_ACCOUNT_LINKED', 'school_bells_admin',
    p_source_account_hash, p_source_system,
    jsonb_build_object('verification_method','legacy_password_plus_manager_mfa')
  );
end
$$;

revoke all on function public.sm_consume_auth_attempt(text) from public, anon, authenticated;
grant execute on function public.sm_consume_auth_attempt(text) to service_role;

revoke all on function public.sm_link_auth_account(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.sm_link_auth_account(uuid,uuid,text) to service_role;

revoke all on function public.sm_link_external_account(text,text,uuid,text) from public, anon, authenticated;
grant execute on function public.sm_link_external_account(text,text,uuid,text) to service_role;

revoke all on function public.sm_current_context() from public, anon;
grant execute on function public.sm_current_context() to authenticated;

revoke all on function public.sm_dashboard_summary() from public, anon;
grant execute on function public.sm_dashboard_summary() to authenticated;

notify pgrst, 'reload schema';
commit;
