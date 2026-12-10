-- v23: D1 reviewer department scoping + Academic Year Archive system

-- 1. Helper: check if a reviewer is allowed to score a given D1 department
create or replace function public.reviewer_can_score_d1(
  p_role text,
  p_login text,
  p_name text,
  p_subject text,
  p_dept_id text,
  p_dept_name text
)
returns boolean
language plpgsql
immutable
as $$
declare
  v_ctx text := lower(coalesce(p_login, '') || ' ' || coalesce(p_name, '') || ' ' || coalesce(p_subject, ''));
  v_dept text := lower(coalesce(p_dept_id, '') || ' ' || coalesce(p_dept_name, ''));
begin
  if p_role in ('owner', 'director') then
    return true;
  end if;
  if p_role <> 'reviewer' then
    return false;
  end if;

  if v_dept like '%kadr%' then
    return v_ctx like '%kadr%';
  elsif v_dept like '%xib%' then
    return v_ctx like '%xib%' or v_ctx like '%xo‘jalik%' or v_ctx like '%xojalik%';
  elsif v_dept like '%mmib%' then
    return v_ctx like '%mmib%' or v_ctx like '%ma’naviy%' or v_ctx like '%manaviy%';
  elsif v_dept like '%oib%' or v_dept like '%o‘ib%' then
    return v_ctx like '%oib%' or v_ctx like '%o‘ib%' or v_ctx like '%metodist%';
  elsif v_dept like '%kutub%' then
    return v_ctx like '%kutub%' or v_ctx like '%axborot-resurs%';
  elsif v_dept like '%sinf%' then
    return v_ctx like '%mmib%' or v_ctx like '%oib%' or v_ctx like '%o‘ib%';
  end if;
  return true;
end;
$$;

-- 2. Harden add_discipline_score with department scoping
create or replace function public.add_discipline_score(
  p_token text,
  p_uid bigint,
  p_dept_id text,
  p_dept_name text,
  p_pts numeric,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_actor public.users%rowtype;
  v_target public.users%rowtype;
  v_dept_id text := left(trim(coalesce(p_dept_id, '')), 60);
  v_dept_name text := left(trim(coalesce(p_dept_name, '')), 120);
  v_reason text := left(trim(coalesce(p_reason, '')), 500);
  v_pts numeric(8,2);
  v_row public.discipline_scores%rowtype;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then raise exception 'Sessiya muddati tugagan yoki yaroqsiz'; end if;
  if v_sess.role not in ('owner', 'director', 'reviewer') then raise exception 'D1 ball qo‘yish uchun ruxsat yo‘q'; end if;

  select * into v_actor from public.users where id = v_sess.uid;
  if not public.reviewer_can_score_d1(v_sess.role, v_actor.login, v_actor.name, v_actor.subject, v_dept_id, v_dept_name) then
    raise exception 'Siz faqat o‘z mas’ul bo‘limingiz nomidan D1 ball qo‘ya olasiz';
  end if;

  select * into v_target from public.users where id = p_uid;
  if v_target.id is null or v_target.role <> 'teacher' then raise exception 'Pedagog topilmadi'; end if;
  if v_target.id = v_sess.uid then raise exception 'O‘zingizga D1 ball qo‘ya olmaysiz'; end if;

  v_pts := round(coalesce(p_pts, 0)::numeric, 2);
  if v_pts = 0 or v_pts < -200 or v_pts > 200 then raise exception 'Ball -200 dan +200 gacha (noldan farqli) bo‘lishi kerak'; end if;
  if v_dept_id = '' or v_dept_name = '' then raise exception 'D1 bo‘limini tanlang'; end if;
  if length(v_reason) < 3 then raise exception 'Kamida 3 ta belgidan iborat sabab/izoh kiriting'; end if;

  insert into public.discipline_scores (uid, dept_id, dept_name, pts, reason, created_by, created_by_name)
  values (
    v_target.id, v_dept_id, v_dept_name, v_pts, v_reason,
    case when v_sess.role = 'owner' then null else v_sess.uid end,
    case when v_sess.role = 'owner' then 'Maktab ma’muriyati' else v_sess.name end
  )
  returning * into v_row;

  insert into public.notifications (uid, title, body, kind, ref_id)
  values (
    v_target.id,
    case when v_pts > 0 then 'D1: +' || v_pts || ' ball qo‘shildi' else 'D1: ' || v_pts || ' ball ayirildi' end,
    v_dept_name || ': ' || v_reason,
    case when v_pts > 0 then 'success' else 'warning' end,
    'd1:' || v_row.id
  );

  if v_sess.role <> 'owner' then
    perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'discipline_score_added', 'discipline_score', v_row.id::text, 'success', jsonb_build_object('target_uid', v_target.id, 'dept', v_dept_name, 'pts', v_pts));
  end if;
  return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
end;
$$;

