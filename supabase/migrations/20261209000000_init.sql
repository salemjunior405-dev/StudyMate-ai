-- StudyMate AI — schéma initial
-- Principe : chaque table porte user_id ; la RLS n'autorise que auth.uid() = user_id.
-- Les colonnes sensibles (plan) et le journal de consommation IA ne sont modifiables
-- que par le rôle service (backend), jamais par le client.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profils
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  study_level text not null default 'licence'
    check (study_level in ('lycee', 'licence', 'master', 'doctorat')),
  locale text not null default 'fr' check (locale in ('fr', 'en')),
  plan text not null default 'free' check (plan in ('free', 'premium')),
  plan_expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: lecture de son propre profil"
  on public.profiles for select using (auth.uid() = id);
create policy "profiles: mise à jour de son propre profil"
  on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- L'utilisateur ne peut modifier que ces colonnes ; plan/plan_expires_at restent au backend.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, study_level, locale) on public.profiles to authenticated;

-- Création automatique du profil à l'inscription
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, locale)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'fr' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Cours
-- ---------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  source_type text not null check (source_type in ('text', 'pdf', 'pdf_ocr')),
  content text not null check (char_length(content) > 0),
  char_count int generated always as (char_length(content)) stored,
  created_at timestamptz not null default now()
);
create index courses_user_idx on public.courses (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Résumés, quiz, tentatives, flashcards, messages du tuteur
-- ---------------------------------------------------------------------------
create table public.summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  study_level text not null,
  content jsonb not null,
  created_at timestamptz not null default now()
);
create index summaries_course_idx on public.summaries (course_id, created_at desc);

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  questions jsonb not null,
  created_at timestamptz not null default now()
);
create index quizzes_course_idx on public.quizzes (course_id, created_at desc);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  answers jsonb not null,
  score int not null check (score >= 0),
  total int not null check (total > 0),
  created_at timestamptz not null default now()
);
create index quiz_attempts_quiz_idx on public.quiz_attempts (quiz_id, created_at desc);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  front text not null,
  back text not null,
  position int not null default 0,
  difficult boolean not null default false,
  created_at timestamptz not null default now()
);
create index flashcards_course_idx on public.flashcards (course_id, position);

create table public.tutor_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index tutor_messages_course_idx on public.tutor_messages (course_id, created_at);

-- RLS identique pour toutes les tables de contenu : propriétaire uniquement.
do $$
declare t text;
begin
  foreach t in array array['courses','summaries','quizzes','quiz_attempts','flashcards','tutor_messages']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s: select propriétaire" on public.%1$I for select using (auth.uid() = user_id)', t);
    execute format('create policy "%1$s: insert propriétaire" on public.%1$I for insert with check (auth.uid() = user_id)', t);
    execute format('create policy "%1$s: update propriétaire" on public.%1$I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "%1$s: delete propriétaire" on public.%1$I for delete using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Empêche de rattacher un objet au cours d'un autre utilisateur
create or replace function public.ensure_course_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.courses c where c.id = new.course_id and c.user_id = new.user_id) then
    raise exception 'course does not belong to user';
  end if;
  return new;
end;
$$;

create trigger summaries_course_owner before insert or update on public.summaries
  for each row execute function public.ensure_course_owner();
create trigger quizzes_course_owner before insert or update on public.quizzes
  for each row execute function public.ensure_course_owner();
create trigger flashcards_course_owner before insert or update on public.flashcards
  for each row execute function public.ensure_course_owner();
create trigger tutor_messages_course_owner before insert or update on public.tutor_messages
  for each row execute function public.ensure_course_owner();

create or replace function public.ensure_quiz_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.quizzes q where q.id = new.quiz_id and q.user_id = new.user_id) then
    raise exception 'quiz does not belong to user';
  end if;
  return new;
end;
$$;
create trigger quiz_attempts_quiz_owner before insert or update on public.quiz_attempts
  for each row execute function public.ensure_quiz_owner();

-- ---------------------------------------------------------------------------
-- Consommation IA (quotas) — lecture par l'utilisateur, écriture backend uniquement
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('summary', 'quiz', 'flashcards', 'tutor', 'ocr')),
  created_at timestamptz not null default now()
);
create index ai_usage_user_month_idx on public.ai_usage (user_id, created_at);
alter table public.ai_usage enable row level security;
create policy "ai_usage: lecture propriétaire" on public.ai_usage for select using (auth.uid() = user_id);
-- aucune policy insert/update/delete : seul service_role écrit.

-- Consomme un crédit de façon atomique. Retourne l'id de la ligne (pour remboursement) ou null si quota atteint.
create or replace function public.consume_ai_credit(p_user uuid, p_kind text, p_limit int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  used int;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 42));
  select count(*) into used from public.ai_usage
    where user_id = p_user and created_at >= date_trunc('month', now());
  if used >= p_limit then
    return null;
  end if;
  insert into public.ai_usage (user_id, kind) values (p_user, p_kind) returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.consume_ai_credit(uuid, text, int) from public, anon, authenticated;
grant execute on function public.consume_ai_credit(uuid, text, int) to service_role;

-- ---------------------------------------------------------------------------
-- Abonnements — prêt pour un futur fournisseur (carte, Mobile Money). Écriture backend uniquement.
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('card', 'mobile_money')),
  provider_ref text,
  status text not null check (status in ('pending', 'active', 'canceled', 'expired', 'failed')),
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
create policy "subscriptions: lecture propriétaire" on public.subscriptions for select using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Stockage des PDF : bucket privé, chaque utilisateur limité à son dossier <uid>/...
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-pdfs', 'course-pdfs', false, 26214400, array['application/pdf'])
on conflict (id) do nothing;

create policy "pdf: upload dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'course-pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "pdf: lecture de son dossier" on storage.objects for select to authenticated
  using (bucket_id = 'course-pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "pdf: suppression de son dossier" on storage.objects for delete to authenticated
  using (bucket_id = 'course-pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
