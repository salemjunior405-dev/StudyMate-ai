function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variable d'environnement manquante : ${name}`);
  return v;
}

export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
  /** Gemini si sa clé est configurée (offre gratuite sans carte), sinon Claude. */
  aiProvider: (): "gemini" | "anthropic" => (process.env.GEMINI_API_KEY ? "gemini" : "anthropic"),
  geminiModel: () => process.env.GEMINI_MODEL || "gemini-flash-latest",
  aiModel: () => process.env.AI_MODEL || "claude-opus-5-5",
  /** Mode simulé pour les tests locaux uniquement ; refusé sur Vercel. */
  aiMock: () => process.env.AI_MOCK === "1" && !process.env.VERCEL,
};
