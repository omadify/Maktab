-- ============================================================================
-- V19 MIGRATION: Completely Remove Maximum Points Cap Logic
-- ============================================================================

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
        return round((v_unit * p_qty)::numeric, 2)::double precision;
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
