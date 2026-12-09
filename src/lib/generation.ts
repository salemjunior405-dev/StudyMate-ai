import "server-only";
import { NextResponse } from "next/server";
import { aiErrorResponse, apiError, isUuid, loadCourse, requireUser, type Ctx } from "@/lib/api";
import { PLAN_LIMITS } from "@/lib/plans";
import { consumeCredit, refundCredit, type UsageKind } from "@/lib/quota";

/**
 * Squelette commun aux générations IA : auth → cours (RLS) → limites → crédit → génération → sauvegarde.
 * Le crédit est remboursé si la génération ou la sauvegarde échoue.
 */
export async function runGeneration(
  req: Request,
  kind: UsageKind,
  generate: (ctx: Ctx, course: { id: string; content: string }, body: Record<string, unknown>) => Promise<NextResponse>,
) {
  const ctx = await requireUser();
  if (ctx instanceof NextResponse) return ctx;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (!isUuid(body.courseId)) return apiError("badRequest", 400);

  const course = await loadCourse(ctx, body.courseId);
  if (!course) return apiError("notFound", 404);
  if (course.content.length > PLAN_LIMITS[ctx.plan].maxCourseChars) return apiError("tooLong", 413);

  const usageId = await consumeCredit(ctx.userId, kind, ctx.plan);
  if (!usageId) return apiError("quota", 429);
  try {
    const res = await generate(ctx, course, body);
    if (!res.ok) await refundCredit(usageId);
    return res;
  } catch (e) {
    await refundCredit(usageId);
    return aiErrorResponse(e);
  }
}
