/** Vérifie qu'un extrait attribué au cours s'y trouve réellement (tolérant à la ponctuation/casse/espaces). */
export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function quoteInCourse(quote: string, course: string, normalizedCourse = normalize(course)): boolean {
  const q = normalize(quote);
  if (q.length < 8) return false;
  if (normalizedCourse.includes(q)) return true;
  // Tolère de légères coupures/ellipses : ≥ 80 % des 5-grammes de mots présents.
  const words = q.split(" ");
  if (words.length < 6) return false;
  let found = 0;
  let total = 0;
  for (let i = 0; i + 5 <= words.length; i++) {
    total++;
    if (normalizedCourse.includes(words.slice(i, i + 5).join(" "))) found++;
  }
  return found / total >= 0.8;
}

/**
 * Tableau remis au propre par l'IA : chaque valeur doit se trouver dans le cours.
 * Une ligne contenant une valeur introuvable est retirée ; un tableau sans ligne vérifiée est écarté.
 * Les en-têtes peuvent être traduits (résumé dans une autre langue que le cours) : ils ne sont pas vérifiés.
 */
export function groundTable<T extends { headers: string[]; rows: string[][] }>(table: T, normalizedCourse: string): T | null {
  const cellOk = (c: string) => {
    const n = normalize(c);
    return n === "" || normalizedCourse.includes(n);
  };
  const width = table.headers.length;
  const rows = table.rows
    .filter((r) => r.length > 0 && r.some((c) => c.trim()))
    .map((r) => (width && r.length > width ? r.slice(0, width) : r))
    .filter((r) => r.every(cellOk));
  return rows.length ? { ...table, rows } : null;
}
