-- Paiements via SasPay (Mobile Money / carte, en RWF au Rwanda)
alter table public.subscriptions drop constraint subscriptions_provider_check;
alter table public.subscriptions add constraint subscriptions_provider_check
  check (provider in ('card', 'mobile_money', 'flutterwave', 'saspay'));
-- identifiant de la session de paiement SasPay (page hébergée)
alter table public.subscriptions add column if not exists provider_session text;
create unique index if not exists subscriptions_provider_session_key on public.subscriptions (provider, provider_session) where provider_session is not null;
