import { NextResponse } from "next/server";
import { apiError, isUuid, loadCourse, requireUser } from "@/lib/api";
import { isPremium, PLAN_LIMITS } from "@/lib/plans";
import { consumeCredit, refundCredit } from "@/lib/quota";
import { streamTutor } from "@/lib/ai/claude";
import { tutorSystem } from "@/lib/ai/prompts";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  const ctx = await requireUser();
  if (ctx instanceof NextResponse) return ctx;
  const body = await req.json().catch(() => null);
  const question = typeof body?.question === "string" ? body.question.trim().slice(0, 4000) : "";
  if (!isUuid(body?.courseId) || !question) return apiError("badRequest", 400);

  const course = await loadCourse(ctx, body.courseId);
  if (!course) return apiError("notFound", 404);
  const limits = PLAN_LIMITS[ctx.plan];
  if (course.content.length > limits.maxCourseChars) return apiError("tooLong", 413);

  const { data: past } = await ctx.supabase
    .from("tutor_messages")
    .select("role, content")
    .eq("course_id", course.id)
    .order("created_at", { ascending: false })
    .limit(limits.tutorHistoryMessages);
  // Historique chronologique commençant par un message utilisateur.
  const history = (past ?? []).reverse() as { role: "user" | "assistant"; content: string }[];
  while (history.length && history[0].role !== "user") history.shift();

  const usageId = await consumeCredit(ctx.userId, "tutor", ctx.plan);
  if (!usageId) return apiError("quota", 429);

  const stream = streamTutor({
    system: tutorSystem(ctx.locale, isPremium(ctx.plan)),
    course: course.content,
    history,
    question,
    effort: isPremium(ctx.plan) ? "medium" : "low",
    onDone: async (answer) => {
      await ctx.supabase.from("tutor_messages").insert([
        { course_id: course.id, user_id: ctx.userId, role: "user", content: question },
        { course_id: course.id, user_id: ctx.userId, role: "assistant", content: answer },
      ]);
    },
    onError: () => refundCredit(usageId),
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
