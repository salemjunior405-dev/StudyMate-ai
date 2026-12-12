-- Erreurs survenues chez les visiteurs (pour diagnostic). Lecture/écriture uniquement par le serveur (service_role).
create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  message text not null,
  digest text,
  url text,
  user_agent text,
  user_id uuid
);
create index if not exists client_errors_created_at on public.client_errors (created_at desc);
alter table public.client_errors enable row level security; -- aucune politique : invisible pour les clients
