// Découpage du texte à lire en passages (utilisé par le lecteur audio).

/** Plan de lecture : 1er passage très court (le son démarre tout de suite), puis des passages de plus en plus longs,
 *  chacun préparé pendant la lecture du précédent. */
export function planChunks(text: string): string[] {
  const [first = "", ...rest] = chunkText(text, 120);
  const [second = "", ...more] = chunkText(rest.join(" "), 260);
  return [first, second, ...chunkText(more.join(" "), 500)].filter(Boolean);
}

/** Découpe en passages (phrases entières). */
export function chunkText(text: string, max = 220): string[] {
  const clean = text.replace(/\*\*|__|`|#+\s*|^\s*([-*_]\s*){3,}$/gm, "").replace(/\s+/g, " ").trim();
  const sentences = clean.match(/[^.!?;:…]+[.!?;:…]*\s*/g) ?? [clean];
  const out: string[] = [];
  let cur = "";
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > max) {
      if (cur) { out.push(cur); cur = ""; }
      // phrase trop longue : coupée à une virgule ou entre deux mots, jamais au milieu d'un mot
      let rest = s;
      while (rest.length > max) {
        const head = rest.slice(0, max);
        const cut = Math.max(head.lastIndexOf(", "), head.lastIndexOf(" "));
        const at = cut > max * 0.4 ? cut + 1 : max;
        out.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      if (rest) cur = rest;
      continue;
    }
    if ((cur + " " + s).trim().length > max) { out.push(cur); cur = s; } else cur = (cur + " " + s).trim();
  }
  if (cur) out.push(cur);
  return out;
}
