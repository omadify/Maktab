-- ============================================================================
-- NORIN PEDAGOG REYTING PLATFORMASI — V10.0 AETHER INSTITUTIONAL UPGRADE
-- Additive, idempotent, non-destructive PostgreSQL / Supabase migration
-- Builds on top of 20261127_v4_security_monitoring.sql & 20261127_v6_platform_upgrade.sql
-- ============================================================================
-- IMPORTANT:
-- 1. Preserves all existing users, IDs, entries, scores, 26-AF rules & files.
-- 2. Adds E'lonlar (public.announcements), Public Homepage config
--    (public.institutional_settings), duplicate-submission idempotency guard,
--    authorized review reversal RPC, and anon-safe public homepage RPC.
-- 3. Default-deny RLS on all new tables; all access via SECURITY DEFINER RPCs.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. ANNOUNCEMENTS TABLE (E'lonlar — Internal & Public)
-- ----------------------------------------------------------------------------
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null,
  body text not null default '',
  audience text not null default 'all'
    check (audience in ('all', 'teachers', 'reviewers', 'leadership', 'public')),
  priority text not null default 'normal'
    check (priority in ('normal', 'important', 'urgent')),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  is_public boolean not null default false,
  publish_at timestamptz,
  expires_at timestamptz,
  attachment_name text,
  attachment_url text,
  author_uid bigint references public.users(id) on delete set null,
  author_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ix_announcements_status_pub
  on public.announcements (status, is_public, created_at desc);

alter table public.announcements enable row level security;

-- ----------------------------------------------------------------------------
-- 2. INSTITUTIONAL PUBLIC HOMEPAGE SETTINGS
-- ----------------------------------------------------------------------------
create table if not exists public.institutional_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by bigint references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.institutional_settings enable row level security;

insert into public.institutional_settings (key, value)
values (
  'public_home',
  jsonb_build_object(
    'school_name', 'Norin tuman ixtisoslashtirilgan maktabi',
    'tagline', '26-AF buyruq asosidagi pedagoglar samaradorligi va reyting platformasi',
    'intro', 'O‘qituvchilar salohiyati, o‘quvchilar yutuqlari va fan bo‘yicha faollikni shaffof, adolatli va hujjatlashtirilgan tarzda baholash ekotizimi.',
    'address', '',
    'phone', '',
    'email', '',
    'leadership_note', 'Maktab ma’muriyati va mas’ul baholovchilar kengashi'
  )
)
on conflict (key) do nothing;

-- ----------------------------------------------------------------------------
-- 3. PUBLIC HOMEPAGE RPC (Anon-safe: NEVER leaks private teacher rankings/files)
-- ----------------------------------------------------------------------------
create or replace function public.get_public_homepage_data()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_config jsonb;
  v_announcements jsonb;
  v_teachers_cnt integer;
  v_approved_cnt integer;
begin
  select value into v_config
  from public.institutional_settings
  where key = 'public_home';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'title', a.title,
    'body', a.body,
    'priority', a.priority,
    'publish_at', coalesce(a.publish_at, a.created_at),
    'author_name', a.author_name
  ) order by (a.priority = 'urgent') desc, (a.priority = 'important') desc, coalesce(a.publish_at, a.created_at) desc), '[]'::jsonb)
  into v_announcements
  from public.announcements a
  where a.status = 'published'
    and a.is_public = true
    and (a.publish_at is null or a.publish_at <= now())
    and (a.expires_at is null or a.expires_at > now());

  select count(*) into v_teachers_cnt
  from public.users
  where active = 1 and ranked = 1 and role = 'teacher';

  select count(*) into v_approved_cnt
  from public.entries
  where status = 'approved';

  return jsonb_build_object(
    'config', coalesce(v_config, '{}'::jsonb),
    'announcements', v_announcements,
    'stats', jsonb_build_object(
      'teachers_count', v_teachers_cnt,
      'approved_count', v_approved_cnt,
      'indicators_count', 15,
      'max_score', 130
    )
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. ANNOUNCEMENTS RPCs (E'lonlar)
-- ----------------------------------------------------------------------------
create or replace function public.get_announcements(p_token text)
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

  select coalesce(jsonb_agg(to_jsonb(a) order by
    (a.status = 'published') desc,
    (a.priority = 'urgent') desc,
    (a.priority = 'important') desc,
    a.created_at desc
  ), '[]'::jsonb)
  into v_rows
  from public.announcements a
  where (
    v_sess.role = 'director'
    or (
      a.status = 'published'
      and (a.publish_at is null or a.publish_at <= now())
      and (a.expires_at is null or a.expires_at > now())
      and (
        a.audience in ('all', 'public')
        or (a.audience = 'teachers' and v_sess.role = 'teacher')
        or (a.audience = 'reviewers' and v_sess.role in ('reviewer', 'director'))
        or (a.audience = 'leadership' and v_sess.role in ('director', 'reviewer', 'it_admin'))
      )
    )
  );

  return v_rows;
end;
$$;

create or replace function public.upsert_announcement(p_token text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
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
  if v_sess.role <> 'director' then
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
$$;

create or replace function public.delete_announcement(p_token text, p_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role <> 'director' then
    raise exception 'Ruxsat yo''q';
  end if;

  delete from public.announcements where id = p_id;
  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'announcement_deleted', 'announcement', p_id::text, 'success');
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.update_public_homepage_config(p_token text, p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_clean jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role <> 'director' then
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
$$;

-- ----------------------------------------------------------------------------
-- 5. HARDENED submit_entry (Idempotency / Duplicate-Click Guard) & REVERSAL RPC
-- ----------------------------------------------------------------------------
create or replace function public.submit_entry(
  p_token text,
  p_ind integer,
  p_type text,
  p_qty integer,
  p_descr text,
  p_date text,
  p_fname text default null,
  p_fpath text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_pts double precision;
  v_id bigint;
  v_clean_descr text := left(trim(coalesce(p_descr, '')), 500);
  v_dup_id bigint;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;
  if v_sess.role <> 'teacher' then
    raise exception 'Faqat pedagog yutuq kirita oladi. Mas''ullar faqat tekshiruvchi hisoblanadi.';
  end if;
  if length(v_clean_descr) < 3 then
    raise exception 'Tavsif kiritilishi shart';
  end if;
  if p_date !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Sana formati noto''g''ri';
  end if;

  -- Prevent accidental double-click duplicate submissions within 15 seconds
  select id into v_dup_id
  from public.entries
  where uid = v_sess.uid
    and ind = p_ind
    and type = p_type
    and qty = p_qty
    and date = p_date
    and descr = v_clean_descr
    and created_at > now() - interval '15 seconds'
  limit 1;

  if v_dup_id is not null then
    return jsonb_build_object('ok', true, 'id', v_dup_id, 'deduplicated', true);
  end if;

  v_pts := public.calc_authoritative_pts(p_ind, p_type, p_qty);

  insert into public.entries(uid, ind, type, qty, pts, descr, date, fname, fpath, status, note)
  values (v_sess.uid, p_ind, p_type, p_qty, v_pts, v_clean_descr, p_date, p_fname, p_fpath, 'pending', '')
  returning id into v_id;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'entry_submit', 'entry', v_id::text, 'success', jsonb_build_object('ind', p_ind, 'pts', v_pts));

  return jsonb_build_object('ok', true, 'id', v_id, 'pts', v_pts);
end;
$$;

create or replace function public.revert_entry_decision(
  p_token text,
  p_entry_id bigint,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_entry public.entries%rowtype;
  v_clean_note text := left(trim(coalesce(p_note, '')), 300);
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role <> 'director' then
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
$$;

-- ----------------------------------------------------------------------------
-- 6. STRICT EXECUTE GRANTS
-- ----------------------------------------------------------------------------
revoke all on function public.get_public_homepage_data() from public;
revoke all on function public.get_announcements(text) from public;
revoke all on function public.upsert_announcement(text, jsonb) from public;
revoke all on function public.delete_announcement(text, bigint) from public;
revoke all on function public.update_public_homepage_config(text, jsonb) from public;
revoke all on function public.revert_entry_decision(text, bigint, text) from public;

grant execute on function public.get_public_homepage_data() to anon, authenticated;
grant execute on function public.get_announcements(text) to anon, authenticated;
grant execute on function public.upsert_announcement(text, jsonb) to anon, authenticated;
grant execute on function public.delete_announcement(text, bigint) to anon, authenticated;
grant execute on function public.update_public_homepage_config(text, jsonb) to anon, authenticated;
grant execute on function public.revert_entry_decision(text, bigint, text) to anon, authenticated;

commit;
