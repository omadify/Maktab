-- ============================================================================
-- V13 MIGRATION: Skip old password check on first-time forced change (must_change = 1)
-- ============================================================================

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
  if length(coalesce(p_new_pw, '')) < 8 then
    return jsonb_build_object('ok', false, 'error', 'Yangi parol kamida 8 belgi bo''lishi kerak.');
  end if;

  select * into v_user from public.users where id = v_sess.uid;
  if coalesce(v_user.must_change, 0) = 1 then
    v_valid := true;
  elsif v_user.pw_hash is not null then
    v_valid := (v_user.pw_hash = crypt(coalesce(p_old_pw, ''), v_user.pw_hash));
  elsif coalesce(v_user.pw, '') <> '' then
    v_valid := (v_user.pw = coalesce(p_old_pw, ''));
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

  perform public._log_activity(v_sess.uid, v_sess.name, v_sess.role, 'password_change', 'user', v_sess.login, 'success');
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.auth_change_password(text, text, text) to anon, authenticated;
