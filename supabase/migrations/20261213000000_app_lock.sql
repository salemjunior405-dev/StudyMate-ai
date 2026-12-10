-- Verrouillage de l'application par l'empreinte / le code du téléphone (WebAuthn, clés d'accès de l'appareil).
-- Le verrou est actif dès qu'un appareil est enregistré. Les étudiants peuvent LIRE leurs appareils, mais pas
-- les ajouter, modifier ou supprimer directement : seul le serveur le fait, après vérification de l'empreinte.
create table public.passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,          -- clé publique (base64url) : rien de secret n'est stocké
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device_label text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index passkeys_user_idx on public.passkeys (user_id);
alter table public.passkeys enable row level security;
create policy "passkeys: lecture propriétaire" on public.passkeys for select using (auth.uid() = user_id);
