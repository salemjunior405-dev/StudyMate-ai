import "server-only";
import { extractText, getDocumentProxy } from "unpdf";

export type PdfExtraction =
  | { ok: true; text: string; pages: number; scanned: false }
  | { ok: true; text: string; pages: number; scanned: true }
  | { ok: false; reason: "unreadable" | "encrypted" };

/** Moins de N caractères utiles par page en moyenne => document probablement scanné (images). */
const MIN_CHARS_PER_PAGE = 80;

export async function extractPdfText(bytes: Uint8Array): Promise<PdfExtraction> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    let text: string, totalPages: number;
    try {
      ({ text, totalPages } = await layoutText(pdf));
    } catch (e) {
      console.warn("[pdf] mise en page non reconstruite, texte brut", e);
      ({ text, totalPages } = await extractText(pdf, { mergePages: true }));
    }
    const clean = cleanText(text);
    const useful = clean.replace(/\s/g, "").length;
    if (totalPages > 0 && useful / totalPages < MIN_CHARS_PER_PAGE) {
      return { ok: true, text: clean, pages: totalPages, scanned: true };
    }
    return { ok: true, text: clean, pages: totalPages, scanned: false };
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === "PasswordException") return { ok: false, reason: "encrypted" };
    console.error("[pdf] extraction failed", e);
    return { ok: false, reason: "unreadable" };
  }
}

type Pdf = Awaited<ReturnType<typeof getDocumentProxy>>;
type Item = { str: string; x: number; y: number; w: number; size: number };

/**
 * Texte page par page en conservant la structure des TABLEAUX : les mots d'une même ligne sont regroupés
 * selon leur position, et un grand espace horizontal entre deux mots marque une nouvelle cellule (« | »).
 * Les séparateurs ne sont gardés que sur des lignes consécutives à plusieurs cellules (vrai tableau) ;
 * ailleurs ils redeviennent de simples espaces.
 */
async function layoutText(pdf: Pdf): Promise<{ text: string; totalPages: number }> {
  const pages: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const items: Item[] = [];
    for (const it of content.items as { str?: string; transform?: number[]; width?: number }[]) {
      if (!it.str || !it.transform || !it.str.trim()) continue;
      const [a, b, , d, e, f] = it.transform;
      items.push({ str: it.str, x: e, y: f, w: it.width ?? 0, size: Math.max(1, Math.hypot(a, b) || Math.abs(d) || 10) });
    }
    pages.push(linesToText(groupLines(items)));
  }
  return { text: pages.join("\n\n"), totalPages: pdf.numPages };
}

export function groupLines(items: Item[]): string[][] {
  const sorted = [...items].sort((p, q) => q.y - p.y || p.x - q.x);
  const lines: Item[][] = [];
  for (const it of sorted) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line[0].y - it.y) <= Math.max(2, line[0].size * 0.45)) line.push(it);
    else lines.push([it]);
  }
  return lines.map((line) => {
    line.sort((p, q) => p.x - q.x);
    const cells: string[] = [];
    let cur = "", end = -Infinity;
    for (const it of line) {
      const gap = it.x - end;
      if (cur && gap > it.size * 1.1) { cells.push(cur.trim()); cur = it.str; }
      else cur += cur && gap > it.size * 0.12 && !/\s$/.test(cur) && !/^\s/.test(it.str) ? " " + it.str : it.str;
      end = it.x + it.w;
    }
    if (cur.trim()) cells.push(cur.trim());
    return cells;
  });
}

export function linesToText(lines: string[][]): string {
  const multi = lines.map((c) => c.length >= 2);
  const inTable = lines.map((_, i) => {
    if (!multi[i]) return false;
    let a = i, b = i;
    while (a > 0 && multi[a - 1]) a--;
    while (b < lines.length - 1 && multi[b + 1]) b++;
    return b - a + 1 >= 2; // au moins 2 lignes à plusieurs cellules d'affilée
  });
  return lines.map((cells, i) => (inTable[i] ? cells.join(" | ") : cells.join(" "))).join("\n");
}

export function cleanText(s: string): string {
  return s
    .replace(/\u0000/g, "")
    // tableau collé depuis Word / Excel : colonnes séparées par des tabulations → cellules « | »
    .replace(/^[^\n]*\t[^\n]*$/gm, (line) => line.split(/\t+/).map((c) => c.trim()).filter(Boolean).join(" | "))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function isPdf(bytes: Uint8Array) {
  return bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
}
