-- ============================================================================
-- V20 MIGRATION: Full Security Hardening, Storage Lockdown, Indexes & RPC Fixes
-- ============================================================================

-- 1. Lock down Supabase Storage `proofs` bucket (block unauthenticated DELETE/OVERWRITE & limit size/MIME)
drop policy if exists "Allow all on proofs" on storage.objects;

update storage.buckets
set file_size_limit = 15728640,
    allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
where id = 'proofs';

-- 2. Revoke residual TRUNCATE / REFERENCES / TRIGGER grants on public tables & internal helper
revoke all on public.announcements, public.institutional_settings,
              public.scoring_config, public.site_config
from anon, authenticated, public;

revoke execute on function public.calc_authoritative_pts(integer, text, integer)
from public, anon, authenticated;

-- 3. Private rate-limit table (protects ALL accounts including stealth owner without leaking to monitoring)
create table if not exists public.auth_rate_limits (
  id bigserial primary key,
  login text not null,
  created_at timestamptz not null default now()
);
alter table public.auth_rate_limits enable row level security;
drop policy if exists "auth_rate_limits_no_direct_access" on public.auth_rate_limits;
create policy "auth_rate_limits_no_direct_access" on public.auth_rate_limits
  for all using (false) with check (false);
revoke all on public.auth_rate_limits from anon, authenticated, public;
create index if not exists ix_auth_rate_limits_login_time on public.auth_rate_limits (login, created_at desc);

-- 4. Missing FK on entries.rev + 9 unindexed FKs + 5 high-value query indexes
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'entries_rev_fkey') then
    alter table public.entries
      add constraint entries_rev_fkey foreign key (rev) references public.users(id) on delete set null;
  end if;
end $$;

create index if not exists ix_announcements_author_uid on public.announcements (author_uid);
create index if not exists ix_appeal_messages_sender_uid on public.appeal_messages (sender_uid);
create index if not exists ix_appeals_assigned_to on public.appeals (assigned_to) where assigned_to is not null;
create index if not exists ix_appeals_entry_id on public.appeals (entry_id) where entry_id is not null;
create index if not exists ix_dev_tasks_uid on public.development_tasks (uid);
create index if not exists ix_inst_settings_updated_by on public.institutional_settings (updated_by);
create index if not exists ix_login_history_uid on public.login_history (uid) where uid is not null;
create index if not exists ix_scoring_config_updated_by on public.scoring_config (updated_by);
create index if not exists ix_site_config_updated_by on public.site_config (updated_by);

create index if not exists ix_entries_rev on public.entries (rev) where rev is not null;
create index if not exists ix_entries_status_id on public.entries (status, id desc);
create index if not exists ix_users_lower_login on public.users (lower(login));
create index if not exists ix_user_sessions_active on public.user_sessions (uid, expires_at) where revoked_at is null;
create index if not exists ix_activity_logs_meta_uid on public.activity_logs ((metadata->>'uid'), created_at desc)
  where action in ('entry_approved', 'entry_rejected', 'entry_reverted', 'appeal_status_changed', 'appeal_reply');

-- 5. Data integrity CHECK constraints (idempotent)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'users_role_check') then
    alter table public.users add constraint users_role_check check (role in ('teacher', 'reviewer', 'it_admin', 'director', 'owner'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'users_active_check') then
    alter table public.users add constraint users_active_check check (active in (0, 1));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'users_ranked_check') then
    alter table public.users add constraint users_ranked_check check (ranked in (0, 1));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'users_must_change_check') then
    alter table public.users add constraint users_must_change_check check (must_change in (0, 1));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entries_status_check') then
    alter table public.entries add constraint entries_status_check check (status in ('pending', 'approved', 'rejected'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entries_qty_check') then
    alter table public.entries add constraint entries_qty_check check (qty between 1 and 50);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'entries_pts_check') then
    alter table public.entries add constraint entries_pts_check check (pts >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'dev_tasks_title_nonempty') then
    alter table public.development_tasks add constraint dev_tasks_title_nonempty check (length(trim(title)) >= 1);
  end if;
end $$;

-- 6. Hardened auth_login: rate-limits ALL accounts (including owner) without lockout extension DoS + prunes old sessions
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
  -- Opportunistic pruning of stale rate limits & expired sessions
  delete from public.auth_rate_limits where created_at < now() - interval '1 hour';
  delete from public.user_sessions
  where (expires_at < now() - interval '7 days')
     or (revoked_at is not null and revoked_at < now() - interval '7 days');

  select count(*) into v_fails
  from public.auth_rate_limits
  where login = v_login
    and created_at > now() - interval '10 minutes';

  if v_fails >= 5 then
    return jsonb_build_object('ok', false, 'error', 'Juda ko''p noto''g''ri urinish. 10 daqiqadan keyin qayta urining.');
  end if;

  select * into v_user
  from public.users
  where lower(login) = v_login
  limit 1;

  if v_user.id is null or v_user.active <> 1 then
    insert into public.auth_rate_limits(login) values (v_login);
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
  end if;

  if not v_valid then
    insert into public.auth_rate_limits(login) values (v_login);
    if v_user.role <> 'owner' then
      insert into public.login_history(uid, login, user_name, role, success, failure_reason, device_type, browser, os)
      values (v_user.id, v_login, v_user.name, v_user.role, false, 'invalid_password', p_device, p_browser, p_os);
      perform public._log_activity(v_user.id, v_user.name, v_user.role, 'login_failed', 'user', v_login, 'failed');
    end if;
    return jsonb_build_object('ok', false, 'error', 'Login yoki parol noto''g''ri.');
  end if;

  delete from public.auth_rate_limits where login = v_login;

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
      'created', v_user.created,
      'last_login_at', v_user.last_login_at,
      'bio', v_user.bio,
      'avatar_url', v_user.avatar_url,
      'cover_style', v_user.cover_style,
      'cover_url', v_user.cover_url,
      'phone', v_user.phone,
      'telegram_handle', v_user.telegram_handle,
      'contact_public', v_user.contact_public,
      'preferences', coalesce(v_user.preferences, '{}'::jsonb)
    )
  );
