-- v25: QA hotfixes for appeal_messages owner stealth NULL, development_tasks missing columns, and reviewer_can_score_d1 search_path

-- 1. Allow NULL sender_uid in appeal_messages so owner replies remain anonymous ('Maktab ma’muriyati')
alter table public.appeal_messages
  alter column sender_uid drop not null;

-- 2. Add missing completed_at and updated_at columns to development_tasks (required by upsert_dev_task)
alter table public.development_tasks
  add column if not exists completed_at timestamptz,
  add column if not exists updated_at timestamptz default now();

-- 3. Harden reviewer_can_score_d1: fixed search_path, U+02BC (ʼ) apostrophe stripping, and 'manaviy' in sinf branch
create or replace function public.reviewer_can_score_d1(
  p_role text, p_login text, p_name text, p_subject text, p_dept_id text, p_dept_name text
) returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  v_ctx text := regexp_replace(lower(coalesce(p_login, '') || ' ' || coalesce(p_name, '') || ' ' || coalesce(p_subject, '')), '[''‘’ʻʼ`]', '', 'g');
  v_dept text := regexp_replace(lower(coalesce(p_dept_id, '') || ' ' || coalesce(p_dept_name, '')), '[''‘’ʻʼ`]', '', 'g');
begin
  if p_role in ('owner', 'director') then return true; end if;
  if p_role <> 'reviewer' then return false; end if;
  if v_dept like '%kadr%' then return v_ctx like '%kadr%';
  elsif v_dept like '%xib%' then return v_ctx like '%xib%' or v_ctx like '%xojalik%';
  elsif v_dept like '%mmib%' then return v_ctx like '%mmib%' or v_ctx like '%manaviy%';
  elsif v_dept like '%oib%' then return v_ctx like '%oib%';
  elsif v_dept like '%kutub%' then return v_ctx like '%kutub%' or v_ctx like '%axborot%resurs%' or v_ctx ~ '\marm\M';
  elsif v_dept like '%sinf%' then return v_ctx like '%mmib%' or v_ctx like '%manaviy%' or v_ctx like '%oib%';
  end if;
  return false;
end;
$$;
