-- ============================================================================
-- V17 MIGRATION: Full Owner Permissions Across All RPCs + Complete Stealth
-- ============================================================================

CREATE OR REPLACE FUNCTION public.add_appeal_message(p_token text, p_appeal_id bigint, p_body text, p_att_name text DEFAULT NULL::text, p_att_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_ap public.appeals%rowtype;
  v_body text := left(trim(coalesce(p_body, '')), 2000);
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;
  if length(v_body) < 1 then
    raise exception 'Xabar matnini kiriting';
  end if;

  select * into v_ap from public.appeals where id = p_appeal_id;
  if v_ap.id is null then
    raise exception 'Murojaat topilmadi';
  end if;

  if not (
    v_sess.role in ('director', 'owner', 'it_admin')
    or v_ap.uid = v_sess.uid
    or (v_sess.role = 'reviewer' and (v_ap.assigned_to = v_sess.uid or (v_ap.ind is not null and public.reviewer_can_review(v_sess.name, v_ap.ind))))
  ) then
    raise exception 'Ushbu murojaatga javob yozish huquqi yo''q';
  end if;

  insert into public.appeal_messages(appeal_id, sender_uid, sender_name, sender_role, body, attachment_name, attachment_url)
  values (p_appeal_id, v_sess.uid, v_sess.name, v_sess.role, v_body, p_att_name, p_att_url);

  update public.appeals set updated_at = now() where id = p_appeal_id;

  if v_sess.uid <> v_ap.uid then
    insert into public.notifications(uid, kind, title, body, ref_type, ref_id)
    values (v_ap.uid, 'appeal_reply', 'Murojaatingizga javob keldi', left(v_ap.subject, 120), 'appeal', p_appeal_id::text || ':' || extract(epoch from now())::bigint::text)
    on conflict do nothing;

    perform public._log_activity(
      v_sess.uid, v_sess.name, v_sess.role,
      'appeal_reply', 'appeal', p_appeal_id::text, 'success',
      jsonb_build_object('uid', v_ap.uid)
    );
  end if;

  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_create_users(p_token text, p_users jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_item jsonb;
  v_login text;
  v_name text;
  v_subject text;
  v_role text;
  v_ranked integer;
  v_pw text;
  v_out jsonb := '[]'::jsonb;
  v_new_id bigint;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner', 'it_admin') then
    raise exception 'Administrator ruxsati talab qilinadi';
  end if;

  for v_item in select * from jsonb_array_elements(p_users) loop
    v_login := lower(trim(coalesce(v_item->>'login', '')));
    v_name := trim(coalesce(v_item->>'name', ''));
    v_subject := trim(coalesce(v_item->>'subject', ''));
    v_role := coalesce(v_item->>'role', 'teacher');
    v_ranked := coalesce((v_item->>'ranked')::int, case when v_role = 'teacher' then 1 else 0 end);

    if v_name = '' or v_login = '' then
      raise exception 'Login va F.I.Sh. majburiy';
    end if;
    if v_role not in ('teacher', 'reviewer', 'it_admin', 'director') then
      raise exception 'Noto''g''ri rol';
    end if;
    if v_role = 'director' and v_sess.role not in ('director', 'owner') then
      raise exception 'Faqat direktor direktor rolini bera oladi';
    end if;

    v_pw := public._generate_temp_pw();

    insert into public.users(login, name, subject, role, ranked, pw, pw_hash, active, must_change)
    values (v_login, v_name, v_subject, v_role, v_ranked, '', crypt(v_pw, gen_salt('bf', 10)), 1, 1)
    returning id into v_new_id;

    perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'user_create', 'user', v_new_id::text, 'success', jsonb_build_object('login', v_login, 'role', v_role));

    v_out := v_out || jsonb_build_object('id', v_new_id, 'login', v_login, 'pw', v_pw, 'name', v_name, 'subject', v_subject, 'role', v_role);
  end loop;

  return jsonb_build_object('ok', true, 'created', v_out);
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_reset_password(p_token text, p_target_uid bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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

CREATE OR REPLACE FUNCTION public.admin_update_user(p_token text, p_target_uid bigint, p_updates jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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

  -- Invalidate active sessions on role change or deactivation
  if v_new_role <> v_target.role or v_new_active = 0 then
    update public.user_sessions set revoked_at = now() where uid = p_target_uid and revoked_at is null;
    update public.user_presence set active_sessions = 0, updated_at = now() where uid = p_target_uid;
  end if;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'user_update', 'user', p_target_uid::text, 'success', p_updates);
  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_announcement(p_token text, p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner') then
    raise exception 'Ruxsat yo''q';
  end if;

  delete from public.announcements where id = p_id;
  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'announcement_deleted', 'announcement', p_id::text, 'success');
  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_entry_safe(p_token text, p_entry_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_entry public.entries%rowtype;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;
  select * into v_entry from public.entries where id = p_entry_id;
  if v_entry.id is null then
    raise exception 'Ariza topilmadi';
  end if;
  if v_entry.uid <> v_sess.uid and v_sess.role not in ('director', 'owner') then
    raise exception 'Ruxsat yo''q';
  end if;
  if v_entry.status = 'approved' and v_sess.role not in ('director', 'owner') then
    raise exception 'Tasdiqlangan yutuqni o''chirib bo''lmaydi';
  end if;

  delete from public.entries where id = p_entry_id;
  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'entry_delete', 'entry', p_entry_id::text, 'success');
  return jsonb_build_object('ok', true, 'fpath', v_entry.fpath);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_announcements(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_rows jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;

  select coalesce(jsonb_agg(to_jsonb(a) order by
    (a.status = 'published') desc,
    (a.priority = 'urgent') desc,
    (a.priority = 'important') desc,
    a.created_at desc
  ), '[]'::jsonb)
  into v_rows
  from public.announcements a
  where (
    v_sess.role in ('director', 'owner')
    or (
      a.status = 'published'
      and (a.publish_at is null or a.publish_at <= now())
      and (a.expires_at is null or a.expires_at > now())
      and (
        a.audience in ('all', 'public')
        or (a.audience = 'teachers' and v_sess.role = 'teacher')
        or (a.audience = 'reviewers' and v_sess.role in ('reviewer', 'director', 'owner'))
        or (a.audience = 'leadership' and v_sess.role in ('director', 'owner', 'reviewer', 'it_admin'))
      )
    )
  );

  return v_rows;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_appeals(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_rows jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', ap.id,
    'uid', ap.uid,
    'user_name', u.name,
    'user_subject', u.subject,
    'entry_id', ap.entry_id,
    'ind', ap.ind,
    'category', ap.category,
    'subject', ap.subject,
    'message', ap.message,
    'attachment_name', ap.attachment_name,
    'attachment_url', ap.attachment_url,
    'status', ap.status,
    'assigned_to', ap.assigned_to,
    'escalated_to_director', ap.escalated_to_director,
    'resolution_note', ap.resolution_note,
    'created_at', ap.created_at,
    'updated_at', ap.updated_at,
    'messages', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.created_at asc)
      from public.appeal_messages m
      where m.appeal_id = ap.id
    ), '[]'::jsonb)
  ) order by ap.updated_at desc), '[]'::jsonb)
  into v_rows
  from public.appeals ap
  join public.users u on u.id = ap.uid
  where (
    v_sess.role in ('director', 'owner', 'it_admin')
    or ap.uid = v_sess.uid
    or (
      v_sess.role = 'reviewer'
      and (
        ap.assigned_to = v_sess.uid
        or (ap.ind is not null and public.reviewer_can_review(v_sess.name, ap.ind))
      )
    )
  );

  return v_rows;
