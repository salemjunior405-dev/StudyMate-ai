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
 * Choix des modèles : GEMINI_MODEL s'il est défini, sinon les modèles « flash » que la clé peut utiliser,
 * d'après la liste renvoyée par Google (les noms changent à chaque génération de modèles).
 * Quand un modèle est saturé (503) ou que son quota gratuit est atteint (429), on passe AUTOMATIQUEMENT
 * au suivant et on réessaie, pour que l'étudiant n'ait pas à appuyer plusieurs fois.
 */
const version = (id: string) => Number(id.match(/^gemini-(\d+(?:\.\d+)?)-/)?.[1] ?? 0);
const byVersion = (a: string, b: string) => version(b) - version(a);
export function rankModels(names: string[]): string[] {
  const ids = [...new Set(names.map((n) => n.replace(/^models\//, "")))];
  const excluded = /(image|tts|audio|live|embedding|thinking|computer|robotics|native)/;
  const stable = ids.filter((id) => /^gemini-\d+(\.\d+)?-flash$/.test(id)).sort(byVersion);
  const lite = ids.filter((id) => /^gemini-\d+(\.\d+)?-flash-lite$/.test(id)).sort(byVersion);
  const other = ids
    .filter((id) => /^gemini-[\d.]+-flash/.test(id) && !excluded.test(id) && !stable.includes(id) && !lite.includes(id))
    .sort(byVersion);
  return [...stable, ...lite, ...other].slice(0, 6);
}
export function pickFlashModel(names: string[]): string | null {
  return rankModels(names)[0] ?? null;
}

let listed: { at: number; models: Promise<string[]> } | null = null;
async function candidates(): Promise<string[]> {
  if (process.env.GEMINI_MODEL) return process.env.GEMINI_MODEL.split(",").map((m) => m.trim()).filter(Boolean);
  if (!listed || Date.now() - listed.at > 6 * 3600e3) {
    const models = (async () => {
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
      const ranked = rankModels(names);
      if (!ranked.length) throw new AIError("unavailable", "no flash model available");
      console.info("[gemini] modèles candidats :", ranked.join(", "));
      return ranked;
    })();
    listed = { at: Date.now(), models: models.catch((e) => { listed = null; throw e; }) };
  }
  return listed.models;
}

/** Modèles momentanément écartés (saturés ou quota atteint) jusqu'à l'instant indiqué. */
const coolUntil = new Map<string, number>();
const RETRYABLE = new Set([404, 429, 500, 502, 503, 504]);
const BUDGET_MS = 50_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Exécute `run` sur le premier modèle disponible ; bascule et réessaie tout seul en cas de saturation. */
export async function withModels<T>(run: (model: string) => Promise<T>): Promise<T> {
  const deadline = Date.now() + BUDGET_MS;
  let lastErr: unknown;
  let wait = 1500;
  while (Date.now() < deadline) {
    const all = await candidates();
    const now = Date.now();
    const ready = all.filter((m) => (coolUntil.get(m) ?? 0) <= now);
    if (!ready.length) {
      const next = Math.min(...all.map((m) => coolUntil.get(m) ?? now));
      await sleep(Math.max(500, Math.min(next - now, wait, deadline - now)));
      wait = Math.min(wait * 2, 8000);
      if (Date.now() >= deadline) break;
      // aucun modèle libre : on retente quand même le meilleur plutôt que d'abandonner
      for (const m of all) coolUntil.delete(m);
      continue;
    }
    for (const m of ready) {
      try {
        return await run(m);
      } catch (e) {
        if (!(e instanceof ApiError) || !RETRYABLE.has(e.status)) throw e;
        lastErr = e;
        console.warn(`[gemini] ${m} indisponible (${e.status}), modèle suivant`);
        if (e.status === 404) listed = null;
        coolUntil.set(m, Date.now() + (e.status === 429 ? 60_000 : e.status === 404 ? 3600e3 : 20_000));
        if (Date.now() >= deadline) break;
      }
    }
  }
  throw lastErr ?? new AIError("unavailable", "budget dépassé");
}

function mapError(e: unknown): never {
  if (e instanceof AIError) throw e;
  if (e instanceof ApiError) {
    console.error("[gemini] API error", e.status, e.message);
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
      const r = await withModels((model) =>
        ai().models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: courseBlock(opts.course) }, { text: prompt }] }],
          config: { systemInstruction: opts.system, responseMimeType: "application/json", maxOutputTokens: 16000 },
        }),
      );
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
    const data = Buffer.from(pdf).toString("base64");
    const r = await withModels((model) =>
      ai().models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ inlineData: { mimeType: "application/pdf", data } }, { text: instruction }] }],
        config: { maxOutputTokens: 60000 },
      }),
    );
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
    // Bascule de modèle possible tant que rien n'a été envoyé : on attend le premier morceau avant de répondre.
    const { iter, first } = await withModels(async (model) => {
      const stream = await ai().models.generateContentStream({
        model,
        contents,
        config: { systemInstruction: `${opts.system}\n\n${courseBlock(opts.course)}`, maxOutputTokens: 8000 },
      });
      const iter = stream[Symbol.asyncIterator]();
      const first = await iter.next();
      return { iter, first };
    });
    for (let r = first; !r.done; r = await iter.next()) {
      checkFinish(r.value);
      if (r.value.text) yield r.value.text;
    }
  } catch (e) {
    mapError(e);
  }
}
