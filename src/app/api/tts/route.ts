import { NextResponse } from "next/server";
import { ApiError as GeminiApiError } from "@google/genai";
import { apiError, requireUser } from "@/lib/api";
import { consumeCredit, refundCredit } from "@/lib/quota";
import { AIError } from "@/lib/ai/errors";
import { cacheKeys, cachedAudio, pcmToMp3, synthesize, TTS_MAX_CHARS, ttsAvailable } from "@/lib/ai/tts";
import { env } from "@/lib/env";
import { warmPiper } from "@/lib/ai/piper";
import { voiceSecondsFor } from "@/lib/plans";
import { isLocale, type Locale } from "@/lib/i18n/dict";

export const maxDuration = 60;

const audio = (buf: Buffer) =>
  new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });

/** Voix naturelle d'un passage court. Le cache ne consomme pas de quota ; une génération consomme sa durée estimée en secondes. */
export async function POST(req: Request) {
  const ctx = await requireUser();
  if (ctx instanceof NextResponse) return ctx;
  const body = await req.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const locale: Locale = isLocale(body?.locale) ? body.locale : "fr";
  if (!text || text.length > TTS_MAX_CHARS) return apiError("badRequest", 400);
  if (!ttsAvailable(locale) && !env.aiMock()) return NextResponse.json({ error: "voiceUnavailable" }, { status: 503 });

  if (env.aiMock()) {
    // Tests locaux : un bip court, décompté comme une vraie lecture (sans appel externe).
    if (text.includes("[[voix-indisponible]]")) return NextResponse.json({ error: "voiceUnavailable" }, { status: 503 });
    const id = await consumeCredit(ctx.userId, "tts", ctx.plan, voiceSecondsFor(text));
    if (!id) return NextResponse.json({ error: "voiceQuota" }, { status: 429 });
    const pcm = Buffer.alloc(24000 * 2 * 0.4);
    for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(Math.sin(i / 8) * 6000), i * 2);
    return audio(pcmToMp3(pcm, 24000));
  }
  const keys = cacheKeys(text, locale);
  const [kore, backup] = await Promise.all([
    cachedAudio(keys.gemini).catch(() => null),
    keys.piper ? cachedAudio(keys.piper).catch(() => null) : null,
  ]);
  // Français : seule la voix Jessica est servie (l'ancien audio Google, avec souffle, est ignoré).
  const hit = keys.piper ? backup : kore;
  if (hit) return audio(hit);

  const usageId = await consumeCredit(ctx.userId, "tts", ctx.plan, voiceSecondsFor(text));
  if (!usageId) return NextResponse.json({ error: "voiceQuota" }, { status: 429 });
  try {
    return audio(await synthesize(text, locale));
  } catch (e) {
    await refundCredit(usageId);
    console.error("[tts]", e instanceof GeminiApiError ? `${e.status} ${e.message}` : e);
    const limited = (e instanceof GeminiApiError && e.status === 429) || (e instanceof AIError && e.code === "rate_limited");
    return NextResponse.json({ error: limited ? "voiceBusy" : "voiceUnavailable" }, { status: limited ? 429 : 503 });
  }
}

/** Préchauffage : charge le modèle de voix en mémoire (appelé à l'affichage d'un bouton « Écouter »). Ne génère rien. */
export async function GET() {
  if (!env.aiMock()) {
    try { warmPiper(); } catch (e) { console.error("[tts] warm", e); }
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
