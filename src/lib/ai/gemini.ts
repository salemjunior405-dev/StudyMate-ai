import "server-only";
import { GoogleGenAI, ApiError } from "@google/genai";
import { z } from "zod";
import { env } from "@/lib/env";
import { courseBlock } from "./prompts";
import { AIError } from "./errors";

/**
 * Fournisseur Google Gemini (offre gratuite possible, sans carte bancaire).
 * Utilisé automatiquement quand GEMINI_API_KEY est défini.
 */
let client: GoogleGenAI | null = null;
const ai = () => (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! }));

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
      const r = await ai().models.generateContent({
        model: env.geminiModel(),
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
      model: env.geminiModel(),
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
      model: env.geminiModel(),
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
