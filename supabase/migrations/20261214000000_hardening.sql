-- Durcissement et performances (recommandations de l'audit Supabase).

-- 1. Fonctions internes (déclencheurs) : non appelables depuis l'API publique.
--    Les déclencheurs continuent de fonctionner : le droit EXECUTE n'est vérifié qu'à leur création.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.ensure_course_owner() from public, anon, authenticated;
revoke execute on function public.ensure_quiz_owner() from public, anon, authenticated;

-- 2. Règles d'accès : auth.uid() évalué une fois par requête au lieu d'une fois par ligne (même sécurité, plus rapide).
alter policy "profiles: lecture de son propre profil" on public.profiles using ((select auth.uid()) = id);
alter policy "profiles: mise à jour de son propre profil" on public.profiles using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
do $$
declare t text;
begin
  foreach t in array array['courses','summaries','quizzes','quiz_attempts','flashcards','tutor_messages']
  loop
    execute format('alter policy "%1$s: select propriétaire" on public.%1$I using ((select auth.uid()) = user_id)', t);
    execute format('alter policy "%1$s: insert propriétaire" on public.%1$I with check ((select auth.uid()) = user_id)', t);
    execute format('alter policy "%1$s: update propriétaire" on public.%1$I using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('alter policy "%1$s: delete propriétaire" on public.%1$I using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
alter policy "ai_usage: lecture propriétaire" on public.ai_usage using ((select auth.uid()) = user_id);
alter policy "subscriptions: lecture propriétaire" on public.subscriptions using ((select auth.uid()) = user_id);
alter policy "passkeys: lecture propriétaire" on public.passkeys using ((select auth.uid()) = user_id);

-- 3. Index sur user_id (suppression de compte et lectures par étudiant plus rapides).
create index if not exists flashcards_user_idx on public.flashcards (user_id);
create index if not exists quiz_attempts_user_idx on public.quiz_attempts (user_id);
create index if not exists quizzes_user_idx on public.quizzes (user_id);
create index if not exists subscriptions_user_idx on public.subscriptions (user_id);
create index if not exists summaries_user_idx on public.summaries (user_id);
create index if not exists tutor_messages_user_idx on public.tutor_messages (user_id);
