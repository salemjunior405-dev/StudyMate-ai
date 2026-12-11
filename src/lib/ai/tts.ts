import "server-only";
import { createHash } from "node:crypto";
import { ApiError, GoogleGenAI } from "@google/genai";
import { Mp3Encoder } from "@breezystack/lamejs";
import { createAdminClient } from "@/lib/supabase/admin";
import { AIError } from "./errors";
import { withModels } from "./gemini";
import { piperAvailable, piperVoice, synthesizePiper } from "./piper";
import { after } from "next/server";
import type { Locale } from "@/lib/i18n/dict";

/**
 * Voix naturelle : voix de femme Gemini « Kore ». Si Google refuse (quota gratuit de 10 voix/jour atteint,
 * service saturé), le français passe sur la voix de femme Piper générée sur notre serveur (illimitée) :
 * seule la limite de l'offre de l'étudiant compte, la voix du téléphone n'arrive qu'une fois cette limite atteinte.
 * Encodée en MP3 (≈ 8 Ko/s), mise en cache dans un bucket privé : un passage n'est généré (et décompté) qu'une fois.
 */
export const TTS_MAX_CHARS = 700;
const BUCKET = "tts-audio";
let client: GoogleGenAI | null = null;
const ai = () => (client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!, apiVersion: "v1beta" }));
// « Kore » : voix de femme claire et posée (catalogue Gemini TTS). Modifiable avec GEMINI_TTS_VOICE.
const voice = () => process.env.GEMINI_TTS_VOICE || "Kore";
const hasGemini = () => Boolean(process.env.GEMINI_API_KEY);

/** Quota Google atteint : on n'essaie plus Gemini pendant un moment (démarrage immédiat avec la voix de secours). */
let geminiPausedUntil = 0;
const PAUSE_MS = 15 * 60_000;

export const ttsAvailable = (locale: Locale = "fr") => piperAvailable(locale) || hasGemini();

const keyFor = (engine: string, text: string, locale: Locale) =>
  createHash("sha256").update(`v6|${engine}|${locale}|${text}`).digest("hex") + ".mp3";

/** Clés de cache, dans l'ordre de préférence : voix Kore d'abord, puis voix de secours du serveur. */
export function cacheKeys(text: string, locale: Locale): { gemini: string; piper: string | null } {
  return { gemini: keyFor(voice(), text, locale), piper: piperAvailable(locale) ? keyFor(`piper:${piperVoice()}`, text, locale) : null };
}

/**
 * Nettoie la fin (et le début) de l'audio avant l'encodage :
 *  - supprime le souffle / bruit de fond après le dernier mot ;
 *  - supprime un bruit isolé et bref qui suit un silence (artefact parfois ajouté par la synthèse) ;
 *  - fondu de sortie + silence numérique final : plus de « clic » quand la lecture s'arrête.
 */
/**
 * Débruitage pendant la parole :
 *  - filtre passe-haut 80 Hz : retire le grondement et le décalage continu (source de « clics ») ;
 *  - porte de bruit douce : entre les mots et les phrases, le souffle de fond est atténué (−20 dB),
 *    avec maintien et relâchement progressifs pour ne jamais couper la fin d'un mot.
 */
