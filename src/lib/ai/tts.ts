import "server-only";
import { createHash } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { Mp3Encoder } from "@breezystack/lamejs";
import { createAdminClient } from "@/lib/supabase/admin";
import { AIError } from "./errors";
import { withModels } from "./gemini";

/**
 * Voix naturelle : synthèse vocale Gemini, encodée en MP3 (≈ 8 Ko/s, léger en données mobiles),
 * mise en cache dans un bucket privé : un même passage n'est généré (et décompté) qu'une seule fois.
 */
export const TTS_MAX_CHARS = 700;
const BUCKET = "tts-audio";
let client: GoogleGenAI | null = null;
const ai = () => (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, apiVersion: "v1beta" }));
const voice = () => process.env.GEMINI_TTS_VOICE || "Kore";

export const ttsAvailable = () => Boolean(process.env.GEMINI_API_KEY);

const STYLE = {
  fr: "Lis le texte suivant en français, d'une voix naturelle, claire et posée, comme un professeur bienveillant qui explique son cours :",
  en: "Read the following text in English, in a natural, clear and calm voice, like a kind teacher explaining a lesson:",
} as const;

export function cacheKey(text: string, locale: "fr" | "en") {
  return createHash("sha256").update(`v1|${voice()}|${locale}|${text}`).digest("hex") + ".mp3";
}

export function pcmToMp3(pcm: Buffer, sampleRate: number): Buffer {
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 2));
  const enc = new Mp3Encoder(1, sampleRate, 64);
  const parts: Uint8Array[] = [];
  for (let i = 0; i < samples.length; i += 1152 * 20) parts.push(enc.encodeBuffer(samples.subarray(i, i + 1152 * 20)));
  parts.push(enc.flush());
  return Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
}

export async function cachedAudio(key: string): Promise<Buffer | null> {
  const { data } = await createAdminClient().storage.from(BUCKET).download(key);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}

export async function synthesize(text: string, locale: "fr" | "en", key: string): Promise<Buffer> {
  type Part = { inlineData?: { data?: string; mimeType?: string } };
  const r = await withModels(
    (model) =>
      ai().models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: `${STYLE[locale]}\n\n${text}` }] }],
        config: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice() } } } },
      }),
    "tts",
    25_000,
  );
  const part = (r.candidates?.[0]?.content?.parts as Part[] | undefined)?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) throw new AIError("unavailable", "no audio in response");
  const rate = Number(part.inlineData.mimeType?.match(/rate=(\d+)/)?.[1] ?? 24000);
  const mp3 = pcmToMp3(Buffer.from(part.inlineData.data, "base64"), rate);
  await createAdminClient().storage.from(BUCKET).upload(key, mp3, { contentType: "audio/mpeg", upsert: true }).catch(() => undefined);
  return mp3;
}
