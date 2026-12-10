# StudyMate AI

> Étudie intelligemment, réussis brillamment.

Assistant d'étude pour étudiants universitaires : import de cours (texte ou PDF, y compris scannés), résumé structuré, quiz de 10 QCM corrigé, flashcards, tuteur IA ancré dans le cours. FR / EN, mobile-first, installable sur Android (PWA).

## Architecture

| Couche | Choix |
|---|---|
| Frontend + API | Next.js 15 (App Router), TypeScript, Tailwind CSS 4 |
| Auth, base de données, fichiers | Supabase (Auth e-mail/mot de passe, PostgreSQL avec RLS, Storage privé) |
| IA | API Claude (Anthropic) appelée **uniquement** depuis les routes serveur (`src/lib/ai/claude.ts`) |
| Mobile | PWA : manifeste, icônes, service worker (`public/sw.js`) |

Points de conception :

- **Isolation des données** : chaque table a une politique RLS `auth.uid() = user_id` ; des triggers empêchent de rattacher un résumé/quiz au cours d'un autre utilisateur ; les PDF sont dans un bucket privé, un dossier par utilisateur.
- **Offres et quotas inviolables** : la colonne `plan` n'est pas modifiable par le client (droits par colonne) ; la consommation IA (`ai_usage`) n'est écrite que par le backend via une fonction SQL atomique (`consume_ai_credit`, verrou par utilisateur). Le crédit est remboursé si la génération échoue.
- **Pas d'invention attribuée au cours** : chaque définition, réponse de quiz et flashcard doit citer un extrait mot pour mot du cours (`source_quote`). Le serveur vérifie que l'extrait existe (`src/lib/ai/grounding.ts`) : définitions et flashcards non retrouvées sont écartées, questions de quiz non vérifiées sont signalées à l'étudiant. Le tuteur marque « ⚠️ Hors cours » tout ce qui ne vient pas du cours. Le texte du cours est traité comme donnée, pas comme instruction.
- **PDF** : envoi direct navigateur → Supabase Storage (évite la limite de 4,5 Mo des fonctions Vercel), extraction côté serveur (`unpdf`). Si le PDF n'a pas de couche texte (scanné), OCR par Claude (lecture visuelle du PDF), qui consomme une génération. Le PDF est supprimé après extraction ; seul le texte est conservé. Un cron quotidien supprime les PDF orphelins (import interrompu).
- **Paiement** : page Premium et interface `PaymentProvider` (`src/lib/payments.ts`) prêtes pour carte bancaire et Mobile Money ; `/api/billing/checkout` renvoie 501 tant qu'aucun fournisseur n'est branché. Aucun paiement simulé.

Limites par offre : `src/lib/plans.ts` (gratuit : 20 générations/mois, PDF 5 Mo, 60 000 caractères ; Premium : 300, 25 Mo, 400 000).

## Services externes à configurer

| Service | Pourquoi | Clés |
|---|---|---|
| **Supabase** (supabase.com) | Auth, PostgreSQL, stockage des PDF | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publique), `SUPABASE_SERVICE_ROLE_KEY` (**secrète**) |
| **IA — au choix** : Google Gemini (aistudio.google.com, clé gratuite sans carte bancaire) **ou** Anthropic Claude (console.anthropic.com, payant) | Résumés, quiz, flashcards, tuteur, OCR | `GEMINI_API_KEY` **ou** `ANTHROPIC_API_KEY` (**secrète**). Si `GEMINI_API_KEY` est définie, Gemini est utilisé. |
| **Vercel** (vercel.com) — ou tout hébergeur Node | Hébergement + cron | `CRON_SECRET` |
| SMTP (ex. Resend, Brevo) — recommandé | E-mails de confirmation fiables (le SMTP intégré de Supabase est limité à quelques e-mails/heure) | dans Supabase → Auth → SMTP |
| **SasPay** (saspay.me) — prestataire utilisé si `SASPAY_API_KEY` est définie | Paiement Premium par Mobile Money, facturé en RWF (affichage en €) | `SASPAY_API_KEY` (`sk_live_…`, **secrète** ; `sk_test_…` = bac à sable), `SASPAY_WEBHOOK_SECRET` (**secrète**) ; prix : `PRICE_MONTHLY_RWF` (5300), `PRICE_ANNUAL_RWF` (53000). Webhook à déclarer : `https://<site>/api/billing/saspay` |
| **Flutterwave** (flutterwave.com) | Paiement Premium en EUR par carte (page de paiement hébergée ; `PAYMENT_CURRENCY=RWF` active aussi MTN Mobile Money) | `FLW_SECRET_KEY`, `FLW_WEBHOOK_HASH` (**secrètes**) ; `PAYMENT_CURRENCY` (EUR), prix en centimes : `PRICE_MONTHLY_MINOR` (330 = 3,30 €), `PRICE_ANNUAL_MINOR` (3300 = 33 €) |

Les clés secrètes ne sont lues que côté serveur ; aucune n'est préfixée `NEXT_PUBLIC_`.

## Développement local

Prérequis : Node 20+, Docker.

```bash
npm install
npx supabase start            # Postgres + Auth + Storage locaux, applique supabase/migrations
cp .env.example .env.local    # puis copier les clés affichées par `supabase start`
# ANTHROPIC_API_KEY=...  (ou AI_MOCK=1 pour des réponses simulées, local uniquement)
npm run dev
```

