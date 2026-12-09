import { NextResponse } from "next/server";
import { apiError, aiErrorResponse, requireUser } from "@/lib/api";
import { PLAN_LIMITS } from "@/lib/plans";
import { cleanText, extractPdfText, isPdf } from "@/lib/pdf";
import { consumeCredit, refundCredit } from "@/lib/quota";
import { ocrPdf } from "@/lib/ai/claude";
import { OCR_INSTRUCTION } from "@/lib/ai/prompts";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Taille max d'un PDF envoyé à l'IA pour OCR (limite de requête API de 32 Mo, base64 inclus). */
const OCR_MAX_BYTES = 20 * 1024 * 1024;

export async function POST(req: Request) {
  const ctx = await requireUser();
  if (ctx instanceof NextResponse) return ctx;
  const limits = PLAN_LIMITS[ctx.plan];

  const body = await req.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 200) : "";
  if (!title) return apiError("badRequest", 400);

  let content: string;
  let sourceType: "text" | "pdf" | "pdf_ocr" = "text";

  if (typeof body?.text === "string") {
    content = cleanText(body.text);
    if (content.length < 50) return apiError("badRequest", 400);
  } else if (typeof body?.storagePath === "string") {
    const path: string = body.storagePath;
    // Le chemin doit être dans le dossier de l'utilisateur (la RLS Storage le garantit aussi).
    if (!path.startsWith(`${ctx.userId}/`) || path.includes("..")) return apiError("badRequest", 400);

    const { data: file, error } = await ctx.supabase.storage.from("course-pdfs").download(path);
    // Le fichier n'est conservé que le temps de l'extraction : seul le texte est stocké.
    const cleanup = async () => {
      const { error: rmErr } = await ctx.supabase.storage.from("course-pdfs").remove([path]);
      if (rmErr) console.error("[courses] PDF cleanup failed", rmErr.message);
    };
    if (error || !file) return apiError("notFound", 404);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength > limits.maxPdfBytes) {
      await cleanup();
      return apiError("tooLarge", 413);
    }
    if (!isPdf(bytes)) {
      await cleanup();
      return apiError("unreadable", 422);
    }

    const extracted = await extractPdfText(bytes);
    if (!extracted.ok) {
      await cleanup();
      return apiError("unreadable", 422);
    }
    if (!extracted.scanned) {
      content = extracted.text;
      sourceType = "pdf";
    } else {
      // Document scanné : OCR via l'IA (consomme une génération).
      if (bytes.byteLength > OCR_MAX_BYTES) {
        await cleanup();
        return apiError("tooLarge", 413);
      }
      const usageId = await consumeCredit(ctx.userId, "ocr", ctx.plan);
      if (!usageId) {
        await cleanup();
        return apiError("quota", 429);
      }
      try {
        const { text } = await ocrPdf(bytes, OCR_INSTRUCTION);
        content = cleanText(text);
        sourceType = "pdf_ocr";
      } catch (e) {
        await refundCredit(usageId);
        await cleanup();
        return aiErrorResponse(e);
      }
    }
    await cleanup();
    if (content.replace(/\s/g, "").length < 50) return apiError("unreadable", 422);
  } else {
    return apiError("badRequest", 400);
  }

  if (content.length > limits.maxCourseChars) {
    return NextResponse.json({ error: "tooLong", max: limits.maxCourseChars, length: content.length }, { status: 413 });
  }

  const { data, error } = await ctx.supabase
    .from("courses")
    .insert({ title, content, source_type: sourceType, user_id: ctx.userId })
    .select("id")
    .single();
  if (error) {
    console.error("[courses] insert failed", error);
    return apiError("generic", 500);
  }
  return NextResponse.json({ id: data.id, sourceType });
}