end;
$function$;

-- 7. auth_change_password: enforce 8..72 len & revoke all OTHER active sessions
create or replace function public.auth_change_password(p_token text, p_old_pw text, p_new_pw text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_user public.users%rowtype;
  v_valid boolean := false;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    return jsonb_build_object('ok', false, 'error', 'Sessiya yaroqsiz.');
  end if;
  if length(coalesce(p_new_pw, '')) < 8 or length(coalesce(p_new_pw, '')) > 72 then
    return jsonb_build_object('ok', false, 'error', 'Yangi parol 8 dan 72 belgigacha bo''lishi kerak.');
  end if;

  select * into v_user from public.users where id = v_sess.uid;
  if coalesce(v_user.must_change, 0) = 1 then
    v_valid := true;
  elsif v_user.pw_hash is not null then
    v_valid := (v_user.pw_hash = crypt(coalesce(p_old_pw, ''), v_user.pw_hash));
  end if;

  if not v_valid then
    return jsonb_build_object('ok', false, 'error', 'Joriy parol noto''g''ri.');
  end if;

  update public.users
  set pw_hash = crypt(p_new_pw, gen_salt('bf', 10)),
      pw = '',
      must_change = 0,
      updated_at = now()
  where id = v_sess.uid;

  update public.user_sessions
  set revoked_at = now()
  where uid = v_sess.uid
    and id <> v_sess.session_id
    and revoked_at is null;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'password_change', 'user', v_sess.login, 'success');
  return jsonb_build_object('ok', true);
end;
$$;

-- 8. Stealth heartbeat_presence: never touch users/user_presence for owner
create or replace function public.heartbeat_presence(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_cnt integer;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    return jsonb_build_object('ok', false);
  end if;

  update public.user_sessions set last_seen_at = now() where id = v_sess.session_id;
  if v_sess.role = 'owner' then
    return jsonb_build_object('ok', true);
  end if;

  update public.users set last_active_at = now() where id = v_sess.uid;
  select count(*) into v_cnt
  from public.user_sessions
  where uid = v_sess.uid and revoked_at is null and expires_at > now();

  insert into public.user_presence(uid, last_seen_at, active_sessions, updated_at)
  values (v_sess.uid, now(), v_cnt, now())
  on conflict (uid) do update
  set last_seen_at = now(), active_sessions = v_cnt, updated_at = now();

  return jsonb_build_object('ok', true, 'active_sessions', v_cnt);
end;
$$;

-- 9. Hardened get_monitoring_data (clamped limit + live active_sessions count)
create or replace function public.get_monitoring_data(p_token text, p_limit integer default 150)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_sess record;
  v_lim integer := greatest(1, least(coalesce(p_limit, 150), 300));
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
    limit v_lim
  ) a;

  select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at desc), '[]'::jsonb)
  into v_logins
  from (
    select * from public.login_history
    where coalesce(role, '') <> 'owner' and lower(coalesce(login, '')) <> 'owner'
    order by created_at desc
    limit v_lim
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
    'active_sessions', (
      select count(*)::int from public.user_sessions s
      where s.uid = u.id and s.revoked_at is null and s.expires_at > now()
    )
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

-- 10. Hardened get_my_activity (clamped limit + safe text comparison + include entry_reverted)
create or replace function public.get_my_activity(p_token text, p_limit integer default 120)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_lim integer := greatest(1, least(coalesce(p_limit, 120), 250));
  v_rows jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;

  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.activity_logs al
    where al.actor_uid = v_sess.uid
       or (
         al.action in ('entry_approved', 'entry_rejected', 'entry_reverted', 'appeal_status_changed', 'appeal_reply')
         and al.metadata->>'uid' = v_sess.uid::text
       )
    order by al.created_at desc
    limit v_lim
  ) a;

  return v_rows;
