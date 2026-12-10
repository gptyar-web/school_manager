-- School Manager identity foundation.
-- Additive only. This migration is not applied to the production project by this repository commit.
-- Existing System, KH2 and School Bells records remain untouched.

begin;

create schema if not exists sm_private;
revoke all on schema sm_private from public, anon, authenticated;
grant usage on schema sm_private to service_role;

create table if not exists sm_private.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  role_key text not null check (role_key in (
    'manager', 'deputy', 'teacher', 'student',
    'gate_representative', 'class_representative'
  )),
  scope_type text not null default 'school' check (scope_type in ('school', 'class', 'subject')),
  scope_id uuid,
  source_system text not null check (source_system in ('system', 'kh2', 'school_bells', 'school_manager')),
  source_ref text not null,
  status text not null default 'active' check (status in ('active', 'pending', 'revoked')),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  reason text,
  created_at timestamptz not null default now(),
  constraint sm_user_roles_scope_check check (
    (scope_type = 'school' and scope_id is null) or
    (scope_type <> 'school' and scope_id is not null)
  ),
  constraint sm_user_roles_source_unique unique (source_system, source_ref, role_key)
);

create index if not exists sm_user_roles_user_active_idx
  on sm_private.user_roles(user_id, role_key) where status = 'active' and revoked_at is null;
create index if not exists sm_user_roles_scope_idx
  on sm_private.user_roles(scope_type, scope_id) where status = 'active' and revoked_at is null;

create table if not exists sm_private.identity_links (
  id uuid primary key default gen_random_uuid(),
  source_system text not null check (source_system in ('system', 'kh2', 'school_bells', 'school_manager')),
  source_account_id uuid not null,
  canonical_user_id uuid not null references auth.users(id) on delete restrict,
  link_status text not null default 'pending' check (link_status in ('pending', 'verified', 'rejected', 'revoked')),
  verification_method text not null,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  reason text
);

create unique index if not exists sm_identity_links_active_source_uq
  on sm_private.identity_links(source_system, source_account_id)
  where link_status in ('pending', 'verified');
create index if not exists sm_identity_links_canonical_idx
  on sm_private.identity_links(canonical_user_id, link_status);

create table if not exists sm_private.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  source_system text,
  reason text,
  before_data jsonb,
  after_data jsonb,
  request_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists sm_audit_events_entity_idx
  on sm_private.audit_events(entity_type, entity_id, created_at desc);
create index if not exists sm_audit_events_actor_idx
  on sm_private.audit_events(actor_id, created_at desc);

alter table sm_private.user_roles enable row level security;
alter table sm_private.identity_links enable row level security;
alter table sm_private.audit_events enable row level security;

revoke all on all tables in schema sm_private from public, anon, authenticated;
grant all on all tables in schema sm_private to service_role;
revoke all on all sequences in schema sm_private from public, anon, authenticated;
grant all on all sequences in schema sm_private to service_role;
revoke all on all functions in schema sm_private from public, anon, authenticated;

create or replace function sm_private.capabilities_for_role(p_role text)
returns jsonb
language sql
immutable
set search_path = pg_catalog
as $function$
  select case p_role
    when 'manager' then jsonb_build_array('*')
    when 'deputy' then jsonb_build_array(
      'dashboard:read', 'students:read', 'delays:manage',
      'attendance:manage', 'reports:read', 'announcements:manage', 'requests:manage'
    )
    when 'teacher' then jsonb_build_array(
      'dashboard:read', 'classes:read', 'students:read:assigned',
      'grades:write', 'attendance:write', 'assignments:manage',
      'exams:manage', 'ledger:manage', 'notifications:send:assigned'
    )
    when 'student' then jsonb_build_array(
      'dashboard:read', 'profile:read:self', 'grades:read:self',
      'attendance:read:self', 'assignments:submit', 'exams:take',
      'appeals:create', 'requests:create'
    )
    when 'gate_representative' then jsonb_build_array(
      'dashboard:read', 'delays:create:others', 'delays:read:own', 'appeals:review:limited'
    )
    when 'class_representative' then jsonb_build_array(
      'dashboard:read', 'class:read', 'groups:manage'
    )
    else '[]'::jsonb
  end
$function$;

