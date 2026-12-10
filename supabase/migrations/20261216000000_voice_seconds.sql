-- Voix naturelle comptée en secondes (estimées d'après la longueur du texte) au lieu de « lectures » :
-- une face de flashcard ne coûte plus autant qu'un paragraphe entier.
alter table public.ai_usage add column if not exists units int not null default 1;
alter table public.ai_usage drop constraint if exists ai_usage_units_check;
alter table public.ai_usage add constraint ai_usage_units_check check (units between 1 and 600);
-- Lectures déjà comptées : 1 lecture = 30 secondes.
update public.ai_usage set units = 30 where kind = 'tts' and units = 1;

drop function if exists public.consume_ai_credit(uuid, text, int);
create function public.consume_ai_credit(p_user uuid, p_kind text, p_limit int, p_units int default 1)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  used int;
  new_id uuid;
begin
  if p_units < 1 or p_units > 600 then
    raise exception 'invalid units';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 42));
  -- la voix a son propre compteur (en secondes) ; les générations ne comptent pas la voix
  select coalesce(sum(units), 0) into used from public.ai_usage
    where user_id = p_user and created_at >= date_trunc('month', now())
      and ((p_kind = 'tts' and kind = 'tts') or (p_kind <> 'tts' and kind <> 'tts'));
  if used + p_units > p_limit then
    return null;
  end if;
  insert into public.ai_usage (user_id, kind, units) values (p_user, p_kind, p_units) returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.consume_ai_credit(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.consume_ai_credit(uuid, text, int, int) to service_role;

-- Secondes de voix utilisées ce mois-ci par l'utilisateur connecté (tableau de bord).
create or replace function public.voice_seconds_used()
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(sum(units), 0)::int from public.ai_usage
   where user_id = (select auth.uid()) and kind = 'tts' and created_at >= date_trunc('month', now());
$$;
revoke all on function public.voice_seconds_used() from public, anon;
grant execute on function public.voice_seconds_used() to authenticated;
