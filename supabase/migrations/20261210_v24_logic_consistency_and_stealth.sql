-- v24: Logic consistency, D1 fail-closed & apostrophe normalization, D1 privacy redaction,
-- Archive hardening, Owner stealth in appeals/announcements, 7-day session TTL, Ind-15 homeroom guard

-- 1. D1 reviewer department scoping: fail-closed + apostrophe normalization
create or replace function public.reviewer_can_score_d1(
  p_role text, p_login text, p_name text, p_subject text, p_dept_id text, p_dept_name text
) returns boolean language plpgsql immutable as $$
declare
  v_ctx text := regexp_replace(lower(coalesce(p_login, '') || ' ' || coalesce(p_name, '') || ' ' || coalesce(p_subject, '')), '[''‘’ʻ`]', '', 'g');
  v_dept text := regexp_replace(lower(coalesce(p_dept_id, '') || ' ' || coalesce(p_dept_name, '')), '[''‘’ʻ`]', '', 'g');
begin
  if p_role in ('owner', 'director') then return true; end if;
  if p_role <> 'reviewer' then return false; end if;
  if v_dept like '%kadr%' then return v_ctx like '%kadr%';
  elsif v_dept like '%xib%' then return v_ctx like '%xib%' or v_ctx like '%xojalik%';
  elsif v_dept like '%mmib%' then return v_ctx like '%mmib%' or v_ctx like '%manaviy%';
  elsif v_dept like '%oib%' then return v_ctx like '%oib%';
  elsif v_dept like '%kutub%' then return v_ctx like '%kutub%' or v_ctx like '%axborot%resurs%' or v_ctx ~ '\marm\M';
  elsif v_dept like '%sinf%' then return v_ctx like '%mmib%' or v_ctx like '%oib%';
  end if;
  return false;
end;
$$;

-- 2. Harden add_discipline_score: validate active dept in scoring_config & dept_max limit
create or replace function public.add_discipline_score(
  p_token text, p_uid bigint, p_dept_id text, p_dept_name text, p_pts numeric, p_reason text
) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_sess record; v_actor public.users%rowtype; v_target public.users%rowtype;
  v_dept_id text := left(trim(coalesce(p_dept_id, '')), 60);
  v_dept_name text := left(trim(coalesce(p_dept_name, '')), 120);
  v_reason text := left(trim(coalesce(p_reason, '')), 500);
  v_pts numeric(8,2); v_row public.discipline_scores%rowtype;
  v_dept_cfg jsonb; v_dept_max numeric := 200;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then raise exception 'Sessiya muddati tugagan yoki yaroqsiz'; end if;
  if v_sess.role not in ('owner', 'director', 'reviewer') then raise exception 'D1 ball qo‘yish uchun ruxsat yo‘q'; end if;

  select elem into v_dept_cfg
  from public.scoring_config sc, jsonb_array_elements(coalesce(sc.config->'discipline', '[]'::jsonb)) elem
  where sc.id = 'default' and elem->>'id' = v_dept_id and coalesce((elem->>'active')::boolean, true)
  limit 1;
  if v_dept_cfg is null then
    raise exception 'Tanlangan D1 bo‘limi mavjud emas yoki faolsizlantirilgan';
  end if;
  v_dept_name := coalesce(nullif(trim(v_dept_cfg->>'name'), ''), v_dept_name);
  v_dept_max := least(200, greatest(1, coalesce((v_dept_cfg->>'max')::numeric, 20)));

  select * into v_actor from public.users where id = v_sess.uid;
  if not public.reviewer_can_score_d1(v_sess.role, v_actor.login, v_actor.name, v_actor.subject, v_dept_id, v_dept_name) then
    raise exception 'Siz faqat o‘z mas’ul bo‘limingiz nomidan D1 ball qo‘ya olasiz';
  end if;

  select * into v_target from public.users where id = p_uid;
  if v_target.id is null or v_target.role <> 'teacher' then raise exception 'Pedagog topilmadi'; end if;
  if v_target.id = v_sess.uid then raise exception 'O‘zingizga D1 ball qo‘ya olmaysiz'; end if;

  v_pts := round(coalesce(p_pts, 0)::numeric, 2);
  if v_pts = 0 or abs(v_pts) > v_dept_max then
    raise exception 'Ball -% dan +% gacha (noldan farqli) bo‘lishi kerak', v_dept_max, v_dept_max;
  end if;
  if length(v_reason) < 3 then raise exception 'Kamida 3 ta belgidan iborat sabab/izoh kiriting'; end if;

  insert into public.discipline_scores (uid, dept_id, dept_name, pts, reason, created_by, created_by_name)
  values (v_target.id, v_dept_id, v_dept_name, v_pts, v_reason,
    case when v_sess.role = 'owner' then null else v_sess.uid end,
    case when v_sess.role = 'owner' then 'Maktab ma’muriyati' else v_sess.name end)
  returning * into v_row;

  insert into public.notifications (uid, title, body, kind, ref_id)
  values (v_target.id,
    case when v_pts > 0 then 'D1: +' || v_pts || ' ball qo‘shildi' else 'D1: ' || v_pts || ' ball ayirildi' end,
    v_dept_name || ': ' || v_reason,
    case when v_pts > 0 then 'success' else 'warning' end, 'd1:' || v_row.id);

  if v_sess.role <> 'owner' then
    perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'discipline_score_added', 'discipline_score', v_row.id::text, 'success', jsonb_build_object('target_uid', v_target.id, 'dept', v_dept_name, 'pts', v_pts));
  end if;
  return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
