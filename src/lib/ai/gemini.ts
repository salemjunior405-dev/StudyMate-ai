import "server-only";
import { GoogleGenAI, ApiError, ThinkingLevel } from "@google/genai";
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

export function rankTtsModels(names: string[]): string[] {
  const ids = [...new Set(names.map((n) => n.replace(/^models\//, "")))].filter((id) => /^gemini-[\d.]+-.*tts/.test(id));
  // flash avant pro (quota gratuit plus large), versions récentes d'abord
  return ids.sort((a, b) => Number(b.includes("flash")) - Number(a.includes("flash")) || byVersion(a, b)).slice(0, 4);
}

let listed: { at: number; names: Promise<string[]> } | null = null;
async function modelNames(): Promise<string[]> {
  if (!listed || Date.now() - listed.at > 6 * 3600e3) {
    const names = (async () => {
      const out: string[] = [];
      let page = "";
      for (let i = 0; i < 5; i++) {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000${page ? `&pageToken=${page}` : ""}`, {
          headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) throw new AIError(res.status === 429 ? "rate_limited" : "unavailable", `list models ${res.status}`);
        const j = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[]; nextPageToken?: string };
        for (const m of j.models ?? []) if (m.supportedGenerationMethods?.includes("generateContent")) out.push(m.name);
        if (!j.nextPageToken) break;
        page = j.nextPageToken;
      }
      return out;
    })();
    listed = { at: Date.now(), names: names.catch((e) => { listed = null; throw e; }) };
  }
  return listed.names;
}

type Kind = "text" | "tts" | "tutor";

/** Tuteur : les modèles « flash-lite » d'abord (réponse la plus rapide), puis les « flash ». */
export function rankTutorModels(names: string[]): string[] {
  const r = rankModels(names);
  return [...r.filter((m) => m.includes("flash-lite")), ...r.filter((m) => !m.includes("flash-lite"))];
}

async function candidates(kind: Kind): Promise<string[]> {
  const forced = kind === "tts" ? process.env.GEMINI_TTS_MODEL : kind === "tutor" ? process.env.GEMINI_TUTOR_MODEL : process.env.GEMINI_MODEL;
  if (forced) return forced.split(",").map((m) => m.trim()).filter(Boolean);
  const ranked = (kind === "tts" ? rankTtsModels : kind === "tutor" ? rankTutorModels : rankModels)(await modelNames());
  if (!ranked.length) throw new AIError("unavailable", `no ${kind} model available`);
  return ranked;
}

/** Modèles momentanément écartés (saturés ou quota atteint) jusqu'à l'instant indiqué. */
const coolUntil = new Map<string, number>();
const RETRYABLE = new Set([404, 429, 500, 502, 503, 504]);
const BUDGET_MS = 50_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Exécute `run` sur le premier modèle disponible ; bascule et réessaie tout seul en cas de saturation. */
/** `onePass` : un seul essai par modèle libre, sans attente (une solution de secours existe côté appelant). */
export async function withModels<T>(run: (model: string) => Promise<T>, kind: Kind = "text", budgetMs = BUDGET_MS, onePass = false): Promise<T> {
  const deadline = Date.now() + budgetMs;
  let lastErr: unknown;
  let wait = 1500;
  while (Date.now() < deadline) {
    const all = await candidates(kind);
    const now = Date.now();
    const ready = all.filter((m) => (coolUntil.get(m) ?? 0) <= now);
    if (!ready.length) {
      if (onePass) break;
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
    if (onePass) break;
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

/** Tuteur : réflexion minimale pour que la réponse commence presque tout de suite.
 *  Gemini 3+ : niveau « MINIMAL » ; Gemini 2.x : budget de réflexion 0. */
export function fastThinking(model: string) {
  return version(model) >= 3 ? { thinkingLevel: ThinkingLevel.MINIMAL } : { thinkingBudget: 0 };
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
    const t0 = Date.now();
    const { iter, first, model: used } = await withModels(async (model) => {
      const config = { systemInstruction: `${opts.system}\n\n${courseBlock(opts.course)}`, maxOutputTokens: 8000 };
      let stream;
      try {
        stream = await ai().models.generateContentStream({ model, contents, config: { ...config, thinkingConfig: fastThinking(model) } });
      } catch (e) {
        // modèle qui refuse ce réglage de réflexion : on relance sans
        if (!(e instanceof ApiError) || e.status !== 400) throw e;
        stream = await ai().models.generateContentStream({ model, contents, config });
      }
      const iter = stream[Symbol.asyncIterator]();
      const first = await iter.next();
      return { iter, first, model };
    }, "tutor");
    console.log(`[tutor] ${used} : premier mot en ${Date.now() - t0} ms`);
    for (let r = first; !r.done; r = await iter.next()) {
      checkFinish(r.value);
      if (r.value.text) yield r.value.text;
    }
  } catch (e) {
    mapError(e);
  }
}