end;
$$;

-- 11. Hardened review_entry_atomic (enforce pending-only + catch unique_violation + unique notification ref_id)
create or replace function public.review_entry_atomic(p_token text, p_entry_id bigint, p_status text, p_note text default ''::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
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

  if v_entry.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'Bu ariza bo''yicha qaror allaqachon qabul qilingan. O''zgartirish uchun direktor qarorni bekor qilishi kerak.');
  end if;

  if v_sess.role = 'reviewer' then
    if not public.reviewer_can_review(v_sess.name, v_entry.ind) then
      raise exception 'Ushbu indikator sizga biriktirilmagan';
    end if;
    if v_entry.uid = v_sess.uid then
      raise exception 'O''z yutug''ingizni tasdiqlay olmaysiz';
    end if;
  end if;

  begin
    update public.entries
    set status = p_status,
        note = left(coalesce(p_note, ''), 300),
        rev = v_sess.uid,
        reviewed_at = now()
    where id = p_entry_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Bu hujjat boshqa faol arizada allaqachon tasdiqlangan.');
  end;

  get diagnostics v_updated = row_count;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'entry_' || p_status, 'entry', p_entry_id::text, 'success', jsonb_build_object('ind', v_entry.ind, 'uid', v_entry.uid));

  insert into public.notifications(uid, kind, title, body, ref_type, ref_id)
  values (
    v_entry.uid,
    'entry_' || p_status,
    case when p_status = 'approved' then 'Yutuq tasdiqlandi (+' || v_entry.pts || ' ball)' else 'Yutuq rad etildi' end,
    coalesce(nullif(trim(p_note), ''), v_entry.type),
    'entry',
    p_entry_id::text || ':' || extract(epoch from now())::bigint::text
  )
  on conflict do nothing;

  return jsonb_build_object('ok', v_updated > 0);
end;
$function$;

-- 12. Hardened revert_entry_decision (catch unique_violation + notify teacher)
create or replace function public.revert_entry_decision(p_token text, p_entry_id bigint, p_note text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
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

  begin
    update public.entries
    set status = 'pending',
        note = v_clean_note,
        rev = v_sess.uid,
        reviewed_at = now()
    where id = p_entry_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'Bu hujjat qayta yuklangan faol arizada mavjud, shuning uchun bekor qilib bo''lmaydi.');
  end;

  perform public._log_activity(
    v_sess.uid, v_sess.name, v_sess.role,
    'entry_reverted', 'entry', p_entry_id::text, 'success',
    jsonb_build_object('prev_status', v_entry.status, 'uid', v_entry.uid, 'ind', v_entry.ind, 'reason', v_clean_note)
  );

  insert into public.notifications(uid, kind, title, body, ref_type, ref_id)
  values (
    v_entry.uid,
    'entry_reverted',
    'Ariza qayta tekshiruvga yuborildi',
    v_clean_note,
    'entry',
    p_entry_id::text || ':rev:' || extract(epoch from now())::bigint::text
  )
  on conflict do nothing;

  return jsonb_build_object('ok', true);
end;
$function$;

-- 13. Hardened delete_entry_safe (FOR UPDATE lock + metadata snapshot)
create or replace function public.delete_entry_safe(p_token text, p_entry_id bigint)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_sess record;
  v_entry public.entries%rowtype;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;
  select * into v_entry from public.entries where id = p_entry_id for update;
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
  perform public._log_activity(
    v_sess.uid, v_sess.name, v_sess.role, 'entry_delete', 'entry', p_entry_id::text, 'success',
    jsonb_build_object('uid', v_entry.uid, 'ind', v_entry.ind, 'pts', v_entry.pts, 'status', v_entry.status)
  );
  return jsonb_build_object('ok', true, 'fpath', v_entry.fpath);
end;
$function$;