end;
$$;

-- 3. Redact colleagues' D1 reason/author for non-reviewers in get_workspace_data
create or replace function public.get_workspace_data(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $function$
declare
  v_sess record; v_me_row public.users%rowtype; v_users jsonb; v_entries jsonb; v_disc jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then raise exception 'Sessiya muddati tugagan yoki yaroqsiz'; end if;
  select * into v_me_row from public.users where id = v_sess.uid;

  if v_sess.role in ('director', 'owner', 'it_admin', 'reviewer') then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id, 'login', u.login, 'name', u.name, 'subject', u.subject,
      'role', u.role, 'ranked', u.ranked, 'active', u.active,
      'must_change', u.must_change, 'created', u.created,
      'last_login_at', u.last_login_at, 'last_active_at', u.last_active_at,
      'bio', u.bio, 'avatar_url', u.avatar_url, 'cover_style', u.cover_style, 'cover_url', u.cover_url,
      'phone', case when u.id = v_sess.uid or u.contact_public or v_sess.role in ('director', 'owner') then u.phone else '' end,
      'telegram_handle', case when u.id = v_sess.uid or u.contact_public or v_sess.role in ('director', 'owner') then u.telegram_handle else '' end,
      'contact_public', u.contact_public
    ) order by u.id asc), '[]'::jsonb) into v_users
    from public.users u where u.role <> 'owner' and lower(u.login) <> 'owner';
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id, 'login', case when u.id = v_sess.uid then u.login else '' end,
      'name', u.name, 'subject', u.subject, 'role', u.role, 'ranked', u.ranked,
      'active', u.active, 'must_change', case when u.id = v_sess.uid then u.must_change else 0 end,
      'created', u.created, 'bio', u.bio, 'avatar_url', u.avatar_url, 'cover_style', u.cover_style, 'cover_url', u.cover_url,
      'phone', case when u.id = v_sess.uid or u.contact_public then u.phone else '' end,
      'telegram_handle', case when u.id = v_sess.uid or u.contact_public then u.telegram_handle else '' end,
      'contact_public', u.contact_public
    ) order by u.id asc), '[]'::jsonb) into v_users
    from public.users u where u.role <> 'owner' and lower(u.login) <> 'owner' and (u.id = v_sess.uid or (u.active = 1 and u.ranked = 1));
  end if;

  if v_sess.role in ('director', 'owner') then
    select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]'::jsonb) into v_entries from public.entries e;
  elsif v_sess.role = 'reviewer' then
    select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]'::jsonb) into v_entries from public.entries e
    where e.uid = v_sess.uid or e.status = 'approved' or public.reviewer_can_review(v_sess.name, e.ind);
  elsif v_sess.role = 'it_admin' then
    select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'uid', e.uid, 'ind', e.ind, 'type', e.type, 'qty', e.qty, 'pts', e.pts, 'descr', e.descr, 'date', e.date, 'status', e.status, 'created', e.created) order by e.id desc), '[]'::jsonb) into v_entries from public.entries e where e.status = 'approved';
  else
    select coalesce(jsonb_agg(case when e.uid = v_sess.uid then to_jsonb(e) else jsonb_build_object('id', e.id, 'uid', e.uid, 'ind', e.ind, 'type', e.type, 'qty', e.qty, 'pts', e.pts, 'descr', e.descr, 'date', e.date, 'status', e.status, 'created', e.created) end order by e.id desc), '[]'::jsonb) into v_entries from public.entries e where e.uid = v_sess.uid or e.status = 'approved';
  end if;

  if v_sess.role in ('director', 'owner', 'reviewer') then
    select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at desc, d.id desc), '[]'::jsonb) into v_disc from public.discipline_scores d;
  else
    select coalesce(jsonb_agg(
      case when d.uid = v_sess.uid then to_jsonb(d)
      else jsonb_build_object('id', d.id, 'uid', d.uid, 'dept_id', d.dept_id, 'dept_name', d.dept_name, 'pts', d.pts, 'created_at', d.created_at)
      end order by d.created_at desc, d.id desc
    ), '[]'::jsonb) into v_disc from public.discipline_scores d;
  end if;

  return jsonb_build_object(
    'me', jsonb_build_object('id', v_me_row.id, 'login', v_me_row.login, 'name', v_me_row.name, 'subject', v_me_row.subject, 'role', v_me_row.role, 'ranked', v_me_row.ranked, 'active', v_me_row.active, 'must_change', v_me_row.must_change, 'created', v_me_row.created, 'bio', v_me_row.bio, 'avatar_url', v_me_row.avatar_url, 'cover_style', v_me_row.cover_style, 'cover_url', v_me_row.cover_url, 'phone', v_me_row.phone, 'telegram_handle', v_me_row.telegram_handle, 'contact_public', v_me_row.contact_public, 'preferences', coalesce(v_me_row.preferences, '{}'::jsonb)),
    'users', v_users, 'entries', v_entries, 'discipline_scores', v_disc
  );
