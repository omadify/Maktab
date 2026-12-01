-- ============================================================================
-- V14 MIGRATION: Allow it_admin to view and respond to all appeals/messages
-- ============================================================================

create or replace function public.get_appeals(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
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
    v_sess.role in ('director', 'it_admin')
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
$$;

create or replace function public.add_appeal_message(
  p_token text,
  p_appeal_id bigint,
  p_body text,
  p_att_name text default null,
  p_att_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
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
    v_sess.role in ('director', 'it_admin')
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
$$;

create or replace function public.update_appeal_status(
  p_token text,
  p_appeal_id bigint,
  p_status text,
  p_note text default '',
  p_escalate boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_ap public.appeals%rowtype;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'it_admin', 'reviewer') then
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
$$;

grant execute on function public.get_appeals(text) to anon, authenticated;
grant execute on function public.add_appeal_message(text, bigint, text, text, text) to anon, authenticated;
grant execute on function public.update_appeal_status(text, bigint, text, text, boolean) to anon, authenticated;
