import { NextResponse } from "next/server";
import { apiError, isUuid, requireUser } from "@/lib/api";
import { pptxFileName, summaryToPptx } from "@/lib/pptx";
import type { SummaryStored } from "@/lib/ai/schemas";

export const runtime = "nodejs";

/**
 * Télécharge le résumé en PowerPoint. Aucune IA appelée : ne consomme pas de génération.
 * Lien simple (GET) : fonctionne aussi dans l'application Android (gestionnaire de téléchargements).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return apiError("notFound", 404);
  const ctx = await requireUser();
  if (ctx instanceof NextResponse) return ctx;
  // RLS : seul le propriétaire du résumé le lit.
  const { data } = await ctx.supabase.from("summaries").select("content, courses(title)").eq("id", id).maybeSingle();
  if (!data) return apiError("notFound", 404);
  const course = data.courses as unknown as { title: string } | null;
  const summary = data.content as SummaryStored;
  try {
    const file = await summaryToPptx(summary, ctx.locale, course?.title ?? summary.title);
    const name = pptxFileName(summary.title || course?.title || "resume");
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("[pptx]", e);
    return apiError("generic", 500);
  }
}
