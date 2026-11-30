-- ============================================================================
-- V11 MIGRATION: Uncapped Certificate Scoring + Levels/Categories & Cleanup
-- ============================================================================

create or replace function public.calc_authoritative_pts(p_ind integer, p_type text, p_qty integer)
returns double precision
language plpgsql
immutable
as $$
declare
  v_max double precision;
  v_unit double precision;
begin
  if p_qty is null or p_qty < 1 or p_qty > 50 then
    raise exception 'Miqdor 1 dan 50 gacha bo''lishi kerak';
  end if;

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
        when 'Milliy sertifikat — Majburiy fanlar (C)' then v_unit := 0.5;
        when 'Milliy sertifikat — Majburiy fanlar (C+)' then v_unit := 1;
        when 'Milliy sertifikat — Majburiy fanlar (B)' then v_unit := 1.5;
        when 'Milliy sertifikat — Majburiy fanlar (B+)' then v_unit := 2;
        when 'Milliy sertifikat — Majburiy fanlar (A)' then v_unit := 2.5;
        when 'Milliy sertifikat — Majburiy fanlar (A+)' then v_unit := 3;
        when 'Milliy sertifikat — Aniq fanlar (C)' then v_unit := 1;
        when 'Milliy sertifikat — Aniq fanlar (C+)' then v_unit := 1.5;
        when 'Milliy sertifikat — Aniq fanlar (B)' then v_unit := 2;
        when 'Milliy sertifikat — Aniq fanlar (B+)' then v_unit := 2.5;
        when 'Milliy sertifikat — Aniq fanlar (A)' then v_unit := 3;
        when 'Milliy sertifikat — Aniq fanlar (A+)' then v_unit := 4;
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
        when 'Milliy sertifikat (o‘quvchi uchun) — Majburiy fanlar (C)' then v_unit := 1;
        when 'Milliy sertifikat (o‘quvchi uchun) — Majburiy fanlar (C+)' then v_unit := 1.5;
        when 'Milliy sertifikat (o‘quvchi uchun) — Majburiy fanlar (B)' then v_unit := 2;
        when 'Milliy sertifikat (o‘quvchi uchun) — Majburiy fanlar (B+)' then v_unit := 2.5;
        when 'Milliy sertifikat (o‘quvchi uchun) — Majburiy fanlar (A)' then v_unit := 3;
        when 'Milliy sertifikat (o‘quvchi uchun) — Majburiy fanlar (A+)' then v_unit := 4;
        when 'Milliy sertifikat (o‘quvchi uchun) — Aniq fanlar (C)' then v_unit := 1.5;
        when 'Milliy sertifikat (o‘quvchi uchun) — Aniq fanlar (C+)' then v_unit := 2;
        when 'Milliy sertifikat (o‘quvchi uchun) — Aniq fanlar (B)' then v_unit := 3;
        when 'Milliy sertifikat (o‘quvchi uchun) — Aniq fanlar (B+)' then v_unit := 3.5;
        when 'Milliy sertifikat (o‘quvchi uchun) — Aniq fanlar (A)' then v_unit := 4;
        when 'Milliy sertifikat (o‘quvchi uchun) — Aniq fanlar (A+)' then v_unit := 5;
        when 'Milliy sertifikat (o‘quvchi uchun)' then v_unit := 2;
        else raise exception 'Indikator 21 uchun noto''g''ri tur';
      end case;
    else
      raise exception 'Noma''lum indikator: %', p_ind;
  end case;

  if v_max is null then
    return round((v_unit * p_qty)::numeric, 2)::double precision;
  end if;
  return round(least(v_unit * p_qty, v_max)::numeric, 2)::double precision;
end;
$$;

-- ----------------------------------------------------------------------------
-- Cleanup: Remove teacher profile photos & demo appeal messages from a.ra
-- ----------------------------------------------------------------------------
update public.users
set avatar_url = null
where role = 'teacher'
  and avatar_url is not null;

delete from public.appeals
where uid in (select id from public.users where lower(login) = 'a.ra');

delete from public.notifications
where link_view = 'appeals'
  and (body ilike '%a.ra%' or title ilike '%a.ra%');
