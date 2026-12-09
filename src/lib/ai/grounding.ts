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
