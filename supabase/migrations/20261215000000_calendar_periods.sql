-- Durée des abonnements en mois/années calendaires : mensuel = même jour le mois suivant, annuel = même jour l'année suivante (fini 30/365 jours fixes).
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
  new_end := cur_end + case s.period when 'annual' then interval '1 year' else interval '1 month' end;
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