-- 14. Hardened submit_entry (advisory lock, real date check, URL prefix check, SHA-256 hash check, unique_violation guard)
create or replace function public.submit_entry(
  p_token text,
  p_ind integer,
  p_type text,
  p_qty integer,
  p_descr text,
  p_date text,
  p_fname text default null,
  p_fpath text default null,
  p_file_hash text default null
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
  v_clean_fname text := nullif(left(trim(coalesce(p_fname, '')), 180), '');
  v_clean_fpath text := nullif(left(trim(coalesce(p_fpath, '')), 500), '');
  v_clean_hash text := nullif(lower(trim(coalesce(p_file_hash, ''))), '');
  v_dup_id bigint;
  v_date_check date;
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
  begin
    v_date_check := p_date::date;
  exception when others then
    raise exception 'Kalendar sanasi noto''g''ri';
  end;

  if v_clean_fpath is not null and v_clean_fpath !~ '^https://melqpmfjwqivylnmucwc\.supabase\.co/storage/v1/object/public/proofs/' then
    raise exception 'Hujjat havolasi noto''g''ri manzilda';
  end if;
  if v_clean_hash is not null and v_clean_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Fayl xesh formati noto''g''ri';
  end if;

  perform pg_advisory_xact_lock(v_sess.uid);

  if v_clean_hash is not null then
    select id into v_dup_id
    from public.entries
    where file_hash = v_clean_hash
      and status <> 'rejected'
    limit 1;
    if v_dup_id is not null then
      raise exception 'Bu tasdiqlovchi hujjat avval yuklangan (dublikat fayl).';
    end if;
  end if;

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

  begin
    insert into public.entries(uid, ind, type, qty, pts, descr, date, fname, fpath, file_hash, status, note)
    values (v_sess.uid, p_ind, p_type, p_qty, v_pts, v_clean_descr, p_date, v_clean_fname, v_clean_fpath, v_clean_hash, 'pending', '')
    returning id into v_id;
  exception when unique_violation then
    raise exception 'Bu tasdiqlovchi hujjat avval yuklangan (dublikat fayl).';
  end;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'entry_submit', 'entry', v_id::text, 'success', jsonb_build_object('ind', p_ind, 'pts', v_pts));

  return jsonb_build_object('ok', true, 'id', v_id, 'pts', v_pts);
end;
$$;

-- 15. Hardened calc_authoritative_pts (no stale fallback when scoring_config defines the indicator!) & validated save_scoring_config
create or replace function public.calc_authoritative_pts(p_ind integer, p_type text, p_qty integer)
returns double precision
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_cfg jsonb;
  v_ind_obj jsonb;
  v_type_arr jsonb;
  v_unit double precision := null;