create or replace function sm_private.role_has_capability(p_role text, p_capability text)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $function$
  select case p_role
    when 'manager' then true
    when 'deputy' then p_capability = any(array[
      'dashboard:read', 'students:read', 'delays:manage',
      'attendance:manage', 'reports:read', 'announcements:manage', 'requests:manage'
    ])
    when 'teacher' then p_capability = any(array[
      'dashboard:read', 'classes:read', 'students:read:assigned',
      'grades:write', 'attendance:write', 'assignments:manage',
      'exams:manage', 'ledger:manage', 'notifications:send:assigned'
    ])
    when 'student' then p_capability = any(array[
      'dashboard:read', 'profile:read:self', 'grades:read:self',
      'attendance:read:self', 'assignments:submit', 'exams:take',
      'appeals:create', 'requests:create'
    ])
    when 'gate_representative' then p_capability = any(array[
      'dashboard:read', 'delays:create:others', 'delays:read:own', 'appeals:review:limited'
    ])
    when 'class_representative' then p_capability = any(array[
      'dashboard:read', 'class:read', 'groups:manage'
    ])
    else false
  end
$function$;

revoke all on function sm_private.capabilities_for_role(text) from public, anon, authenticated;
revoke all on function sm_private.role_has_capability(text, text) from public, anon, authenticated;

-- Import source roles by exact Auth UUID only. No name, class, national-ID or phone matching is performed.
insert into sm_private.user_roles (
  user_id, role_key, scope_type, scope_id, source_system, source_ref, status, granted_at
)
select p.id, p.role::text, 'school', null, 'system', 'profiles:' || p.id::text, 'active', p.created_at
from public.profiles p
join auth.users u on u.id = p.id
where p.role::text in ('manager', 'teacher', 'student')
on conflict (source_system, source_ref, role_key) do nothing;

insert into sm_private.user_roles (
  user_id, role_key, scope_type, scope_id, source_system, source_ref, status, granted_at, reason
)
select
  k.id,
  case k.role
    when 'admin' then 'manager'
    when 'deputy' then 'deputy'
    when 'teacher' then 'teacher'
    when 'student' then 'student'
  end,
  'school',
  null,
  'kh2',
  'kh2_people:' || k.id::text,
  case when k.role = 'admin' then 'pending' else 'active' end,
  k.created_at,
  case when k.role = 'admin' then 'Needs explicit manager approval before any manager capability is granted.' else null end
from public.kh2_people k
join auth.users u on u.id = k.id
where k.role in ('admin', 'deputy', 'teacher', 'student')
on conflict (source_system, source_ref, role_key) do nothing;

-- The staff directory can assign deputy as an additional role to a teacher account.
insert into sm_private.user_roles (
  user_id, role_key, scope_type, scope_id, source_system, source_ref, status, granted_at, reason
)
select
  sp.staff_id, 'deputy', 'school', null, 'kh2',
  'kh2_staff_profiles:deputy:' || sp.staff_id::text,
  'active', now(), 'Imported from the existing deputy flag in kh2_staff_profiles.'
from public.kh2_staff_profiles sp
join public.kh2_people k on k.id = sp.staff_id
join auth.users u on u.id = sp.staff_id
where sp.deputy is true
  and k.role <> 'admin'
  and not exists (
    select 1 from sm_private.user_roles r
    where r.user_id = sp.staff_id and r.role_key = 'deputy'
      and r.status = 'active' and r.revoked_at is null
  )
on conflict (source_system, source_ref, role_key) do nothing;

insert into sm_private.user_roles (
  user_id, role_key, scope_type, scope_id, source_system, source_ref, status, granted_at
)
select
  k.id, 'gate_representative', 'school', null, 'kh2',
  'kh2_gate:' || k.id::text, 'active', k.gate_assigned_at
from public.kh2_people k
join auth.users u on u.id = k.id
where k.gate_assigned_at is not null and k.gate_revoked_at is null
on conflict (source_system, source_ref, role_key) do nothing;

insert into sm_private.user_roles (
  user_id, role_key, scope_type, scope_id, source_system, source_ref, status, granted_at
)
select
  cr.student_id, 'class_representative', 'class', cr.class_id, 'system',
  'class_representatives:' || cr.class_id::text || ':' || cr.student_id::text,
  'active', cr.assigned_at
from public.class_representatives cr
join auth.users u on u.id = cr.student_id
on conflict (source_system, source_ref, role_key) do nothing;

