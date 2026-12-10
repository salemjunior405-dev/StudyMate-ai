-- Offres distinctes (Premium Mensuel / Premium Annuel) + voix naturelle (synthèse vocale IA) avec son propre quota.

-- 1. Nouveau niveau d'offre
alter table public.profiles drop constraint profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check check (plan in ('free', 'premium', 'premium_annual'));

-- 2. Lectures en voix naturelle : comptées à part des générations IA
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('summary', 'quiz', 'flashcards', 'tutor', 'ocr', 'tts'));

create or replace function public.consume_ai_credit(p_user uuid, p_kind text, p_limit int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  used int;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 42));
  -- la voix a son propre compteur ; les générations ne comptent pas la voix
  select count(*) into used from public.ai_usage
    where user_id = p_user and created_at >= date_trunc('month', now())
      and ((p_kind = 'tts' and kind = 'tts') or (p_kind <> 'tts' and kind <> 'tts'));
  if used >= p_limit then
    return null;
  end if;
  insert into public.ai_usage (user_id, kind) values (p_user, p_kind) returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.consume_ai_credit(uuid, text, int) from public, anon, authenticated;
grant execute on function public.consume_ai_credit(uuid, text, int) to service_role;

-- 3. Activation : l'annuel donne le niveau Annuel ; un achat mensuel pendant un Annuel actif garde le niveau Annuel.
create or replace function public.activate_premium(p_tx_ref text, p_provider_ref text, p_payment_type text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.subscriptions%rowtype;
  prof public.profiles%rowtype;
  active_now boolean;
  cur_end timestamptz;
  new_end timestamptz;
  new_plan text;
begin
  select * into s from public.subscriptions where tx_ref = p_tx_ref for update;
  if not found then
    raise exception 'unknown tx_ref';
  end if;
  if s.status = 'active' then
    return s.current_period_end;
  end if;

  select * into prof from public.profiles where id = s.user_id for update;
  active_now := prof.plan in ('premium', 'premium_annual') and prof.plan_expires_at > now();
  cur_end := case when active_now then prof.plan_expires_at else now() end;
  new_end := cur_end + case s.period when 'annual' then interval '365 days' else interval '30 days' end;
  new_plan := case when s.period = 'annual' or (active_now and prof.plan = 'premium_annual') then 'premium_annual' else 'premium' end;

  update public.subscriptions
     set status = 'active', provider_ref = p_provider_ref, payment_type = p_payment_type,
         paid_at = now(), current_period_end = new_end
   where id = s.id;
  update public.profiles set plan = new_plan, plan_expires_at = new_end where id = s.user_id;
  return new_end;
end;
$$;
revoke all on function public.activate_premium(text, text, text) from public, anon, authenticated;
grant execute on function public.activate_premium(text, text, text) to service_role;

-- 4. Cache audio (privé, écrit et lu uniquement par le serveur) : une même phrase n'est générée qu'une fois.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tts-audio', 'tts-audio', false, 5242880, array['audio/mpeg'])
on conflict (id) do nothing;
