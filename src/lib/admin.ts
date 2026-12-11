import "server-only";

/**
 * Propriétaires de l'application : identifiants de compte listés dans ADMIN_USER_IDS (variable d'environnement
 * du serveur, séparés par des virgules). Eux seuls voient la page Statistiques ; pour tout autre compte elle n'existe pas.
 */
export function isAdmin(userId: string): boolean {
  return (process.env.ADMIN_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .includes(userId);
}
export const adminIds = () => (process.env.ADMIN_USER_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