end;
$function$;

-- 4. Archive academic year hardening: duplicate guard, appeals/notifications reset, A/B/C/D snapshot, academicYear bump
create or replace function public.archive_academic_year(p_token text, p_year_label text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_sess record; v_label text := left(trim(coalesce(p_year_label, '')), 60);
  v_entries jsonb; v_disc jsonb; v_ranking jsonb;
  v_ent_cnt integer := 0; v_disc_cnt integer := 0; v_t_cnt integer := 0; v_arch_id bigint;
  v_next_year text; v_y1 integer;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then raise exception 'Sessiya muddati tugagan yoki yaroqsiz'; end if;
  if v_sess.role not in ('owner', 'director') then raise exception 'O‘quv yilini arxivlash faqat Direktor yoki Owner uchun ruxsat etilgan'; end if;
  if length(v_label) < 4 then raise exception 'O‘quv yili nomini kiriting (masalan: 2026-2027)'; end if;
  if exists (select 1 from public.academic_archives where lower(year_label) = lower(v_label)) then
    raise exception 'Bu o‘quv yili (%) allaqachon arxivlangan', v_label;
  end if;

  select count(*), coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]'::jsonb) into v_ent_cnt, v_entries from public.entries e;
  select count(*), coalesce(jsonb_agg(to_jsonb(d) order by d.id desc), '[]'::jsonb) into v_disc_cnt, v_disc from public.discipline_scores d;
  select count(*) into v_t_cnt from public.users where role = 'teacher' and active = 1 and ranked = 1;

  with t_scores as (
    select u.id, u.name, u.subject,
      coalesce((select round(sum(e.pts)::numeric, 2) from public.entries e where e.uid = u.id and e.status = 'approved' and e.ind in (1,2,3,4,5,6,7)), 0) as a_pts,
      coalesce((select round(sum(e.pts)::numeric, 2) from public.entries e where e.uid = u.id and e.status = 'approved' and e.ind in (14,15,16,17)), 0) as b_pts,
      coalesce((select round(sum(e.pts)::numeric, 2) from public.entries e where e.uid = u.id and e.status = 'approved' and e.ind in (18,19,20,21)), 0) as c_pts,
      coalesce((select round(sum(d.pts)::numeric, 2) from public.discipline_scores d where d.uid = u.id), 0) as d1_pts
    from public.users u where u.role = 'teacher' and u.active = 1 and u.ranked = 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'subject', subject,
    'A', a_pts, 'B', b_pts, 'C', c_pts, 'D', d1_pts,
    'entry_pts', round((a_pts + b_pts + c_pts)::numeric, 2), 'd1_pts', d1_pts,
    'total', round((a_pts + b_pts + c_pts + d1_pts)::numeric, 2)
  ) order by (a_pts + b_pts + c_pts + d1_pts) desc, a_pts desc, name asc), '[]'::jsonb)
  into v_ranking from t_scores;

  insert into public.academic_archives (year_label, entries_count, discipline_count, teachers_count, ranking_snapshot, entries_snapshot, discipline_snapshot, archived_by_name)
  values (v_label, v_ent_cnt, v_disc_cnt, v_t_cnt, v_ranking, v_entries, v_disc, case when v_sess.role = 'owner' then 'Maktab ma’muriyati' else v_sess.name end)
  returning id into v_arch_id;

  delete from public.appeal_messages;
  delete from public.appeals;
  delete from public.notifications;
  delete from public.entries;
  delete from public.discipline_scores;

  if v_label ~ '^\d{4}\s*[-–]\s*\d{4}$' then
    v_y1 := substring(v_label from '^(\d{4})')::integer + 1;
    v_next_year := v_y1::text || '–' || (v_y1 + 1)::text;
    update public.site_config
    set config = jsonb_set(config, '{brand,academicYear}', to_jsonb(v_next_year), true), updated_at = now();
  end if;

  if v_sess.role <> 'owner' then
    perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'academic_year_archived', 'academic_archive', v_arch_id::text, 'success', jsonb_build_object('year_label', v_label, 'entries_count', v_ent_cnt, 'discipline_count', v_disc_cnt));
  end if;
  return jsonb_build_object('ok', true, 'id', v_arch_id, 'year_label', v_label, 'next_year', v_next_year, 'entries_count', v_ent_cnt, 'discipline_count', v_disc_cnt);