export function denoisePcm(input: Int16Array, rate: number): Int16Array {
  const n = input.length;
  if (n < rate * 0.1) return input;
  // 1. passe-haut du 1er ordre (80 Hz)
  const rc = 1 / (2 * Math.PI * 80), dt = 1 / rate, a = rc / (rc + dt);
  const hp = new Float32Array(n);
  let prevX = input[0], prevY = 0;
  for (let i = 0; i < n; i++) {
    const y = a * (prevY + input[i] - prevX);
    hp[i] = y; prevY = y; prevX = input[i];
  }
  // 2. énergie par fenêtres de 10 ms
  const win = Math.max(1, Math.round(rate * 0.01));
  const nw = Math.ceil(n / win);
  const rms = new Float64Array(nw);
  for (let w = 0; w < nw; w++) {
    let sum = 0, c = 0;
    for (let i = w * win; i < Math.min(n, (w + 1) * win); i++, c++) sum += hp[i] * hp[i];
    rms[w] = Math.sqrt(sum / Math.max(1, c));
  }
  const sorted = Array.from(rms).sort((x, y) => x - y);
  const floor = sorted[Math.floor(nw * 0.1)] || 0; // niveau du souffle de fond
  const loud = sorted[Math.floor(nw * 0.9)] || 1; // niveau de la parole
  const th = Math.max(floor * 2.5, loud * 0.04, 60);
  // 3. porte : gain cible par fenêtre, avec maintien de 120 ms après la parole
  const holdW = Math.round(120 / 10);
  const target = new Float32Array(nw);
  let hold = 0;
  for (let w = 0; w < nw; w++) {
    if (rms[w] >= th) hold = holdW;
    else if (hold > 0) hold--;
    target[w] = rms[w] >= th || hold > 0 ? 1 : 0.1;
  }
  // 4. gain lissé échantillon par échantillon : ouverture 5 ms, fermeture 80 ms
  const att = 1 - Math.exp(-1 / (rate * 0.005)), rel = 1 - Math.exp(-1 / (rate * 0.08));
  const out = new Int16Array(n);
  let g = target[0];
  for (let i = 0; i < n; i++) {
    const t = target[Math.floor(i / win)];
    g += (t - g) * (t > g ? att : rel);
    out[i] = Math.max(-32768, Math.min(32767, Math.round(hp[i] * g)));
  }
  return out;
}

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
  return encodeMp3(cleanPcm(denoisePcm(new Int16Array(aligned.buffer), sampleRate), sampleRate), sampleRate);
}

function encodeMp3(samples: Int16Array, sampleRate: number): Buffer {
  const enc = new Mp3Encoder(1, sampleRate, 96); // 96 kb/s : moins d'artefacts de compression sur la voix
  const parts: Uint8Array[] = [];
  for (let i = 0; i < samples.length; i += 1152 * 20) parts.push(enc.encodeBuffer(samples.subarray(i, i + 1152 * 20)));
  parts.push(enc.flush());
  return Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength)));
}

export async function cachedAudio(key: string): Promise<Buffer | null> {
  const { data } = await createAdminClient().storage.from(BUCKET).download(key);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}

/** Mise en cache sans faire attendre l'étudiant (envoi après la réponse). */
function store(key: string, mp3: Buffer) {
  const up = () => createAdminClient().storage.from(BUCKET).upload(key, mp3, { contentType: "audio/mpeg", upsert: true }).then(() => undefined, () => undefined);
  try { after(up); } catch { void up(); }
}

export async function synthesize(text: string, locale: Locale): Promise<Buffer> {
  const keys = cacheKeys(text, locale);
  if (hasGemini() && (Date.now() >= geminiPausedUntil || !keys.piper)) {
    try {
      return await synthesizeGemini(text, keys.gemini, Boolean(keys.piper));
    } catch (e) {
      if (!keys.piper) throw e;
      const limited = (e instanceof ApiError && e.status === 429) || (e instanceof AIError && e.code === "rate_limited");
      if (limited) geminiPausedUntil = Date.now() + PAUSE_MS;
      console.warn("[tts] Gemini indisponible, voix du serveur :", (e as Error).message);
    }
  }
  if (!keys.piper) throw new AIError("unavailable", "no voice");
  const { pcm, rate } = synthesizePiper(text);
  const mp3 = encodeMp3(cleanPcm(pcm, rate), rate); // voix déjà propre : pas de porte de bruit
  store(keys.piper, mp3);
  return mp3;
}

async function synthesizeGemini(text: string, key: string, hasBackup: boolean): Promise<Buffer> {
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
    hasBackup ? 12_000 : 25_000,
    hasBackup, // voix de secours disponible : pas d'attente si Google refuse
  );
  const part = (r.candidates?.[0]?.content?.parts as Part[] | undefined)?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) throw new AIError("unavailable", "no audio in response");
  const rate = Number(part.inlineData.mimeType?.match(/rate=(\d+)/)?.[1] ?? 24000);
  const mp3 = pcmToMp3(Buffer.from(part.inlineData.data, "base64"), rate);
  store(key, mp3);
  return mp3;
}