begin
  if p_qty is null or p_qty < 1 or p_qty > 50 then
    raise exception 'Miqdor 1 dan 50 gacha bo''lishi kerak';
  end if;

  select config into v_cfg from public.scoring_config where id = 'default';

  if v_cfg is not null and jsonb_typeof(v_cfg -> 'indicators') = 'array' then
    select elem into v_ind_obj
    from jsonb_array_elements(v_cfg -> 'indicators') as elem
    where (elem ->> 'id')::integer = p_ind
    limit 1;

    if v_ind_obj is not null and jsonb_typeof(v_ind_obj -> 'types') = 'array' then
      select t into v_type_arr
      from jsonb_array_elements(v_ind_obj -> 'types') as t
      where (t ->> 0) = p_type
      limit 1;

      if v_type_arr is not null then
        v_unit := (v_type_arr ->> 1)::double precision;
        if v_unit is null or v_unit < 0 or v_unit > 200 then
          raise exception 'Ball qiymati noto''g''ri';
        end if;
        return round((v_unit * p_qty)::numeric, 2)::double precision;
      else
        raise exception 'Indikator % uchun tanlangan tur mavjud emas', p_ind;
      end if;
    end if;
  end if;

  case p_ind
    when 1 then
      case p_type
        when 'DSc / professor' then v_unit := 10;
        when 'PhD / dotsent' then v_unit := 8;
        when 'TOP–1000 OTM diplomi' then v_unit := 6;
        else raise exception 'Indikator 1 uchun noto''g''ri tur';
      end case;
    when 2 then
      case p_type
        when 'Oliy toifa' then v_unit := 5;
        when 'Birinchi toifa' then v_unit := 4;
        when 'Ikkinchi toifa' then v_unit := 3;
        else raise exception 'Indikator 2 uchun noto''g''ri tur';
      end case;
    when 3, 4 then
      case p_type
        when 'Xalqaro sertifikat (B2)' then v_unit := 4;
        when 'Xalqaro sertifikat (C1)' then v_unit := 5;
        when 'Xalqaro sertifikat (C2)' then v_unit := 6;
        when 'Ingliz tili (CEFR) — B1' then v_unit := 2;
        when 'Ingliz tili (CEFR) — B2' then v_unit := 4;
        when 'Ingliz tili (CEFR) — C1' then v_unit := 5;
        when 'Milliy sertifikat (C)' then v_unit := 1;
        when 'Milliy sertifikat (C+)' then v_unit := 2;
        when 'Milliy sertifikat (B)' then v_unit := 3;
        when 'Milliy sertifikat (B+)' then v_unit := 4;
        when 'Milliy sertifikat (A)' then v_unit := 5;
        when 'Milliy sertifikat (A+)' then v_unit := 6;
        when 'Xalqaro sertifikat' then v_unit := 5;
        when 'Milliy sertifikat' then v_unit := 3;
        else raise exception 'Indikator % uchun noto''g''ri tur', p_ind;
      end case;
    when 5 then
      case p_type
        when 'Stajirovka' then v_unit := 3;
        when 'Malaka oshirish kursi' then v_unit := 2;
        else raise exception 'Indikator 5 uchun noto''g''ri tur';
      end case;
    when 6 then
      case p_type
        when 'Xalqaro g‘olib' then v_unit := 5;
        when 'Respublika g‘olibi' then v_unit := 4;
        when 'Viloyat g‘olibi' then v_unit := 2;
        when 'Pedagog sifatida ishtirok' then v_unit := 1;
        else raise exception 'Indikator 6 uchun noto''g''ri tur';
      end case;
    when 7 then
      case p_type
        when 'Metodik qo‘llanma' then v_unit := 4;
        when 'Ilmiy maqola' then v_unit := 2;
        when 'Videodars' then v_unit := 2;
        when 'Ommalashtirilgan tajriba' then v_unit := 2;
        else raise exception 'Indikator 7 uchun noto''g''ri tur';
      end case;
    when 14 then
      case p_type
        when 'Xalqaro g‘olib' then v_unit := 5;
        when 'Respublika g‘olibi' then v_unit := 3;
        when 'Viloyat g‘olibi' then v_unit := 2;
        when 'Ishtirokchi' then v_unit := 1;
        else raise exception 'Indikator 14 uchun noto''g''ri tur';
      end case;
    when 15 then
      case p_type
        when 'Xalqaro sertifikat' then v_unit := 2;
        when 'Ingliz tili (CEFR) — B1' then v_unit := 1;
        when 'Ingliz tili (CEFR) — B2' then v_unit := 2;
        when 'Ingliz tili (CEFR) — C1' then v_unit := 3;
        when 'Milliy sertifikat (C)' then v_unit := 0.5;
        when 'Milliy sertifikat (C+)' then v_unit := 1;
        when 'Milliy sertifikat (B)' then v_unit := 1.5;
        when 'Milliy sertifikat (B+)' then v_unit := 2;
        when 'Milliy sertifikat (A)' then v_unit := 2.5;
        when 'Milliy sertifikat (A+)' then v_unit := 3;
        when 'Milliy sertifikat' then v_unit := 1;
        else raise exception 'Indikator 15 uchun noto''g''ri tur';
      end case;
    when 16 then
      case p_type
        when 'Tanlov g‘olibi' then v_unit := 5;
        when 'Loyiha ishtiroki' then v_unit := 2;
        else raise exception 'Indikator 16 uchun noto''g''ri tur';
      end case;
    when 17 then
      case p_type
        when 'G‘olib' then v_unit := 2;
        when 'Sovrindor' then v_unit := 1;
        when 'Ishtirokchi' then v_unit := 1;
        else raise exception 'Indikator 17 uchun noto''g''ri tur';
      end case;
    when 18 then
      case p_type
        when '90% va yuqori (sinf/chorak)' then v_unit := 4;
        when '80–89% (sinf/chorak)' then v_unit := 3;
        when '70–79% (sinf/chorak)' then v_unit := 2;
        else raise exception 'Indikator 18 uchun noto''g''ri tur';
      end case;
    when 19 then
      case p_type
        when 'Xalqaro tanlovda o‘quvchi ishtiroki' then v_unit := 2;
        when 'Respublika tanlovida o‘quvchi ishtiroki' then v_unit := 1;
        when 'Pedagogning o‘zi ishtiroki' then v_unit := 2;
        else raise exception 'Indikator 19 uchun noto''g''ri tur';
      end case;
    when 20 then
      case p_type
        when 'O‘quvchini tayyorlab qatnashtirish' then v_unit := 1;
        when 'Pedagogning o‘zi ishtiroki' then v_unit := 1;
        when 'Tashkilotchi / murabbiy' then v_unit := 2;
        when 'Sovrinli o‘rin (o‘quvchi)' then v_unit := 3;
        else raise exception 'Indikator 20 uchun noto''g''ri tur';
      end case;
    when 21 then
      case p_type
        when 'Xalqaro sertifikat (o‘quvchi uchun)' then v_unit := 3;
        when 'Ingliz tili (CEFR, o‘quvchi uchun) — B1' then v_unit := 1.5;
        when 'Ingliz tili (CEFR, o‘quvchi uchun) — B2' then v_unit := 2.5;
        when 'Ingliz tili (CEFR, o‘quvchi uchun) — C1' then v_unit := 4;
        when 'Milliy sertifikat (o‘quvchi uchun) — C' then v_unit := 1;
        when 'Milliy sertifikat (o‘quvchi uchun) — C+' then v_unit := 1.5;
        when 'Milliy sertifikat (o‘quvchi uchun) — B' then v_unit := 2;
        when 'Milliy sertifikat (o‘quvchi uchun) — B+' then v_unit := 2.5;
        when 'Milliy sertifikat (o‘quvchi uchun) — A' then v_unit := 3;
        when 'Milliy sertifikat (o‘quvchi uchun) — A+' then v_unit := 4;
        when 'Milliy sertifikat (o‘quvchi uchun)' then v_unit := 2;
        else raise exception 'Indikator 21 uchun noto''g''ri tur';
      end case;
    else
      raise exception 'Noma''lum indikator: %', p_ind;
  end case;

  return round((v_unit * p_qty)::numeric, 2)::double precision;
