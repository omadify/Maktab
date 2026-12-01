-- ============================================================================
-- V12 MIGRATION: Proof File SHA-256 Duplicate Detection (file_hash + RPC)
-- ============================================================================

alter table public.entries
  add column if not exists file_hash text;

create unique index if not exists uq_entries_file_hash
  on public.entries (file_hash)
  where file_hash is not null and status <> 'rejected';

create or replace function public.check_duplicate_proof(
  p_token text,
  p_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sess record;
  v_clean_hash text := lower(trim(coalesce(p_hash, '')));
  v_match_id bigint;
begin
  select * into v_sess from public._verify_session(p_token);
  if v_sess.uid is null then
    raise exception 'Sessiya yaroqsiz';
  end if;

  if v_clean_hash = '' then
    return jsonb_build_object('duplicate', false);
  end if;

  select id into v_match_id
  from public.entries
  where file_hash = v_clean_hash
    and status <> 'rejected'
  limit 1;

  return jsonb_build_object(
    'duplicate', v_match_id is not null,
    'entry_id', v_match_id
  );
end;
$$;

drop function if exists public.submit_entry(text, integer, text, integer, text, text, text, text);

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
  v_clean_hash text := nullif(lower(trim(coalesce(p_file_hash, ''))), '');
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

  insert into public.entries(uid, ind, type, qty, pts, descr, date, fname, fpath, file_hash, status, note)
  values (v_sess.uid, p_ind, p_type, p_qty, v_pts, v_clean_descr, p_date, p_fname, p_fpath, v_clean_hash, 'pending', '')
  returning id into v_id;

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'entry_submit', 'entry', v_id::text, 'success', jsonb_build_object('ind', p_ind, 'pts', v_pts));

  return jsonb_build_object('ok', true, 'id', v_id, 'pts', v_pts);
end;
$$;

grant execute on function public.check_duplicate_proof(text, text) to anon, authenticated;
grant execute on function public.submit_entry(text, integer, text, integer, text, text, text, text, text) to anon, authenticated;
