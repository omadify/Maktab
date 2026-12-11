-- V26: Add Section A indicators A-8 (Metodik va ilmiy ish, 20) and A-9 (Fan bo‘yicha faollik, 10)
-- Updates reviewer_can_review, calc_authoritative_pts fallback, and default scoring_config idempotently.

CREATE OR REPLACE FUNCTION public.reviewer_can_review(p_reviewer_name text, p_ind integer)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  select case p_ind
    when 1 then p_reviewer_name in ('N.Meliboyeva')
    when 2 then p_reviewer_name in ('N.Meliboyeva')
    when 3 then p_reviewer_name in ('D.Rasulova')
    when 4 then p_reviewer_name in ('D.Rasulova')
    when 5 then p_reviewer_name in ('N.Meliboyeva')
    when 6 then p_reviewer_name in ('D.Rasulova')
    when 7 then p_reviewer_name in ('D.Rasulova')
    when 8 then p_reviewer_name in ('D.Rasulova')
    when 9 then p_reviewer_name in ('D.Rasulova', 'S.Murodov')
    when 14 then p_reviewer_name in ('D.Rasulova', 'S.Murodov')
    when 15 then p_reviewer_name in ('S.Murodov', 'D.Rasulova')
    when 16 then p_reviewer_name in ('S.Murodov', 'D.Rasulova')
    when 17 then p_reviewer_name in ('A.Karimjonov', 'S.Murodov')
    when 18 then p_reviewer_name in ('D.Rasulova')
    when 19 then p_reviewer_name in ('D.Rasulova')
    when 20 then p_reviewer_name in ('A.Karimjonov', 'S.Murodov')
    when 21 then p_reviewer_name in ('S.Murodov', 'D.Rasulova')
    else false
  end;
$function$;

CREATE OR REPLACE FUNCTION public.calc_authoritative_pts(p_ind integer, p_type text, p_qty integer)
RETURNS double precision
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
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
    when 8 then
      case p_type
        when 'Ochiq darslar' then v_unit := 20;
        when 'Qo‘llanma va maqolalar' then v_unit := 20;
        when 'Tajriba almashish' then v_unit := 20;
        else raise exception 'Indikator 8 uchun noto''g''ri tur';
      end case;
    when 9 then
      case p_type
        when 'To‘garaklar' then v_unit := 10;
        when 'Loyihalar' then v_unit := 10;
        when 'Ustoz-shogird ishi' then v_unit := 10;
        else raise exception 'Indikator 9 uchun noto''g''ri tur';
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
$function$;

DO $$
DECLARE
  v_cfg jsonb;
  v_inds jsonb;
BEGIN
  SELECT config INTO v_cfg FROM public.scoring_config WHERE id = 'default' FOR UPDATE;
  IF v_cfg IS NOT NULL AND jsonb_typeof(v_cfg -> 'indicators') = 'array' THEN
    SELECT jsonb_agg(elem ORDER BY (elem ->> 'id')::int)
    INTO v_inds
    FROM (
      SELECT elem
      FROM jsonb_array_elements(v_cfg -> 'indicators') AS elem
      WHERE (elem ->> 'id')::int NOT IN (8, 9)
      UNION ALL
      SELECT '{"id":8,"max":null,"types":[["Ochiq darslar",20],["Qo‘llanma va maqolalar",20],["Tajriba almashish",20]]}'::jsonb
      UNION ALL
      SELECT '{"id":9,"max":null,"types":[["To‘garaklar",10],["Loyihalar",10],["Ustoz-shogird ishi",10]]}'::jsonb
    ) AS combined;
    UPDATE public.scoring_config
    SET config = jsonb_set(v_cfg, '{indicators}', v_inds, true),
        updated_at = now()
    WHERE id = 'default';
  END IF;
END $$;
