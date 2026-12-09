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
    const { text, totalPages } = await extractText(pdf, { mergePages: true });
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

export function cleanText(s: string): string {
  return s
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function isPdf(bytes: Uint8Array) {
  return bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
}
