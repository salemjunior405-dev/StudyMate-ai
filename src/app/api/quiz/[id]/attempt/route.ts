import { NextResponse } from "next/server";
import { apiError, isUuid, requireUser } from "@/lib/api";
import type { QuizQuestion } from "@/lib/ai/schemas";

/** Le score est calculé côté serveur à partir du quiz enregistré, puis sauvegardé. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireUser();
  if (ctx instanceof NextResponse) return ctx;
  const { id } = await params;
  if (!isUuid(id)) return apiError("badRequest", 400);

  const { data: quiz } = await ctx.supabase.from("quizzes").select("id, questions").eq("id", id).single();
  if (!quiz) return apiError("notFound", 404);
  const questions = quiz.questions as QuizQuestion[];

  const body = await req.json().catch(() => null);
  const answers = Array.isArray(body?.answers) ? body.answers : null;
  if (!answers || answers.length !== questions.length) return apiError("badRequest", 400);
  const clean = answers.map((a: unknown) => (Number.isInteger(a) && (a as number) >= 0 && (a as number) <= 3 ? (a as number) : null));

  const score = questions.reduce((s, q, i) => s + (clean[i] === q.correct_index ? 1 : 0), 0);
  const { data, error } = await ctx.supabase
    .from("quiz_attempts")
    .insert({ quiz_id: quiz.id, user_id: ctx.userId, answers: clean, score, total: questions.length })
    .select("id, score, total, answers, created_at")
    .single();
  if (error) return apiError("generic", 500);
  return NextResponse.json(data);
}