end;
$$;

revoke execute on function public.calc_authoritative_pts(integer, text, integer) from public, anon, authenticated;

create or replace function public.save_scoring_config(p_token text, p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_ind jsonb;
  v_type jsonb;
  v_pts double precision;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    return jsonb_build_object('ok', false, 'error', 'Sessiya yaroqsiz.');
  end if;
  if v_sess.role not in ('director', 'owner') then
    return jsonb_build_object('ok', false, 'error', 'Faqat maktab direktori yoki platforma egasi ballar mezonini o''zgartira oladi.');
  end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' or octet_length(p_config::text) > 65536 then
    return jsonb_build_object('ok', false, 'error', 'Konfiguratsiya formati yoki hajmi noto''g''ri.');
  end if;

  if p_config ? 'indicators' then
    if jsonb_typeof(p_config -> 'indicators') <> 'array' then
      return jsonb_build_object('ok', false, 'error', 'Indikatorlar ro''yxati noto''g''ri.');
    end if;
    for v_ind in select * from jsonb_array_elements(p_config -> 'indicators') loop
      if jsonb_typeof(v_ind -> 'types') <> 'array' or jsonb_array_length(v_ind -> 'types') < 1 then
        return jsonb_build_object('ok', false, 'error', 'Har bir indikatorda kamida 1 ta tur bo''lishi kerak.');
      end if;
      for v_type in select * from jsonb_array_elements(v_ind -> 'types') loop
        begin
          v_pts := (v_type ->> 1)::double precision;
        exception when others then
          return jsonb_build_object('ok', false, 'error', 'Ball raqam ko''rinishida bo''lishi kerak.');
        end;
        if v_pts is null or v_pts < 0 or v_pts > 200 then
          return jsonb_build_object('ok', false, 'error', 'Ball 0 dan 200 gacha bo''lishi kerak.');
        end if;
      end loop;
    end loop;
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

-- 16. Hardened save_site_config (size limit)
create or replace function public.save_site_config(p_token text, p_config jsonb)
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
  if v_sess.role <> 'owner' then
    return jsonb_build_object('ok', false, 'error', 'Faqat platforma egasi (owner) sayt sozlamalarini o''zgartira oladi.');
  end if;
  if p_config is null or jsonb_typeof(p_config) <> 'object' or octet_length(p_config::text) > 65536 then
    return jsonb_build_object('ok', false, 'error', 'Konfiguratsiya formati yoki hajmi noto''g''ri.');
  end if;

  insert into public.site_config(id, config, updated_by, updated_at)
  values ('default', p_config, v_sess.uid, now())
  on conflict (id) do update
  set config = excluded.config,
      updated_by = excluded.updated_by,
      updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

-- 17. Hardened update_my_profile & update_my_preferences (strict URL & JSONB size validation)
create or replace function public.update_my_profile(p_token text, p_updates jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_avatar text;
  v_cover text;
  v_style text;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;
  if p_updates is null or jsonb_typeof(p_updates) <> 'object' or octet_length(p_updates::text) > 8192 then
    raise exception 'Ma''lumot formati noto''g''ri';
  end if;

  if p_updates ? 'avatar_url' then
    v_avatar := nullif(left(trim(coalesce(p_updates->>'avatar_url', '')), 500), '');
    if v_avatar is not null and v_avatar !~ '^https://melqpmfjwqivylnmucwc\.supabase\.co/storage/v1/object/public/proofs/' then
      raise exception 'Avatar havolasi noto''g''ri';
    end if;
  end if;

  if p_updates ? 'cover_url' then
    v_cover := nullif(left(trim(coalesce(p_updates->>'cover_url', '')), 500), '');
    if v_cover is not null and v_cover !~ '^https://melqpmfjwqivylnmucwc\.supabase\.co/storage/v1/object/public/proofs/' then
      raise exception 'Muqova havolasi noto''g''ri';
    end if;
  end if;

  if p_updates ? 'cover_style' then
    v_style := coalesce(p_updates->>'cover_style', 'ocean-glass');
    if v_style not in ('ocean-glass', 'emerald-mist', 'indigo-slate', 'warm-sand', 'midnight-aurora', 'custom') then
      v_style := 'ocean-glass';
    end if;
  end if;

  update public.users
  set bio = case when p_updates ? 'bio' then left(trim(coalesce(p_updates->>'bio', '')), 320) else bio end,
      avatar_url = case when p_updates ? 'avatar_url' then v_avatar else avatar_url end,
      cover_style = case when p_updates ? 'cover_style' then v_style else cover_style end,
      cover_url = case when p_updates ? 'cover_url' then v_cover else cover_url end,
      phone = case when p_updates ? 'phone' then left(trim(coalesce(p_updates->>'phone', '')), 40) else phone end,
      telegram_handle = case when p_updates ? 'telegram_handle' then left(regexp_replace(trim(coalesce(p_updates->>'telegram_handle', '')), '^@', ''), 64) else telegram_handle end,
      contact_public = case when p_updates ? 'contact_public' and jsonb_typeof(p_updates->'contact_public') = 'boolean' then (p_updates->>'contact_public')::boolean else contact_public end,
      updated_at = now()
  where id = v_sess.uid;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'profile_update', 'user', v_sess.uid::text, 'success');
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.update_my_preferences(p_token text, p_prefs jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_merged jsonb;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;
  if p_prefs is null or jsonb_typeof(p_prefs) <> 'object' or octet_length(p_prefs::text) > 4096 then
    raise exception 'Sozlamalar formati noto''g''ri';
  end if;

  update public.users
  set preferences = coalesce(preferences, '{}'::jsonb) || p_prefs,
      updated_at = now()
  where id = v_sess.uid
  returning preferences into v_merged;

  if octet_length(v_merged::text) > 8192 then
    raise exception 'Sozlamalar hajmi cheklovdan oshdi';
  end if;

  return jsonb_build_object('ok', true, 'preferences', v_merged);
end;
$$;

-- 18. Update get_public_homepage_data: remove stale max_score=130 & return dynamic indicators count
create or replace function public.get_public_homepage_data()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cfg jsonb;
  v_ann jsonb;
  v_teachers integer;
  v_approved integer;
  v_ind_count integer;
begin
  select value into v_cfg from public.institutional_settings where key = 'public_home';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'title', a.title, 'body', a.body,
    'priority', a.priority, 'publish_at', a.publish_at,
    'attachment_name', a.attachment_name, 'attachment_url', a.attachment_url
  ) order by (a.priority = 'urgent') desc, (a.priority = 'important') desc, a.publish_at desc), '[]'::jsonb)
  into v_ann
  from public.announcements a
  where a.status = 'published'
    and a.is_public = true
    and (a.publish_at is null or a.publish_at <= now())
    and (a.expires_at is null or a.expires_at > now());

  select count(*)::int into v_teachers from public.users where role = 'teacher' and active = 1 and ranked = 1;
  select count(*)::int into v_approved from public.entries where status = 'approved';
  select coalesce(jsonb_array_length(config -> 'indicators'), 15) into v_ind_count from public.scoring_config where id = 'default';

  return jsonb_build_object(
    'config', coalesce(v_cfg, '{}'::jsonb),
    'announcements', v_ann,
    'stats', jsonb_build_object(
      'teachers_count', coalesce(v_teachers, 0),
      'approved_count', coalesce(v_approved, 0),
      'indicators_count', coalesce(v_ind_count, 15),
      'uncapped', true
    )
  );
