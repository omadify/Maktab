-- ============================================================================
-- V18 MIGRATION: Security Hardening, Drop Legacy Plaintext RPCs & Owner Guard
-- ============================================================================

-- 1. Drop unauthenticated legacy plaintext RPCs (CRITICAL security fix)
drop function if exists public.login_user(text, text);
drop function if exists public.change_user_password(bigint, text, text);
drop function if exists public.change_user_password(integer, text, text);

-- 2. Clear remaining plaintext passwords (all 52 accounts already have bcrypt pw_hash)
update public.users
set pw = ''
where coalesce(pw, '') <> ''
  and pw_hash is not null;

-- 3. Fix mutable search_path on reviewer_can_review (Security Advisor WARN)
create or replace function public.reviewer_can_review(p_reviewer_name text, p_ind integer)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case p_ind
    when 1 then p_reviewer_name in ('N.Meliboyeva')
    when 2 then p_reviewer_name in ('N.Meliboyeva')
    when 3 then p_reviewer_name in ('D.Rasulova')
    when 4 then p_reviewer_name in ('D.Rasulova')
    when 5 then p_reviewer_name in ('N.Meliboyeva')
    when 6 then p_reviewer_name in ('D.Rasulova')
    when 7 then p_reviewer_name in ('D.Rasulova')
    when 14 then p_reviewer_name in ('D.Rasulova', 'S.Murodov')
    when 15 then p_reviewer_name in ('S.Murodov', 'D.Rasulova')
    when 16 then p_reviewer_name in ('S.Murodov', 'D.Rasulova')
    when 17 then p_reviewer_name in ('A.Karimjonov', 'S.Murodov')
    when 18 then p_reviewer_name in ('D.Rasulova')
    when 19 then p_reviewer_name in ('D.Rasulova')
    when 20 then p_reviewer_name in ('A.Karimjonov', 'S.Murodov')
    when 21 then p_reviewer_name in ('S.Murodov', 'D.Rasulova')
    else false
  end;
$$;

-- 4. Protect stealth owner account from password reset / modification by non-owners
create or replace function public.admin_reset_password(p_token text, p_target_uid bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_sess record;
  v_target public.users%rowtype;
  v_pw text;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner', 'it_admin') then
    raise exception 'Administrator ruxsati talab qilinadi';
  end if;

  select * into v_target from public.users where id = p_target_uid;
  if v_target.id is null then
    raise exception 'Foydalanuvchi topilmadi';
  end if;
  if v_target.role = 'owner' and v_sess.role <> 'owner' then
    raise exception 'Foydalanuvchi topilmadi';
  end if;
  if v_target.role = 'director' and v_sess.role not in ('director', 'owner') then
    raise exception 'IT mutaxassis direktor parolini tiklay olmaydi';
  end if;

  v_pw := public._generate_temp_pw();
  update public.users
  set pw = '', pw_hash = crypt(v_pw, gen_salt('bf', 10)), must_change = 1, updated_at = now()
  where id = p_target_uid;

  update public.user_sessions set revoked_at = now() where uid = p_target_uid and revoked_at is null;
  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'password_reset', 'user', p_target_uid::text, 'success');

  return jsonb_build_object('ok', true, 'login', v_target.login, 'name', v_target.name, 'pw', v_pw);
end;
$function$;