-- Self-links are safe because the source record UUID is the exact existing Supabase Auth UUID.
insert into sm_private.identity_links (
  source_system, source_account_id, canonical_user_id, link_status, verification_method, verified_at, reason
)
select 'system', p.id, p.id, 'verified', 'same_supabase_auth_uuid', now(),
       'Source profile UUID equals the existing Auth user UUID; no cross-account merge.'
from public.profiles p
join auth.users u on u.id = p.id
on conflict do nothing;

insert into sm_private.identity_links (
  source_system, source_account_id, canonical_user_id, link_status, verification_method, verified_at, reason
)
select 'kh2', k.id, k.id, 'verified', 'same_supabase_auth_uuid', now(),
       'Source KH2 UUID equals the existing Auth user UUID; no cross-account merge.'
from public.kh2_people k
join auth.users u on u.id = k.id
on conflict do nothing;

create or replace function public.sm_get_my_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, sm_private
as $function$
declare
  v_user_id uuid := auth.uid();
  v_profile jsonb;
  v_roles jsonb;
  v_pending_roles jsonb;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'source_system', 'system',
    'id', p.id,
    'full_name', p.full_name,
    'role', p.role::text,
    'active', p.active,
    'must_change_password', p.must_change_password
  )
  into v_profile
  from public.profiles p
  where p.id = v_user_id;

  if v_profile is null then
    select jsonb_build_object(
      'source_system', 'kh2',
      'id', k.id,
      'full_name', k.full_name,
      'role', k.role,
      'class_name', k.class_name,
      'must_change_password', false
    )
    into v_profile
    from public.kh2_people k
    where k.id = v_user_id;
  end if;

  if v_profile is not null and coalesce((v_profile ->> 'active')::boolean, true) = false then
    raise exception 'ACCOUNT_DISABLED' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'role_key', r.role_key,
        'scope_type', r.scope_type,
        'scope_id', r.scope_id,
        'source_system', r.source_system,
        'capabilities', sm_private.capabilities_for_role(r.role_key)
      ) order by r.role_key, r.scope_type, r.scope_id
    ),
    '[]'::jsonb
  )
  into v_roles
  from sm_private.user_roles r
  where r.user_id = v_user_id and r.status = 'active' and r.revoked_at is null;

  select coalesce(
    jsonb_agg(jsonb_build_object(
      'role_key', r.role_key,
      'source_system', r.source_system,
      'reason', r.reason
    ) order by r.role_key),
    '[]'::jsonb
  )
  into v_pending_roles
  from sm_private.user_roles r
  where r.user_id = v_user_id and r.status = 'pending' and r.revoked_at is null;

  return jsonb_build_object(
    'user_id', v_user_id,
    'display_name', coalesce(v_profile ->> 'full_name', 'کاربر مدرسه'),
    'profile', coalesce(v_profile, '{}'::jsonb),
    'roles', v_roles,
    'pending_roles', v_pending_roles,
    'access_state',
      case
        when jsonb_array_length(v_roles) > 0 then 'active'
        when jsonb_array_length(v_pending_roles) > 0 then 'pending_review'
        else 'unassigned'
      end
  );
end
$function$;

create or replace function public.sm_has_capability(
  p_capability text,
  p_scope_type text default null,
  p_scope_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, sm_private
as $function$
  select auth.uid() is not null and exists (
    select 1
    from sm_private.user_roles r
    where r.user_id = auth.uid()
      and r.status = 'active'
      and r.revoked_at is null
      and (
        r.scope_type = 'school'
        or (r.scope_type = p_scope_type and r.scope_id = p_scope_id)
      )
      and sm_private.role_has_capability(r.role_key, p_capability)
  )
$function$;

revoke all on function public.sm_get_my_context() from public, anon;
grant execute on function public.sm_get_my_context() to authenticated;
revoke all on function public.sm_has_capability(text, text, uuid) from public, anon;
grant execute on function public.sm_has_capability(text, text, uuid) to authenticated;

comment on schema sm_private is 'Private School Manager identity, authorization and audit data. Not exposed through the Supabase Data API.';
comment on function public.sm_get_my_context() is 'Returns only the current authenticated user context and active/pending role grants.';
comment on function public.sm_has_capability(text, text, uuid) is 'Checks a feature capability for the current authenticated user; record-level authorization remains enforced by each module RPC/RLS policy.';

commit;
