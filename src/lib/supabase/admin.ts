import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Client service_role : contourne la RLS. Usage strictement limité au serveur
 * (quotas, lecture du PDF importé). Ne jamais l'importer dans un composant client.
 */
export function createAdminClient() {
  return createClient(env.supabaseUrl(), env.supabaseServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