end;
$$;

-- 19. Hardened admin_create_users (batch cap <= 100) & admin_update_user (FOR UPDATE lock + owner self-update + active/ranked 0|1 check)
create or replace function public.admin_create_users(p_token text, p_users jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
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
  if p_users is null or jsonb_typeof(p_users) <> 'array' or jsonb_array_length(p_users) > 100 then
    raise exception 'Bir martada ko''pi bilan 100 ta foydalanuvchi qo''shish mumkin';
  end if;

  for v_item in select * from jsonb_array_elements(p_users) loop
    v_login := lower(trim(coalesce(v_item->>'login', '')));
    v_name := left(trim(coalesce(v_item->>'name', '')), 120);
    v_subject := left(trim(coalesce(v_item->>'subject', '')), 120);
    v_role := coalesce(v_item->>'role', 'teacher');
    v_ranked := case when coalesce((v_item->>'ranked')::int, case when v_role = 'teacher' then 1 else 0 end) = 1 and v_role = 'teacher' then 1 else 0 end;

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
  v_new_ranked integer;
  v_dir_count integer;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null or v_sess.role not in ('director', 'owner', 'it_admin') then
    raise exception 'Administrator ruxsati talab qilinadi';
  end if;

  select * into v_target from public.users where id = p_target_uid for update;
  if v_target.id is null then
    raise exception 'Foydalanuvchi topilmadi';
  end if;
  if v_target.role = 'owner' and v_sess.role <> 'owner' then
    raise exception 'Foydalanuvchi topilmadi';
  end if;

  v_new_role := coalesce(p_updates->>'role', v_target.role);
  v_new_active := coalesce((p_updates->>'active')::int, v_target.active);
  v_new_ranked := coalesce((p_updates->>'ranked')::int, v_target.ranked);

  if v_new_active not in (0, 1) or v_new_ranked not in (0, 1) then
    raise exception 'Noto''g''ri holat qiymati';
  end if;
  if v_target.role = 'owner' then
    v_new_role := 'owner';
    v_new_active := 1;
    v_new_ranked := 0;
  elsif v_new_role not in ('teacher', 'reviewer', 'it_admin', 'director') then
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
  set name = coalesce(nullif(left(trim(p_updates->>'name'), 120), ''), name),
      subject = coalesce(left(p_updates->>'subject', 120), subject),
      role = v_new_role,
      ranked = case when v_new_role = 'teacher' then v_new_ranked else 0 end,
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

-- 20. Fix dev_plan RPCs (empty id/title guards + due_date update)
create or replace function public.upsert_dev_goal(p_token text, p_goal jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_id bigint := nullif(trim(coalesce(p_goal->>'id', '')), '')::bigint;
  v_title text := left(trim(coalesce(p_goal->>'title', '')), 200);
  v_sec text := coalesce(nullif(p_goal->>'section', ''), 'A');
  v_ind integer := nullif(trim(coalesce(p_goal->>'ind', '')), '')::integer;
  v_target text := nullif(left(trim(coalesce(p_goal->>'target_date', '')), 20), '');
  v_descr text := left(trim(coalesce(p_goal->>'description', '')), 1000);
  v_status text := coalesce(nullif(p_goal->>'status', ''), 'active');
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then raise exception 'Sessiya yaroqsiz'; end if;
  if length(v_title) < 2 then raise exception 'Maqsad nomini kiriting'; end if;
  if v_status not in ('active', 'completed', 'archived') then v_status := 'active'; end if;

  if v_id is not null then
    update public.development_goals
    set title = v_title, section = v_sec, ind = v_ind, target_date = v_target,
        description = v_descr, status = v_status,
        completed_at = case when v_status = 'completed' and completed_at is null then now() when v_status <> 'completed' then null else completed_at end,
        updated_at = now()
    where id = v_id and uid = v_sess.uid;
    if not found then raise exception 'Maqsad topilmadi'; end if;
  else
    insert into public.development_goals(uid, title, section, ind, target_date, description, status, completed_at)
    values (v_sess.uid, v_title, v_sec, v_ind, v_target, v_descr, v_status, case when v_status = 'completed' then now() else null end)
    returning id into v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.upsert_dev_task(p_token text, p_task jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_id bigint := nullif(trim(coalesce(p_task->>'id', '')), '')::bigint;
  v_goal_id bigint := nullif(trim(coalesce(p_task->>'goal_id', '')), '')::bigint;
  v_title text := left(trim(coalesce(p_task->>'title', '')), 240);
  v_done boolean := coalesce((p_task->>'done')::boolean, false);
  v_due text := nullif(left(trim(coalesce(p_task->>'due_date', '')), 20), '');
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then raise exception 'Sessiya yaroqsiz'; end if;

  if v_id is not null then
    update public.development_tasks
    set title = case when length(v_title) > 0 then v_title else title end,
        done = v_done,
        due_date = case when p_task ? 'due_date' then v_due else due_date end,
        completed_at = case when v_done then coalesce(completed_at, now()) else null end,
        updated_at = now()
    where id = v_id and uid = v_sess.uid;
    if not found then raise exception 'Vazifa topilmadi'; end if;
  else
    if length(v_title) < 1 then raise exception 'Vazifa matnini kiriting'; end if;
    if v_goal_id is null then raise exception 'Maqsad tanlanmagan'; end if;
    insert into public.development_tasks(goal_id, uid, title, done, due_date, completed_at)
    values (v_goal_id, v_sess.uid, v_title, v_done, v_due, case when v_done then now() else null end)
    returning id into v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
