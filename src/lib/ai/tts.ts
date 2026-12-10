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

export function cacheKey(text: string, locale: "fr" | "en") {
  return createHash("sha256").update(`v3|${voice()}|${locale}|${text}`).digest("hex") + ".mp3";
}

/**
 * Nettoie la fin (et le début) de l'audio avant l'encodage :
 *  - supprime le souffle / bruit de fond après le dernier mot ;
 *  - supprime un bruit isolé et bref qui suit un silence (artefact parfois ajouté par la synthèse) ;
 *  - fondu de sortie + silence numérique final : plus de « clic » quand la lecture s'arrête.
 */
export function cleanPcm(input: Int16Array, rate: number): Int16Array {
  const win = Math.max(1, Math.round(rate * 0.02)); // fenêtres de 20 ms
  const n = Math.floor(input.length / win);
  if (n < 3) return input;
  const rms = new Float64Array(n);
  for (let w = 0; w < n; w++) {
    let sum = 0;
    for (let i = w * win; i < (w + 1) * win; i++) sum += input[i] * input[i];
    rms[w] = Math.sqrt(sum / win);
  }
  const sorted = Array.from(rms).sort((x, y) => x - y);
  const loud = sorted[Math.floor(n * 0.9)] || 1; // niveau typique de la parole
  const speechTh = Math.max(loud * 0.12, 120); // en dessous : silence ou souffle
  const isSpeech = (w: number) => rms[w] >= speechTh;

  // dernier passage de parole, en ignorant un bref bruit isolé après un silence
  let end = n - 1;
  while (end >= 0 && !isSpeech(end)) end--;
  for (let guard = 0; guard < 3 && end > 0; guard++) {
    let start = end;
    while (start > 0 && isSpeech(start - 1)) start--;
    let gap = 0;
    let k = start - 1;
    while (k >= 0 && !isSpeech(k)) { gap++; k--; }
    const burstMs = (end - start + 1) * 20, gapMs = gap * 20;
    if (k >= 0 && gapMs >= 350 && burstMs <= 250) end = k; // bruit parasite : on le retire
    else break;
  }
  if (end < 0) return input;

  const keep = Math.min(input.length, (end + 1) * win + Math.round(rate * 0.12)); // 120 ms de queue naturelle
  const fadeOut = Math.min(keep, Math.round(rate * 0.06));
  const fadeIn = Math.min(keep, Math.round(rate * 0.008));
  const pad = Math.round(rate * 0.15); // silence final : rien ne reste « coupé net »
  const out = new Int16Array(keep + pad);
  for (let i = 0; i < keep; i++) {
    let g = 1;
    if (i < fadeIn) g = i / fadeIn;
    const fromEnd = keep - 1 - i;
    if (fromEnd < fadeOut) g *= fromEnd / fadeOut;
    out[i] = Math.round(input[i] * g);
  }
  return out;
}

export function pcmToMp3(pcm: Buffer, sampleRate: number): Buffer {
  const aligned = new Uint8Array(pcm.byteLength - (pcm.byteLength % 2)); // copie alignée (Int16Array exige un décalage pair)
  aligned.set(pcm.subarray(0, aligned.byteLength));
  const samples = cleanPcm(new Int16Array(aligned.buffer), sampleRate);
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

export async function synthesize(text: string, _locale: "fr" | "en", key: string): Promise<Buffer> {
  type Part = { inlineData?: { data?: string; mimeType?: string } };
  const r = await withModels(
    (model) =>
      ai().models.generateContent({
        model,
        // Le texte SEUL : toute consigne ajoutée (« Lis ce texte… ») finit parfois lue à voix haute avant le contenu.
        contents: [{ role: "user", parts: [{ text }] }],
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