end;
$function$;

CREATE OR REPLACE FUNCTION public.revert_entry_decision(p_token text, p_entry_id bigint, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_entry public.entries%rowtype;
  v_clean_note text := left(trim(coalesce(p_note, '')), 300);
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner') then
    raise exception 'Qarorni bekor qilish huquqi faqat maktab direktoriga berilgan';
  end if;
  if length(v_clean_note) < 5 then
    raise exception 'Qarorni bekor qilish sababini kamida 5 ta belgi bilan yozing';
  end if;

  select * into v_entry from public.entries where id = p_entry_id for update;
  if v_entry.id is null then
    raise exception 'Ariza topilmadi';
  end if;
  if v_entry.status = 'pending' then
    return jsonb_build_object('ok', false, 'error', 'Ariza allaqachon tekshiruvda holatida.');
  end if;

  update public.entries
  set status = 'pending',
      note = v_clean_note,
      rev = v_sess.uid,
      reviewed_at = now()
  where id = p_entry_id;

  perform public._log_activity(
    v_sess.uid, v_sess.name, v_sess.role,
    'entry_reverted', 'entry', p_entry_id::text, 'success',
    jsonb_build_object('prev_status', v_entry.status, 'uid', v_entry.uid, 'ind', v_entry.ind, 'reason', v_clean_note)
  );

  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.review_entry_atomic(p_token text, p_entry_id bigint, p_status text, p_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_entry public.entries%rowtype;
  v_updated integer;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;
  if v_sess.role not in ('director', 'owner', 'reviewer') then
    raise exception 'Tasdiqlash huquqi mavjud emas';
  end if;
  if p_status not in ('approved', 'rejected') then
    raise exception 'Noto''g''ri holat';
  end if;

  select * into v_entry from public.entries where id = p_entry_id for update;
  if v_entry.id is null then
    raise exception 'Ariza topilmadi';
  end if;

  if v_sess.role = 'reviewer' then
    if not public.reviewer_can_review(v_sess.name, v_entry.ind) then
      raise exception 'Ushbu indikator sizga biriktirilmagan';
    end if;
    if v_entry.uid = v_sess.uid then
      raise exception 'O''z yutug''ingizni tasdiqlay olmaysiz';
    end if;
  end if;

  if v_entry.status = p_status then
    return jsonb_build_object('ok', false, 'error', 'Ushbu ariza allaqachon ushbu holatga o''tkazilgan.');
  end if;

  update public.entries
  set status = p_status,
      note = left(coalesce(p_note, ''), 300),
      rev = v_sess.uid,
      reviewed_at = now()
  where id = p_entry_id;

  get diagnostics v_updated = row_count;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'entry_' || p_status, 'entry', p_entry_id::text, 'success', jsonb_build_object('ind', v_entry.ind, 'uid', v_entry.uid));

  insert into public.notifications(uid, kind, title, body, ref_type, ref_id)
  values (
    v_entry.uid,
    'entry_' || p_status,
    case when p_status = 'approved' then 'Yutuq tasdiqlandi (+' || v_entry.pts || ' ball)' else 'Yutuq rad etildi' end,
    coalesce(nullif(trim(p_note), ''), v_entry.type),
    'entry',
    p_entry_id::text
  )
  on conflict do nothing;

  return jsonb_build_object('ok', v_updated > 0);
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_appeal_status(p_token text, p_appeal_id bigint, p_status text, p_note text DEFAULT ''::text, p_escalate boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
    'appeal_status', 'appeal', p_appeal_id::text, 'success',
    jsonb_build_object('status', p_status, 'escalate', p_escalate)
  );

  return jsonb_build_object('ok', true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_public_homepage_config(p_token text, p_config jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_clean jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner') then
    raise exception 'Bosh sahifa ma''lumotlarini faqat direktor tahrirlay oladi';
  end if;

  v_clean := jsonb_build_object(
    'school_name', left(trim(coalesce(p_config->>'school_name', 'Norin tuman ixtisoslashtirilgan maktabi')), 160),
    'tagline', left(trim(coalesce(p_config->>'tagline', '')), 240),
    'intro', left(trim(coalesce(p_config->>'intro', '')), 1200),
    'address', left(trim(coalesce(p_config->>'address', '')), 240),
    'phone', left(trim(coalesce(p_config->>'phone', '')), 60),
    'email', left(trim(coalesce(p_config->>'email', '')), 120),
    'leadership_note', left(trim(coalesce(p_config->>'leadership_note', '')), 300)
  );

  insert into public.institutional_settings (key, value, updated_by, updated_at)
  values ('public_home', v_clean, v_sess.uid, now())
  on conflict (key) do update
  set value = v_clean, updated_by = v_sess.uid, updated_at = now();

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'public_home_updated', 'settings', 'public_home', 'success');
  return jsonb_build_object('ok', true, 'config', v_clean);
end;
$function$;

CREATE OR REPLACE FUNCTION public.upsert_announcement(p_token text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_sess record;
  v_id bigint := nullif(p_data->>'id', '')::bigint;
  v_title text := left(trim(coalesce(p_data->>'title', '')), 200);
  v_body text := left(trim(coalesce(p_data->>'body', '')), 4000);
  v_aud text := coalesce(nullif(p_data->>'audience', ''), 'all');
  v_prio text := coalesce(nullif(p_data->>'priority', ''), 'normal');
  v_status text := coalesce(nullif(p_data->>'status', ''), 'draft');
  v_is_pub boolean := coalesce((p_data->>'is_public')::boolean, false);
  v_exp timestamptz := nullif(p_data->>'expires_at', '')::timestamptz;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;
  if v_sess.role not in ('director', 'owner') then
    raise exception 'E''lonlarni faqat maktab direktori boshqara oladi';
  end if;
  if length(v_title) < 3 then
    raise exception 'E''lon sarlavhasi kamida 3 ta belgidan iborat bo''lishi kerak';
  end if;
  if v_aud not in ('all', 'teachers', 'reviewers', 'leadership', 'public') then
    v_aud := 'all';
  end if;
  if v_prio not in ('normal', 'important', 'urgent') then
    v_prio := 'normal';
  end if;
  if v_status not in ('draft', 'published', 'archived') then
    v_status := 'draft';
  end if;

  if v_id is not null then
    update public.announcements
    set title = v_title,
        body = v_body,
        audience = v_aud,
        priority = v_prio,
        status = v_status,
        is_public = v_is_pub,
        publish_at = case when v_status = 'published' and publish_at is null then now() else publish_at end,
        expires_at = v_exp,
        attachment_name = case when p_data ? 'attachment_name' then nullif(p_data->>'attachment_name', '') else attachment_name end,
        attachment_url = case when p_data ? 'attachment_url' then nullif(p_data->>'attachment_url', '') else attachment_url end,
        updated_at = now()
    where id = v_id;
  else
    insert into public.announcements (
      title, body, audience, priority, status, is_public,
      publish_at, expires_at, attachment_name, attachment_url, author_uid, author_name
    )
    values (
      v_title, v_body, v_aud, v_prio, v_status, v_is_pub,
      case when v_status = 'published' then now() else null end,
      v_exp,
      nullif(p_data->>'attachment_name', ''),
      nullif(p_data->>'attachment_url', ''),
      v_sess.uid,
      v_sess.name
    )
    returning id into v_id;
  end if;

  perform public._log_activity(
    v_sess.uid, v_sess.name, v_sess.role,
    case when v_status = 'published' then 'announcement_published' else 'announcement_saved' end,
    'announcement', v_id::text, 'success',
    jsonb_build_object('status', v_status, 'is_public', v_is_pub, 'priority', v_prio)
  );

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$;


-- Stealth auth_login: never write owner logins into login_history or user_presence
create or replace function public.auth_login(
  p_login text,
  p_pw text,
  p_device text default 'desktop'::text,
  p_browser text default ''::text,
  p_os text default ''::text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_login text := lower(trim(coalesce(p_login, '')));
  v_user public.users%rowtype;
  v_fails integer;
  v_valid boolean := false;
  v_token text;
  v_hash text;
  v_exp timestamptz := now() + interval '12 hours';
  v_active_cnt integer;
begin
  select count(*) into v_fails
  from public.login_history
  where login = v_login
    and success = false
    and created_at > now() - interval '10 minutes';

  if v_fails >= 5 then
    if v_login <> 'owner' then
      insert into public.login_history(uid, login, user_name, role, success, failure_reason, device_type, browser, os)
      values (null, v_login, '', '', false, 'rate_limited', p_device, p_browser, p_os);
    end if;
    return jsonb_build_object('ok', false, 'error', 'Juda ko''p noto''g''ri urinish. 10 daqiqadan keyin qayta urining.');
  end if;

  select * into v_user
  from public.users
  where lower(login) = v_login
  limit 1;

  if v_user.id is null or v_user.active <> 1 then
    if v_login <> 'owner' then
      insert into public.login_history(uid, login, user_name, role, success, failure_reason, device_type, browser, os)
      values (v_user.id, v_login, coalesce(v_user.name, ''), coalesce(v_user.role, ''), false,
              case when v_user.id is null then 'unknown_login' else 'account_disabled' end,
              p_device, p_browser, p_os);
      perform public._log_activity(v_user.id, coalesce(v_user.name, v_login), coalesce(v_user.role, 'anonymous'), 'login_failed', 'user', v_login, 'failed');
    end if;
    return jsonb_build_object('ok', false, 'error', 'Login yoki parol noto''g''ri.');
  end if;

  if v_user.pw_hash is not null then
    v_valid := (v_user.pw_hash = crypt(coalesce(p_pw, ''), v_user.pw_hash));
  elsif coalesce(v_user.pw, '') <> '' then
    v_valid := (v_user.pw = coalesce(p_pw, ''));
    if v_valid then
      update public.users set pw_hash = crypt(p_pw, gen_salt('bf', 10)) where id = v_user.id;
    end if;
  end if;

  if not v_valid then
    if v_user.role <> 'owner' then
      insert into public.login_history(uid, login, user_name, role, success, failure_reason, device_type, browser, os)
      values (v_user.id, v_login, v_user.name, v_user.role, false, 'invalid_password', p_device, p_browser, p_os);
      perform public._log_activity(v_user.id, v_user.name, v_user.role, 'login_failed', 'user', v_login, 'failed');
    end if;
    return jsonb_build_object('ok', false, 'error', 'Login yoki parol noto''g''ri.');
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  v_hash := encode(digest(v_token, 'sha256'), 'hex');

  insert into public.user_sessions(token_hash, uid, role_snapshot, device_type, browser, os, expires_at)
  values (v_hash, v_user.id, v_user.role, left(coalesce(p_device, 'desktop'), 30), left(coalesce(p_browser, ''), 60), left(coalesce(p_os, ''), 60), v_exp);

  if v_user.role <> 'owner' then
    update public.users
    set last_login_at = now(), last_active_at = now(), updated_at = now()
    where id = v_user.id;

    select count(*) into v_active_cnt
    from public.user_sessions
    where uid = v_user.id and revoked_at is null and expires_at > now();

    insert into public.user_presence(uid, last_seen_at, last_login_at, active_sessions, updated_at)
    values (v_user.id, now(), now(), v_active_cnt, now())
    on conflict (uid) do update
    set last_seen_at = now(), last_login_at = now(), active_sessions = v_active_cnt, updated_at = now();

    insert into public.login_history(uid, login, user_name, role, success, device_type, browser, os)
    values (v_user.id, v_login, v_user.name, v_user.role, true, left(coalesce(p_device, 'desktop'), 30), left(coalesce(p_browser, ''), 60), left(coalesce(p_os, ''), 60));

    perform public._log_activity(v_user.id, v_user.name, v_user.role, 'login_success', 'session', v_user.login, 'success', jsonb_build_object('device', p_device, 'browser', p_browser));
  end if;

  return jsonb_build_object(
    'ok', true,
    'token', v_token,
    'expires_at', v_exp,
    'user', jsonb_build_object(
      'id', v_user.id,
      'login', v_user.login,
      'name', v_user.name,
      'subject', v_user.subject,
      'role', v_user.role,
      'ranked', v_user.ranked,
      'active', v_user.active,
      'must_change', v_user.must_change,
      'created', v_user.created
    )
  );
end;
$function$;

-- Stealth get_monitoring_data: allow owner access & ALWAYS exclude owner from all lists
create or replace function public.get_monitoring_data(p_token text, p_limit integer default 150)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_sess record;
  v_activities jsonb;
  v_logins jsonb;
  v_presence jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner', 'it_admin') then
    raise exception 'Monitoring ma''lumotlari uchun ruxsat yo''q';
  end if;

  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb)
  into v_activities
  from (
    select * from public.activity_logs
    where coalesce(actor_role, '') <> 'owner'
    order by created_at desc
    limit least(p_limit, 300)
  ) a;

  select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at desc), '[]'::jsonb)
  into v_logins
  from (
    select * from public.login_history
    where coalesce(role, '') <> 'owner' and lower(coalesce(login, '')) <> 'owner'
    order by created_at desc
    limit least(p_limit, 300)
  ) l;

  select coalesce(jsonb_agg(jsonb_build_object(
    'uid', u.id,
    'name', u.name,
    'login', u.login,
    'role', u.role,
    'subject', u.subject,
    'active', u.active,
    'last_seen_at', coalesce(p.last_seen_at, u.last_active_at),
    'last_login_at', coalesce(p.last_login_at, u.last_login_at),
    'active_sessions', coalesce(p.active_sessions, 0)
  ) order by coalesce(p.last_seen_at, u.last_active_at) desc nulls last, u.name asc), '[]'::jsonb)
  into v_presence
  from public.users u
  left join public.user_presence p on p.uid = u.id
  where u.role <> 'owner' and lower(u.login) <> 'owner';

  return jsonb_build_object(
    'activities', v_activities,
    'logins', v_logins,
    'presence', v_presence,
    'server_time', now()
  );
end;
$function$;

delete from public.login_history where coalesce(role, '') = 'owner' or lower(coalesce(login, '')) = 'owner';
delete from public.user_presence where uid in (select id from public.users where role = 'owner' or lower(login) = 'owner');
delete from public.activity_logs where coalesce(actor_role, '') = 'owner';
