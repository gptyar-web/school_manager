-- Explicit, audited approval for imported KH2 manager grants.
-- Only an existing System manager with an AAL2-authenticated session can review.

create or replace function public.sm_list_pending_roles()
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, sm_private
as $function$
declare
  v_session uuid;
  v_result jsonb;
begin
  perform public.require_account_ready();
  if not public.is_manager() then
    raise exception 'MANAGER_ONLY' using errcode = '42501';
  end if;
  v_session := nullif(auth.jwt()->>'session_id', '')::uuid;
  if v_session is null then raise exception 'SESSION_REQUIRED' using errcode = '42501'; end if;
  perform public.assert_manager_session(auth.uid(), v_session);

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', r.user_id,
    'role_key', r.role_key,
    'source_system', r.source_system,
    'source_ref', r.source_ref,
    'full_name', coalesce(p.full_name, k.full_name, 'کاربر بدون نام'),
    'source_role', coalesce(k.role, p.role::text),
    'reason', r.reason,
    'created_at', r.created_at
  ) order by r.created_at), '[]'::jsonb)
  into v_result
  from sm_private.user_roles r
  left join public.profiles p on p.id = r.user_id
  left join public.kh2_people k on k.id = r.user_id
  where r.status = 'pending' and r.revoked_at is null
    and r.source_system = 'kh2' and r.role_key = 'manager';

  return v_result;
end;
$function$;

create or replace function public.sm_review_role(
  p_user uuid,
  p_source_system text,
  p_role_key text,
  p_decision text,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, sm_private
as $function$
declare
  v_session uuid;
  v_role sm_private.user_roles;
  v_action text;
begin
  perform public.require_account_ready();
  if not public.is_manager() then
    raise exception 'MANAGER_ONLY' using errcode = '42501';
  end if;
  v_session := nullif(auth.jwt()->>'session_id', '')::uuid;
  if v_session is null then raise exception 'SESSION_REQUIRED' using errcode = '42501'; end if;
  perform public.assert_manager_session(auth.uid(), v_session);

  if p_user is null or p_user = auth.uid()
     or p_source_system is distinct from 'kh2' or p_role_key is distinct from 'manager'
     or coalesce(p_decision, '') not in ('approve', 'reject')
     or length(coalesce(p_reason, '')) > 500 then
    raise exception 'INVALID_DATA';
  end if;

  select * into v_role
  from sm_private.user_roles
  where user_id = p_user and source_system = 'kh2'
    and role_key = 'manager' and status = 'pending' and revoked_at is null
  for update;

  if not found then raise exception 'PENDING_ROLE_NOT_FOUND'; end if;

  if not exists (
    select 1 from public.kh2_people kp
    where kp.id = p_user and kp.role = 'admin'
  ) then
    raise exception 'KH2_ADMIN_ROLE_REQUIRED' using errcode = '42501';
  end if;

  if not exists (
    select 1 from sm_private.identity_links l
    where l.source_system = 'kh2'
      and l.source_account_id = p_user
      and l.canonical_user_id = p_user
      and l.link_status = 'verified'
      and l.revoked_at is null
  ) then
    raise exception 'IDENTITY_LINK_NOT_VERIFIED' using errcode = '42501';
  end if;

  if p_decision = 'approve' then
    update sm_private.user_roles
    set status = 'active', granted_by = auth.uid(), granted_at = now(),
        reason = coalesce(nullif(btrim(p_reason), ''), reason)
    where id = v_role.id;
    v_action := 'approve_kh2_manager_role';
  else
    update sm_private.user_roles
    set status = 'revoked', revoked_at = now(),
        reason = coalesce(nullif(btrim(p_reason), ''), 'رد توسط مدیر سامانه')
    where id = v_role.id;
    v_action := 'reject_kh2_manager_role';
  end if;

  insert into sm_private.audit_events(
    actor_id, action, entity_type, entity_id, source_system, reason, before_data, after_data
  )
  values (
    auth.uid(), v_action, 'user_role', v_role.id::text, 'kh2',
    nullif(btrim(p_reason), ''),
    jsonb_build_object('status', 'pending', 'user_id', p_user, 'role_key', p_role_key),
    jsonb_build_object('status', case when p_decision = 'approve' then 'active' else 'revoked' end)
  );

  return true;
end;
$function$;

revoke all on function public.sm_list_pending_roles() from public, anon;
revoke all on function public.sm_review_role(uuid, text, text, text, text) from public, anon;
grant execute on function public.sm_list_pending_roles() to authenticated;
grant execute on function public.sm_review_role(uuid, text, text, text, text) to authenticated;

comment on function public.sm_list_pending_roles() is 'Lists pending imported role grants for AAL2-authenticated school managers only.';
comment on function public.sm_review_role(uuid, text, text, text, text) is 'Approves or rejects imported KH2 manager role grants with identity-link validation and audit trail.';