-- 3. Academic Year Archives table (RLS locked)
create table if not exists public.academic_archives (
  id bigserial primary key,
  year_label text not null,
  entries_count integer not null default 0,
  discipline_count integer not null default 0,
  teachers_count integer not null default 0,
  ranking_snapshot jsonb not null default '[]'::jsonb,
  entries_snapshot jsonb not null default '[]'::jsonb,
  discipline_snapshot jsonb not null default '[]'::jsonb,
  archived_by_name text not null default '',
  created_at timestamptz not null default now()
);

alter table public.academic_archives enable row level security;
revoke all on public.academic_archives from anon, authenticated, public;

create index if not exists academic_archives_created_idx
  on public.academic_archives (created_at desc);

-- 4. RPC: get_academic_archives (staff only)
create or replace function public.get_academic_archives(p_token text)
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
  if v_sess.uid is null then raise exception 'Sessiya muddati tugagan yoki yaroqsiz'; end if;
  if v_sess.role not in ('owner', 'director', 'it_admin', 'reviewer') then
    raise exception 'Arxivni ko‘rish uchun ruxsat yo‘q';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'year_label', a.year_label,
    'entries_count', a.entries_count,
    'discipline_count', a.discipline_count,
    'teachers_count', a.teachers_count,
    'ranking_snapshot', a.ranking_snapshot,
    'archived_by_name', a.archived_by_name,
    'created_at', a.created_at
  ) order by a.created_at desc), '[]'::jsonb)
  into v_rows
  from public.academic_archives a;

  return jsonb_build_object('ok', true, 'archives', v_rows);
end;
$$;

-- 5. RPC: archive_academic_year (owner or director only — atomic snapshot + reset)
create or replace function public.archive_academic_year(
  p_token text,
  p_year_label text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_label text := left(trim(coalesce(p_year_label, '')), 60);
  v_entries jsonb;
  v_disc jsonb;
  v_ranking jsonb;
  v_ent_cnt integer := 0;
  v_disc_cnt integer := 0;
  v_t_cnt integer := 0;
  v_arch_id bigint;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then raise exception 'Sessiya muddati tugagan yoki yaroqsiz'; end if;
  if v_sess.role not in ('owner', 'director') then
    raise exception 'O‘quv yilini arxivlash faqat Direktor yoki Owner uchun ruxsat etilgan';
  end if;
  if length(v_label) < 4 then
    raise exception 'O‘quv yili nomini kiriting (masalan: 2025-2026)';
  end if;

  select count(*), coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]'::jsonb)
  into v_ent_cnt, v_entries
  from public.entries e;

  select count(*), coalesce(jsonb_agg(to_jsonb(d) order by d.id desc), '[]'::jsonb)
  into v_disc_cnt, v_disc
  from public.discipline_scores d;

  select count(*) into v_t_cnt
  from public.users where role = 'teacher' and active = 1 and ranked = 1;

  with t_scores as (
    select
      u.id,
      u.name,
      u.subject,
      coalesce((select round(sum(e.pts)::numeric, 2) from public.entries e where e.uid = u.id and e.status = 'approved'), 0) as entry_pts,
      coalesce((select round(sum(d.pts)::numeric, 2) from public.discipline_scores d where d.uid = u.id), 0) as d1_pts
    from public.users u
    where u.role = 'teacher' and u.active = 1 and u.ranked = 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'name', name,
    'subject', subject,
    'entry_pts', entry_pts,
    'd1_pts', d1_pts,
    'total', round((entry_pts + d1_pts)::numeric, 2)
  ) order by (entry_pts + d1_pts) desc, name asc), '[]'::jsonb)
  into v_ranking
  from t_scores;

  insert into public.academic_archives (
    year_label, entries_count, discipline_count, teachers_count,
    ranking_snapshot, entries_snapshot, discipline_snapshot, archived_by_name
  ) values (
    v_label, v_ent_cnt, v_disc_cnt, v_t_cnt,
    v_ranking, v_entries, v_disc,
    case when v_sess.role = 'owner' then 'Maktab ma’muriyati' else v_sess.name end
  )
  returning id into v_arch_id;

  -- Reset active entries & D1 scores for the new academic year
  delete from public.entries;
  delete from public.discipline_scores;

  if v_sess.role <> 'owner' then
    perform public._log_activity(
      v_sess.uid, v_sess.name, v_sess.role,
      'academic_year_archived', 'academic_archive', v_arch_id::text, 'success',
      jsonb_build_object('year_label', v_label, 'entries_count', v_ent_cnt, 'discipline_count', v_disc_cnt)
    );
  end if;

  return jsonb_build_object('ok', true, 'id', v_arch_id, 'year_label', v_label, 'entries_count', v_ent_cnt, 'discipline_count', v_disc_cnt);
end;
$$;

grant execute on function public.get_academic_archives(text) to anon, authenticated;
grant execute on function public.archive_academic_year(text, text) to anon, authenticated;
