-- v22: D1 (Ijro intizomi) ± scoring system + missing department reviewers + XIBDO rename

-- 1. Discipline scores table (RLS locked, accessed only via SECURITY DEFINER RPCs)
create table if not exists public.discipline_scores (
  id bigserial primary key,
  uid bigint not null references public.users(id) on delete cascade,
  dept_id text not null,
  dept_name text not null,
  pts numeric(8,2) not null check (pts <> 0 and pts between -200 and 200),
  reason text not null default '',
  created_by bigint references public.users(id) on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now()
);

alter table public.discipline_scores enable row level security;
revoke all on public.discipline_scores from anon, authenticated, public;

create index if not exists discipline_scores_uid_created_idx
  on public.discipline_scores (uid, created_at desc);
create index if not exists discipline_scores_created_by_idx
  on public.discipline_scores (created_by);

-- 2. RPC: add_discipline_score (owner, director, reviewer)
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
  v_target public.users%rowtype;
  v_dept_id text := left(trim(coalesce(p_dept_id, '')), 60);
  v_dept_name text := left(trim(coalesce(p_dept_name, '')), 120);
  v_reason text := left(trim(coalesce(p_reason, '')), 500);
  v_pts numeric(8,2);
  v_row public.discipline_scores%rowtype;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya muddati tugagan yoki yaroqsiz';
  end if;
  if v_sess.role not in ('owner', 'director', 'reviewer') then
    raise exception 'D1 ball qo‘yish uchun ruxsat yo‘q';
  end if;

  select * into v_target from public.users where id = p_uid;
  if v_target.id is null or v_target.role <> 'teacher' then
    raise exception 'Pedagog topilmadi';
  end if;
  if v_target.id = v_sess.uid then
    raise exception 'O‘zingizga D1 ball qo‘ya olmaysiz';
  end if;

  v_pts := round(coalesce(p_pts, 0)::numeric, 2);
  if v_pts = 0 or v_pts < -200 or v_pts > 200 then
    raise exception 'Ball -200 dan +200 gacha (noldan farqli) bo‘lishi kerak';
  end if;
  if v_dept_id = '' or v_dept_name = '' then
    raise exception 'D1 bo‘limini tanlang';
  end if;
  if length(v_reason) < 3 then
    raise exception 'Kamida 3 ta belgidan iborat sabab/izoh kiriting';
  end if;

  insert into public.discipline_scores (uid, dept_id, dept_name, pts, reason, created_by, created_by_name)
  values (
    v_target.id,
    v_dept_id,
    v_dept_name,
    v_pts,
    v_reason,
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
    perform public._log_activity(
      v_sess.uid, v_sess.name, v_sess.role,
      'discipline_score_added', 'discipline_score', v_row.id::text, 'success',
      jsonb_build_object('target_uid', v_target.id, 'dept', v_dept_name, 'pts', v_pts)
    );
  end if;

  return jsonb_build_object('ok', true, 'row', to_jsonb(v_row));
end;
$$;

-- 3. RPC: delete_discipline_score (owner, director, or creator reviewer)
create or replace function public.delete_discipline_score(
  p_token text,
  p_id bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_row public.discipline_scores%rowtype;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya muddati tugagan yoki yaroqsiz';
  end if;

  select * into v_row from public.discipline_scores where id = p_id for update;
  if v_row.id is null then
    raise exception 'D1 yozuvi topilmadi';
  end if;

  if v_sess.role not in ('owner', 'director') and v_row.created_by is distinct from v_sess.uid then
    raise exception 'Bu D1 yozuvini o‘chirish uchun ruxsat yo‘q';
  end if;

  delete from public.discipline_scores where id = p_id;

  if v_sess.role <> 'owner' then
    perform public._log_activity(
      v_sess.uid, v_sess.name, v_sess.role,
      'discipline_score_deleted', 'discipline_score', p_id::text, 'success',
      jsonb_build_object('target_uid', v_row.uid, 'dept', v_row.dept_name, 'pts', v_row.pts)
    );
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.add_discipline_score(text, bigint, text, text, numeric, text) to anon, authenticated;
grant execute on function public.delete_discipline_score(text, bigint) to anon, authenticated;

-- 4. Update get_workspace_data to include discipline_scores
create or replace function public.get_workspace_data(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $function$
declare
  v_sess record;
  v_me_row public.users%rowtype;
  v_users jsonb;
  v_entries jsonb;
  v_disc jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya muddati tugagan yoki yaroqsiz';
  end if;

  select * into v_me_row from public.users where id = v_sess.uid;

  if v_sess.role in ('director', 'owner', 'it_admin', 'reviewer') then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id, 'login', u.login, 'name', u.name, 'subject', u.subject,
      'role', u.role, 'ranked', u.ranked, 'active', u.active,
      'must_change', u.must_change, 'created', u.created,
      'last_login_at', u.last_login_at, 'last_active_at', u.last_active_at,
      'bio', u.bio, 'avatar_url', u.avatar_url,
      'cover_style', u.cover_style, 'cover_url', u.cover_url,
      'phone', case when u.id = v_sess.uid or u.contact_public or v_sess.role in ('director', 'owner') then u.phone else '' end,
      'telegram_handle', case when u.id = v_sess.uid or u.contact_public or v_sess.role in ('director', 'owner') then u.telegram_handle else '' end,
      'contact_public', u.contact_public
    ) order by u.id asc), '[]'::jsonb)
    into v_users
    from public.users u
    where u.role <> 'owner' and lower(u.login) <> 'owner';
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id,
      'login', case when u.id = v_sess.uid then u.login else '' end,
      'name', u.name,
      'subject', u.subject,
      'role', u.role,
      'ranked', u.ranked,
      'active', u.active,
      'must_change', case when u.id = v_sess.uid then u.must_change else 0 end,
      'created', u.created,
      'bio', u.bio,
      'avatar_url', u.avatar_url,
      'cover_style', u.cover_style,
      'cover_url', u.cover_url,
      'phone', case when u.id = v_sess.uid or u.contact_public then u.phone else '' end,
      'telegram_handle', case when u.id = v_sess.uid or u.contact_public then u.telegram_handle else '' end,
      'contact_public', u.contact_public
    ) order by u.id asc), '[]'::jsonb)
    into v_users
    from public.users u
    where u.role <> 'owner'
      and lower(u.login) <> 'owner'
      and (u.id = v_sess.uid or (u.active = 1 and u.ranked = 1));
  end if;

  if v_sess.role in ('director', 'owner') then
    select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]'::jsonb)
    into v_entries
    from public.entries e;
  elsif v_sess.role = 'reviewer' then
    select coalesce(jsonb_agg(to_jsonb(e) order by e.id desc), '[]'::jsonb)
    into v_entries
    from public.entries e
    where e.uid = v_sess.uid or e.status = 'approved' or public.reviewer_can_review(v_sess.name, e.ind);
  elsif v_sess.role = 'it_admin' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'uid', e.uid, 'ind', e.ind, 'type', e.type, 'qty', e.qty,
      'pts', e.pts, 'descr', e.descr, 'date', e.date, 'status', e.status, 'created', e.created
    ) order by e.id desc), '[]'::jsonb)
    into v_entries
    from public.entries e
    where e.status = 'approved';
  else
    select coalesce(jsonb_agg(
      case
        when e.uid = v_sess.uid then to_jsonb(e)
        else jsonb_build_object(
          'id', e.id, 'uid', e.uid, 'ind', e.ind, 'type', e.type, 'qty', e.qty,
          'pts', e.pts, 'descr', e.descr, 'date', e.date, 'status', e.status, 'created', e.created
        )
      end
      order by e.id desc
    ), '[]'::jsonb)
    into v_entries
    from public.entries e
    where e.uid = v_sess.uid or e.status = 'approved';
  end if;

  select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at desc, d.id desc), '[]'::jsonb)
  into v_disc
  from public.discipline_scores d;

  return jsonb_build_object(
    'me', jsonb_build_object(
      'id', v_me_row.id, 'login', v_me_row.login, 'name', v_me_row.name,
      'subject', v_me_row.subject, 'role', v_me_row.role, 'ranked', v_me_row.ranked,
      'active', v_me_row.active, 'must_change', v_me_row.must_change,
      'created', v_me_row.created, 'bio', v_me_row.bio, 'avatar_url', v_me_row.avatar_url,
      'cover_style', v_me_row.cover_style, 'cover_url', v_me_row.cover_url,
      'phone', v_me_row.phone, 'telegram_handle', v_me_row.telegram_handle,
      'contact_public', v_me_row.contact_public,
      'preferences', coalesce(v_me_row.preferences, '{}'::jsonb)
    ),
    'users', v_users,
    'entries', v_entries,
    'discipline_scores', v_disc
  );