## Tests

```bash
npx supabase start
set -a; . ./.env.local; set +a
npx vitest run                          # unitaires + sécurité RLS (26 tests)
npm run build && AI_MOCK=1 npx next start -p 3100 &
node tests/e2e/flow.cjs                 # parcours complet dans Chromium (vue Pixel 7)
node tests/e2e/quota.cjs                # quota atteint, cours trop long
node tests/e2e/payment.cjs              # paiements contre un faux Flutterwave local (voir l'en-tête du fichier)
node tests/e2e/saspay.cjs               # paiements contre un faux SasPay local (serveur sur le port 3101, voir l'en-tête)
node tests/e2e/lock.cjs                 # verrouillage par empreinte (capteur virtuel), en-têtes de sécurité
node tests/e2e/install.cjs              # bouton « Télécharger l'application » (Android, iPhone, WhatsApp)
node tests/e2e/audio.cjs                # lecture audio (synthèse vocale simulée), taille du texte
node tests/e2e/reset.cjs                # bouton œil, mot de passe oublié via e-mail (Mailpit), nouveau mot de passe
```

`tests/make-fixtures.cjs` régénère les PDF de test (texte et scanné).

## Déploiement (Supabase + Vercel)

1. **Supabase** : créer un projet. Puis :
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push        # applique supabase/migrations (tables, RLS, quotas, bucket)
   ```
2. **Auth Supabase** (Dashboard → Authentication) :
   - URL Configuration → *Site URL* = `https://votre-domaine` ; *Redirect URLs* : ajouter `https://votre-domaine/auth/callback` et `https://votre-domaine/auth/confirm`.
   - Emails → Templates : coller `supabase/templates/confirmation.html` dans « Confirm signup » et `supabase/templates/recovery.html` dans « Reset password ». Ces modèles envoient des liens `/auth/confirm?token_hash=…` qui marchent même si l'e-mail est ouvert dans un autre navigateur que celui de l'inscription (appli Gmail sur téléphone).
   - Laisser « Confirm email » activé ; configurer un SMTP pour la production.
   - Mot de passe : longueur minimale 8.
3. **IA** : soit **Gemini** — aistudio.google.com → « Get API key » → `GEMINI_API_KEY` (offre gratuite sans carte, avec limites de requêtes par minute/jour ; sur l'offre gratuite Google peut utiliser les données envoyées pour améliorer ses produits — à mentionner dans vos conditions d'utilisation). Le modèle « flash » stable le plus récent accessible à la clé est choisi automatiquement ; `GEMINI_MODEL` permet d'en imposer un. Soit **Anthropic** : créer une clé API et définir une limite de dépense mensuelle.
4. **Vercel** : importer le dépôt, ajouter les variables de `.env.example` (sans `AI_MOCK`). `vercel.json` déclare le cron de nettoyage ; Vercel envoie `CRON_SECRET` automatiquement. Les routes IA déclarent `maxDuration = 300` : sur l'offre Hobby la limite effective peut être plus basse — vérifier la durée maximale de votre plan.
5. Vérifier : inscription → e-mail de confirmation → import d'un PDF → résumé → quiz. Sur Android/Chrome : menu → « Ajouter à l'écran d'accueil ».
6. **Paiements (Flutterwave)** :
   - Créer le compte marchand, choisir le Rwanda, compléter la vérification (KYC). Tant qu'elle n'est pas validée, seules les clés de **test** marchent.
   - Settings → API keys : copier la *Secret key* dans `FLW_SECRET_KEY` (Vercel).
   - Settings → Webhooks : URL `https://votre-domaine/api/billing/webhook` ; choisir un *Secret hash* (longue chaîne aléatoire) et le mettre aussi dans `FLW_WEBHOOK_HASH`.
   - Fonctionnement : Premium = période prépayée (30 ou 365 jours) qui s'ajoute à la période en cours ; pas de prélèvement automatique (impossible en Mobile Money). Premium n'est activé qu'après vérification du paiement auprès de Flutterwave (statut, montant, devise, référence), une seule fois par paiement.
   - Essayer d'abord avec les clés de test, puis passer aux clés live.
7. Passer un compte en Premium manuellement (cadeau, support) :
   ```sql
   update profiles set plan = 'premium', plan_expires_at = now() + interval '30 days' where id = '<uuid>';
   ```

## Coûts IA

Le modèle par défaut est `claude-opus-5-5` (le plus capable de la gamme Opus ; 4 $ / 20 $ par million de tokens entrée/sortie). Un cours de 60 000 caractères ≈ 15 000 tokens : un résumé ou un quiz coûte de l'ordre de quelques centimes ; l'OCR d'un long PDF scanné coûte nettement plus. Le cours est mis en cache de prompt, donc résumé + quiz + flashcards + questions au tuteur sur le même cours rapprochées réutilisent l'entrée à ~10 % du prix. Le modèle se change avec `AI_MODEL` (par ex. un modèle moins cher pour l'offre gratuite) — à valider sur des cours réels avant de basculer. Le repli automatique (`fallbacks: "default"`) est activé : si un classifieur de sécurité refuse une requête, l'API la relance sur un autre modèle.