end;
$$;

-- 5. Owner stealth in add_appeal_message & upsert_announcement
create or replace function public.add_appeal_message(
  p_token text, p_appeal_id bigint, p_body text, p_att_name text default null, p_att_url text default null
) returns jsonb language plpgsql security definer set search_path = public, extensions as $function$
declare
  v_sess record; v_ap public.appeals%rowtype;
  v_body text := left(trim(coalesce(p_body, '')), 2000);
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then raise exception 'Sessiya yaroqsiz'; end if;
  if length(v_body) < 1 then raise exception 'Xabar matnini kiriting'; end if;
  select * into v_ap from public.appeals where id = p_appeal_id;
  if v_ap.id is null then raise exception 'Murojaat topilmadi'; end if;
  if not (v_sess.role in ('director', 'owner', 'it_admin') or v_ap.uid = v_sess.uid or (v_sess.role = 'reviewer' and (v_ap.assigned_to = v_sess.uid or (v_ap.ind is not null and public.reviewer_can_review(v_sess.name, v_ap.ind))))) then
    raise exception 'Ushbu murojaatga javob yozish huquqi yo''q';
  end if;

  insert into public.appeal_messages(appeal_id, sender_uid, sender_name, sender_role, body, attachment_name, attachment_url)
  values (
    p_appeal_id,
    case when v_sess.role = 'owner' then null else v_sess.uid end,
    case when v_sess.role = 'owner' then 'Maktab ma’muriyati' else v_sess.name end,
    case when v_sess.role = 'owner' then 'director' else v_sess.role end,
    v_body, p_att_name, p_att_url
  );
  update public.appeals set updated_at = now() where id = p_appeal_id;

  if v_sess.uid <> v_ap.uid then
    insert into public.notifications(uid, kind, title, body, ref_type, ref_id)
    values (v_ap.uid, 'appeal_reply', 'Murojaatingizga javob keldi', left(v_ap.subject, 120), 'appeal', p_appeal_id::text || ':' || extract(epoch from now())::bigint::text)
    on conflict do nothing;
    if v_sess.role <> 'owner' then
      perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'appeal_reply', 'appeal', p_appeal_id::text, 'success', jsonb_build_object('uid', v_ap.uid));
    end if;
  end if;
  return jsonb_build_object('ok', true);
