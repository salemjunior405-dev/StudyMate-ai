-- Arabe : nouvelle langue d'interface et de génération.
alter table public.profiles drop constraint if exists profiles_locale_check;
alter table public.profiles add constraint profiles_locale_check check (locale in ('fr', 'en', 'ar'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, locale)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when new.raw_user_meta_data ->> 'locale' in ('en', 'ar') then new.raw_user_meta_data ->> 'locale' else 'fr' end
  );
  return new;
end;
$$;
-- CREATE OR REPLACE conserve les droits existants ; on réapplique quand même la restriction (fonction interne).
revoke execute on function public.handle_new_user() from public, anon, authenticated;