create or replace function public.admin_update_user(p_token text, p_target_uid bigint, p_updates jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_sess record;
  v_target public.users%rowtype;
  v_new_role text;
  v_new_active integer;
  v_dir_count integer;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner', 'it_admin') then
    raise exception 'Administrator ruxsati talab qilinadi';
  end if;

  select * into v_target from public.users where id = p_target_uid;
  if v_target.id is null then
    raise exception 'Foydalanuvchi topilmadi';
  end if;
  if v_target.role = 'owner' and v_sess.role <> 'owner' then
    raise exception 'Foydalanuvchi topilmadi';
  end if;

  v_new_role := coalesce(p_updates->>'role', v_target.role);
  v_new_active := coalesce((p_updates->>'active')::int, v_target.active);

  if v_new_role not in ('teacher', 'reviewer', 'it_admin', 'director') then
    raise exception 'Noto''g''ri rol';
  end if;
  if (v_new_role = 'director' or v_target.role = 'director') and v_sess.role not in ('director', 'owner') then
    raise exception 'Faqat direktor direktor rolini o''zgartira oladi';
  end if;
  if p_target_uid = v_sess.uid and (v_new_role <> v_target.role or v_new_active = 0) then
    raise exception 'O''z rolingiz yoki faolligingizni o''zgartira olmaysiz';
  end if;

  if v_target.role = 'director' and (v_new_role <> 'director' or v_new_active = 0) then
    select count(*) into v_dir_count from public.users where role = 'director' and active = 1 and id <> p_target_uid;
    if v_dir_count < 1 then
      raise exception 'Oxirgi faol direktor akkauntini o''chirib bo''lmaydi';
    end if;
  end if;

  update public.users
  set name = coalesce(nullif(trim(p_updates->>'name'), ''), name),
      subject = coalesce(p_updates->>'subject', subject),
      role = v_new_role,
      ranked = coalesce((p_updates->>'ranked')::int, ranked),
      active = v_new_active,
      updated_at = now()
  where id = p_target_uid;

  if v_new_role <> v_target.role or v_new_active = 0 then
    update public.user_sessions set revoked_at = now() where uid = p_target_uid and revoked_at is null;
    update public.user_presence set active_sessions = 0, updated_at = now() where uid = p_target_uid;
  end if;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'user_update', 'user', p_target_uid::text, 'success', p_updates);
  return jsonb_build_object('ok', true);
end;
$function$;

-- 5. Align update_appeal_status activity log action & metadata with get_my_activity
create or replace function public.update_appeal_status(p_token text, p_appeal_id bigint, p_status text, p_note text default ''::text, p_escalate boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_sess record;
  v_ap public.appeals%rowtype;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner', 'it_admin', 'reviewer') then
    raise exception 'Murojaat holatini o''zgartirish uchun ruxsat yo''q';
  end if;
  if p_status not in ('new', 'in_review', 'needs_info', 'resolved', 'rejected') then
    raise exception 'Noto''g''ri holat';
  end if;

  select * into v_ap from public.appeals where id = p_appeal_id for update;
  if v_ap.id is null then
    raise exception 'Murojaat topilmadi';
  end if;

  if v_sess.role = 'reviewer' and not (v_ap.assigned_to = v_sess.uid or (v_ap.ind is not null and public.reviewer_can_review(v_sess.name, v_ap.ind))) then
    raise exception 'Ushbu murojaat sizga biriktirilmagan';
  end if;

  update public.appeals
  set status = p_status,
      resolution_note = left(coalesce(p_note, ''), 500),
      escalated_to_director = case when p_escalate then true else escalated_to_director end,
      assigned_to = coalesce(assigned_to, v_sess.uid),
      updated_at = now()
  where id = p_appeal_id;

  insert into public.notifications(uid, kind, title, body, ref_type, ref_id)
  values (
    v_ap.uid,
    'appeal_status',
    'Murojaat holati yangilandi',
    left(v_ap.subject, 120),
    'appeal_st',
    p_appeal_id::text || ':' || p_status || ':' || extract(epoch from now())::bigint::text
  )
  on conflict do nothing;

  perform public._log_activity(
    v_sess.uid, v_sess.name, v_sess.role,
    'appeal_status_changed', 'appeal', p_appeal_id::text, 'success',
    jsonb_build_object('uid', v_ap.uid, 'status', p_status, 'escalate', p_escalate)
  );

  return jsonb_build_object('ok', true);
end;
$function$;

-- 6. Clean dead 'admin' role name in save_scoring_config
create or replace function public.save_scoring_config(p_token text, p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    return jsonb_build_object('ok', false, 'error', 'Sessiya yaroqsiz.');
  end if;
  if v_sess.role not in ('director', 'owner') then
    return jsonb_build_object('ok', false, 'error', 'Faqat maktab direktori yoki platforma egasi ballar mezonini o''zgartira oladi.');
  end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'Konfiguratsiya formati noto''g''ri.');
  end if;

  insert into public.scoring_config(id, config, updated_by, updated_at)
  values ('default', p_config, v_sess.uid, now())
  on conflict (id) do update
  set config = excluded.config,
      updated_by = excluded.updated_by,
      updated_at = now();

  if v_sess.role <> 'owner' then
    perform public._log_activity(
      v_sess.uid, v_sess.name, v_sess.role,
      'scoring_config_updated', 'scoring_config', 'default', 'success',
      jsonb_build_object('has_indicators', p_config ? 'indicators', 'has_discipline', p_config ? 'discipline')
    );
  end if;

  return jsonb_build_object('ok', true);
end;
$$;
