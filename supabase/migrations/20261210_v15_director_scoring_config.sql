-- ============================================================================
-- V15 MIGRATION: Director-Managed Dynamic Scoring Configuration & Ijro Intizomi
-- ============================================================================

create table if not exists public.scoring_config (
  id text primary key default 'default',
  config jsonb not null default '{}'::jsonb,
  updated_by bigint references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.scoring_config enable row level security;

drop policy if exists "scoring_config_no_direct_access" on public.scoring_config;
create policy "scoring_config_no_direct_access" on public.scoring_config
  for all using (false) with check (false);

-- Public read RPC (used on app load & workspace sync)
create or replace function public.get_scoring_config()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_cfg jsonb;
begin
  select config into v_cfg
  from public.scoring_config
  where id = 'default';

  return coalesce(v_cfg, '{}'::jsonb);
end;
$$;

-- Director-only save RPC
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
  if v_sess.role not in ('director', 'admin') then
    return jsonb_build_object('ok', false, 'error', 'Faqat maktab direktori ballar mezonini o''zgartira oladi.');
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

  perform public._log_activity(
    v_sess.uid, v_sess.name, v_sess.role,
    'scoring_config_updated', 'scoring_config', 'default', 'success',
    jsonb_build_object('has_indicators', p_config ? 'indicators', 'has_discipline', p_config ? 'discipline')
  );

  return jsonb_build_object('ok', true);
end;
$$;

-- Update calc_authoritative_pts to check dynamic scoring_config first, then fall back to 26-AF defaults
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
  v_has_max boolean := false;
  v_max double precision := null;
  v_unit double precision := null;
  v_raw double precision;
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

    if v_ind_obj is not null then
      v_has_max := (v_ind_obj ? 'max');
      if v_has_max and v_ind_obj -> 'max' is not null and jsonb_typeof(v_ind_obj -> 'max') <> 'null' then
        v_max := (v_ind_obj ->> 'max')::double precision;
      else
        v_max := null;
      end if;

      if jsonb_typeof(v_ind_obj -> 'types') = 'array' then
        select t into v_type_arr
        from jsonb_array_elements(v_ind_obj -> 'types') as t
        where (t ->> 0) = p_type
        limit 1;

        if v_type_arr is not null then
          v_unit := (v_type_arr ->> 1)::double precision;
          v_raw := v_unit * p_qty;
          if v_max is not null then
            return round((least(v_raw, v_max))::numeric, 2)::double precision;
          end if;
          return round(v_raw::numeric, 2)::double precision;
        end if;
      end if;
    end if;
  end if;

  -- Fallback to built-in 26-AF decree scoring criteria
  case p_ind
    when 1 then v_max := 10;
      case p_type
        when 'DSc / professor' then v_unit := 10;
        when 'PhD / dotsent' then v_unit := 8;
        when 'TOP–1000 OTM diplomi' then v_unit := 6;
        else raise exception 'Indikator 1 uchun noto''g''ri tur';
      end case;
    when 2 then v_max := 5;
      case p_type
        when 'Oliy toifa' then v_unit := 5;
        when 'Birinchi toifa' then v_unit := 4;
        when 'Ikkinchi toifa' then v_unit := 3;
        else raise exception 'Indikator 2 uchun noto''g''ri tur';
      end case;
    when 3, 4 then v_max := null;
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
    when 5 then v_max := 5;
      case p_type
        when 'Stajirovka' then v_unit := 3;
        when 'Malaka oshirish kursi' then v_unit := 2;
        else raise exception 'Indikator 5 uchun noto''g''ri tur';
      end case;
    when 6 then v_max := 5;
      case p_type
        when 'Xalqaro g‘olib' then v_unit := 5;
        when 'Respublika g‘olibi' then v_unit := 4;
        when 'Viloyat g‘olibi' then v_unit := 2;
        when 'Pedagog sifatida ishtirok' then v_unit := 1;
        else raise exception 'Indikator 6 uchun noto''g''ri tur';
      end case;
    when 7 then v_max := 10;
      case p_type
        when 'Metodik qo‘llanma' then v_unit := 4;
        when 'Ilmiy maqola' then v_unit := 2;
        when 'Videodars' then v_unit := 2;
        when 'Ommalashtirilgan tajriba' then v_unit := 2;
        else raise exception 'Indikator 7 uchun noto''g''ri tur';
      end case;
    when 14 then v_max := 10;
      case p_type
        when 'Xalqaro g‘olib' then v_unit := 5;
        when 'Respublika g‘olibi' then v_unit := 3;
        when 'Viloyat g‘olibi' then v_unit := 2;
        when 'Ishtirokchi' then v_unit := 1;
        else raise exception 'Indikator 14 uchun noto''g''ri tur';
      end case;
    when 15 then v_max := null;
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
    when 16 then v_max := 10;
      case p_type
        when 'Tanlov g‘olibi' then v_unit := 5;
        when 'Loyiha ishtiroki' then v_unit := 2;
        else raise exception 'Indikator 16 uchun noto''g''ri tur';
      end case;
    when 17 then v_max := 5;
      case p_type
        when 'G‘olib' then v_unit := 2;
        when 'Sovrindor' then v_unit := 1;
        when 'Ishtirokchi' then v_unit := 1;
        else raise exception 'Indikator 17 uchun noto''g''ri tur';
      end case;
    when 18 then v_max := 20;
      case p_type
        when '90% va yuqori (sinf/chorak)' then v_unit := 4;
        when '80–89% (sinf/chorak)' then v_unit := 3;
        when '70–79% (sinf/chorak)' then v_unit := 2;
        else raise exception 'Indikator 18 uchun noto''g''ri tur';
      end case;
    when 19 then v_max := 10;
      case p_type
        when 'Xalqaro tanlovda o‘quvchi ishtiroki' then v_unit := 2;
        when 'Respublika tanlovida o‘quvchi ishtiroki' then v_unit := 1;
        when 'Pedagogning o‘zi ishtiroki' then v_unit := 2;
        else raise exception 'Indikator 19 uchun noto''g''ri tur';
      end case;
    when 20 then v_max := 10;
      case p_type
        when 'O‘quvchini tayyorlab qatnashtirish' then v_unit := 1;
        when 'Pedagogning o‘zi ishtiroki' then v_unit := 1;
        when 'Tashkilotchi / murabbiy' then v_unit := 2;
        when 'Sovrinli o‘rin (o‘quvchi)' then v_unit := 3;
        else raise exception 'Indikator 20 uchun noto''g''ri tur';
      end case;
    when 21 then v_max := null;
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

  v_raw := v_unit * p_qty;
  if v_max is not null then
    return round((least(v_raw, v_max))::numeric, 2)::double precision;
  end if;
  return round(v_raw::numeric, 2)::double precision;
end;
$$;

grant execute on function public.get_scoring_config() to anon, authenticated;
grant execute on function public.save_scoring_config(text, jsonb) to anon, authenticated;
grant execute on function public.calc_authoritative_pts(integer, text, integer) to anon, authenticated;