end;
$function$;

-- 5. Fix XIBAO -> XIBDO in live scoring_config
update public.scoring_config
set config = jsonb_set(
  config,
  '{discipline}',
  (
    select jsonb_agg(
      case
        when elem->>'id' = 'xibao' or elem->>'name' ilike '%XIBAO%'
          then elem || jsonb_build_object('name', 'XIBDO‘', 'note', 'D1 (+ / -)')
        else elem
      end
    )
    from jsonb_array_elements(coalesce(config->'discipline', '[]'::jsonb)) as elem
  )
),
updated_at = now()
where config ? 'discipline';

-- 6. Add missing D1 department reviewer accounts (Kadrlar bo‘limi, XIBDO‘, Kutubxona)
insert into public.users (login, pw, pw_hash, name, subject, role, ranked, active, must_change, created)
values
  ('kadrlar', '', crypt('Kadrlar#2026', gen_salt('bf', 10)), 'Kadrlar bo‘limi', 'Kadrlar bo‘limi (D1)', 'reviewer', 0, 1, 1, extract(epoch from now())::bigint),
  ('xibdo', '', crypt('Xibdo#2026', gen_salt('bf', 10)), 'XIBDO‘', 'Xo‘jalik ishlari (D1)', 'reviewer', 0, 1, 1, extract(epoch from now())::bigint),
  ('kutubxona', '', crypt('Kutubxona#2026', gen_salt('bf', 10)), 'Kutubxona', 'Axborot-resurs markazi (D1)', 'reviewer', 0, 1, 1, extract(epoch from now())::bigint)
on conflict (login) do nothing;
