import "server-only";
import { GoogleGenAI, ApiError } from "@google/genai";
import { z } from "zod";
import { courseBlock } from "./prompts";
import { AIError } from "./errors";

/**
 * Fournisseur Google Gemini (offre gratuite possible, sans carte bancaire).
 * Utilisé automatiquement quand GEMINI_API_KEY est défini.
 */
let client: GoogleGenAI | null = null;
const ai = () => (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! }));

/**
 * Choix du modèle : GEMINI_MODEL s'il est défini, sinon le meilleur modèle « flash » stable que la clé
 * peut utiliser, d'après la liste renvoyée par Google (les noms changent à chaque génération de modèles).
 */
let resolved: Promise<string> | null = null;
export function pickFlashModel(names: string[]): string | null {
  const ids = names.map((n) => n.replace(/^models\//, ""));
  const version = (id: string) => Number(id.match(/^gemini-(\d+(?:\.\d+)?)-/)?.[1] ?? 0);
  const stable = ids.filter((id) => /^gemini-\d+(\.\d+)?-flash$/.test(id)).sort((a, b) => version(b) - version(a));
  if (stable.length) return stable[0];
  const anyFlash = ids.filter((id) => /^gemini-[\d.]+-flash/.test(id) && !/(lite|image|tts|audio|live|embedding|thinking)/.test(id)).sort((a, b) => version(b) - version(a));
  return anyFlash[0] ?? null;
}
async function model(): Promise<string> {
  if (process.env.GEMINI_MODEL) return process.env.GEMINI_MODEL;
  resolved ??= (async () => {
    const names: string[] = [];
    let page = "";
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000${page ? `&pageToken=${page}` : ""}`, {
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new AIError(res.status === 429 ? "rate_limited" : "unavailable", `list models ${res.status}`);
      const j = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[]; nextPageToken?: string };
      for (const m of j.models ?? []) if (m.supportedGenerationMethods?.includes("generateContent")) names.push(m.name);
      if (!j.nextPageToken) break;
      page = j.nextPageToken;
    }
    const best = pickFlashModel(names);
    if (!best) throw new AIError("unavailable", "no flash model available");
    console.info("[gemini] modèle choisi :", best);
    return best;
  })().catch((e) => { resolved = null; throw e; });
  return resolved;
}

function mapError(e: unknown): never {
  if (e instanceof AIError) throw e;
  if (e instanceof ApiError) {
    console.error("[gemini] API error", e.status, e.message);
    if (e.status === 404) resolved = null; // modèle retiré : on refera la liste au prochain appel
    if (e.status === 429) throw new AIError("rate_limited");
    throw new AIError("unavailable", e.message);
  }
  console.error("[gemini] unexpected error", e);
  throw new AIError("unavailable");
}

type Resp = { text?: string; candidates?: { finishReason?: string }[]; promptFeedback?: { blockReason?: string } };
function checkFinish(r: Resp) {
  if (r.promptFeedback?.blockReason) throw new AIError("refused");
  const f = r.candidates?.[0]?.finishReason;
  if (f === "SAFETY" || f === "PROHIBITED_CONTENT" || f === "BLOCKLIST" || f === "RECITATION") throw new AIError("refused");
  if (f === "MAX_TOKENS") throw new AIError("truncated");
}

export async function generateStructured<T extends z.ZodType>(opts: {
  schema: T;
  system: string;
  course: string;
  instruction: string;
}): Promise<z.infer<T>> {
  const jsonSchema = JSON.stringify(z.toJSONSchema(opts.schema));
  const prompt = `${opts.instruction}\n\nRéponds uniquement avec un objet JSON valide conforme à ce JSON Schema :\n${jsonSchema}`;
  try {
    // Une seconde tentative si le JSON reçu est invalide.
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await ai().models.generateContent({
        model: await model(),
        contents: [{ role: "user", parts: [{ text: courseBlock(opts.course) }, { text: prompt }] }],
        config: { systemInstruction: opts.system, responseMimeType: "application/json", maxOutputTokens: 16000 },
      });
      checkFinish(r);
      try {
        const parsed = opts.schema.safeParse(JSON.parse(r.text ?? ""));
        if (parsed.success) return parsed.data;
      } catch {
        /* JSON invalide : nouvelle tentative */
      }
    }
    throw new AIError("invalid_output");
  } catch (e) {
    mapError(e);
  }
}

export async function ocrPdf(pdf: Uint8Array, instruction: string): Promise<{ text: string; truncated: boolean }> {
  try {
    const r = await ai().models.generateContent({
      model: await model(),
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: "application/pdf", data: Buffer.from(pdf).toString("base64") } }, { text: instruction }] }],
      config: { maxOutputTokens: 60000 },
    });
    let truncated = false;
    try {
      checkFinish(r);
    } catch (e) {
      if (e instanceof AIError && e.code === "truncated") truncated = true;
      else throw e;
    }
    const text = (r.text ?? "").trim();
    if (!text || text.includes("NO_READABLE_TEXT")) throw new AIError("unreadable");
    return { text, truncated };
  } catch (e) {
    mapError(e);
  }
}

export async function* streamTutor(opts: {
  system: string;
  course: string;
  history: { role: "user" | "assistant"; content: string }[];
  question: string;
}): AsyncGenerator<string> {
  try {
    const contents = [
      ...opts.history.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      { role: "user", parts: [{ text: opts.question }] },
    ];
    const stream = await ai().models.generateContentStream({
      model: await model(),
      contents,
      config: { systemInstruction: `${opts.system}\n\n${courseBlock(opts.course)}`, maxOutputTokens: 8000 },
    });
    for await (const chunk of stream) {
      checkFinish(chunk);
      if (chunk.text) yield chunk.text;
    }
  } catch (e) {
    mapError(e);
  }
}
