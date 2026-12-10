-- Paiements Premium (Flutterwave : carte bancaire + Mobile Money, en RWF).
-- Premium = période prépayée (30 ou 365 jours). Le Mobile Money ne permet pas le prélèvement
-- automatique : l'étudiant renouvelle lui-même, la nouvelle période s'ajoute à la fin de l'actuelle.

alter table public.subscriptions drop constraint subscriptions_provider_check;
alter table public.subscriptions add constraint subscriptions_provider_check
  check (provider in ('card', 'mobile_money', 'flutterwave'));

alter table public.subscriptions
  add column tx_ref text unique,                 -- notre référence, envoyée au prestataire
  add column period text check (period in ('monthly', 'annual')),
  add column amount integer check (amount > 0),  -- montant attendu, en unités de la devise
  add column currency text,
  add column payment_type text,                  -- card / mobilemoneyrw… (renvoyé par le prestataire)
  add column paid_at timestamptz;

-- Un même paiement prestataire ne peut activer qu'une seule ligne.
create unique index subscriptions_provider_ref_key on public.subscriptions (provider, provider_ref) where provider_ref is not null;

-- Activation idempotente : verrouille la ligne, ne fait rien si elle est déjà active.
-- Appelée uniquement côté serveur (service_role), APRÈS vérification du paiement auprès du prestataire.
create function public.activate_premium(p_tx_ref text, p_provider_ref text, p_payment_type text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.subscriptions%rowtype;
  cur_end timestamptz;
  new_end timestamptz;
begin
  select * into s from public.subscriptions where tx_ref = p_tx_ref for update;
  if not found then
    raise exception 'unknown tx_ref';
  end if;
  if s.status = 'active' then
    return s.current_period_end;  -- déjà traité (retour navigateur + webhook, ou rejeu)
  end if;

  select case when plan = 'premium' and plan_expires_at > now() then plan_expires_at else now() end
    into cur_end from public.profiles where id = s.user_id for update;

  new_end := cur_end + case s.period when 'annual' then interval '365 days' else interval '30 days' end;

  update public.subscriptions
     set status = 'active', provider_ref = p_provider_ref, payment_type = p_payment_type,
         paid_at = now(), current_period_end = new_end
   where id = s.id;
  update public.profiles set plan = 'premium', plan_expires_at = new_end where id = s.user_id;
  return new_end;
end;
$$;

revoke all on function public.activate_premium(text, text, text) from public, anon, authenticated;
grant execute on function public.activate_premium(text, text, text) to service_role;