end;
$function$;

create or replace function public.upsert_announcement(p_token text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $function$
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
  if v_sess.uid is null then raise exception 'Sessiya yaroqsiz'; end if;
  if v_sess.role not in ('director', 'owner') then raise exception 'E''lonlarni faqat maktab direktori boshqara oladi'; end if;
  if length(v_title) < 3 then raise exception 'E''lon sarlavhasi kamida 3 ta belgidan iborat bo''lishi kerak'; end if;
  if v_aud not in ('all', 'teachers', 'reviewers', 'leadership', 'public') then v_aud := 'all'; end if;
  if v_prio not in ('normal', 'important', 'urgent') then v_prio := 'normal'; end if;
  if v_status not in ('draft', 'published', 'archived') then v_status := 'draft'; end if;

  if v_id is not null then
    update public.announcements
    set title = v_title, body = v_body, audience = v_aud, priority = v_prio, status = v_status, is_public = v_is_pub,
        publish_at = case when v_status = 'published' and publish_at is null then now() else publish_at end,
        expires_at = v_exp,
        attachment_name = case when p_data ? 'attachment_name' then nullif(p_data->>'attachment_name', '') else attachment_name end,
        attachment_url = case when p_data ? 'attachment_url' then nullif(p_data->>'attachment_url', '') else attachment_url end,
        updated_at = now()
    where id = v_id;
  else
    insert into public.announcements (title, body, audience, priority, status, is_public, publish_at, expires_at, attachment_name, attachment_url, author_uid, author_name)
    values (
      v_title, v_body, v_aud, v_prio, v_status, v_is_pub,
      case when v_status = 'published' then now() else null end, v_exp,
      nullif(p_data->>'attachment_name', ''), nullif(p_data->>'attachment_url', ''),
      case when v_sess.role = 'owner' then null else v_sess.uid end,
      case when v_sess.role = 'owner' then 'Maktab ma’muriyati' else v_sess.name end
    ) returning id into v_id;
  end if;

  if v_sess.role <> 'owner' then
    perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, case when v_status = 'published' then 'announcement_published' else 'announcement_saved' end, 'announcement', v_id::text, 'success', jsonb_build_object('status', v_status, 'is_public', v_is_pub, 'priority', v_prio));
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$;

-- 6. Clean stale caps & notes in scoring_config, align 7-day TTL, and enforce Ind-15 homeroom guard
update public.scoring_config
set config = jsonb_set(
  jsonb_set(
    config,
    '{indicators}',
    (select jsonb_agg(elem || jsonb_build_object('max', null)) from jsonb_array_elements(coalesce(config->'indicators', '[]'::jsonb)) elem)
  ),
  '{discipline}',
  (select jsonb_agg(elem || jsonb_build_object('note', 'D1 (+ / -)')) from jsonb_array_elements(coalesce(config->'discipline', '[]'::jsonb)) elem)
),
updated_at = now()
where id = 'default';

DO $$
DECLARE
  v_def text;
BEGIN
  SELECT pg_get_functiondef('public.auth_login(text,text,text,text,text)'::regprocedure) INTO v_def;
  IF v_def LIKE '%interval ''12 hours''%' THEN
    EXECUTE replace(v_def, 'interval ''12 hours''', 'interval ''7 days''');
  END IF;

  SELECT pg_get_functiondef('public.submit_entry(text,integer,text,integer,text,text,text,text,text)'::regprocedure) INTO v_def;
  IF v_def NOT LIKE '%p_ind = 15%' THEN
    v_def := replace(
      v_def,
      'if v_sess.role <> ''teacher'' then',
      E'if p_ind = 15 and not exists (select 1 from public.users u where u.id = v_sess.uid and coalesce(u.subject, '''') ~ ''[0-9]{1,2}\\s*[-–]'') then\n    raise exception ''15-indikator faqat sinf rahbarlari uchun mavjud'';\n  end if;\n  if v_sess.role <> ''teacher'' then'
    );
    EXECUTE v_def;
  END IF;
END $$;
