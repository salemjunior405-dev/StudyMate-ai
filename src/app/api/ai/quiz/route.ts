import { NextResponse } from "next/server";
import { runGeneration } from "@/lib/generation";
import { AIError, generateStructured } from "@/lib/ai/claude";
import { genSystem, quizPrompt } from "@/lib/ai/prompts";
import { QuizApi, QuizStrict, type QuizQuestion } from "@/lib/ai/schemas";
import { normalize, quoteInCourse } from "@/lib/ai/grounding";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";
export const maxDuration = 300;

export function POST(req: Request) {
  return runGeneration(req, "quiz", async (ctx, course) => {
    const raw = await generateStructured({
      schema: QuizApi,
      system: genSystem(ctx.locale),
      course: course.content,
      instruction: quizPrompt().instruction,
      mockKey: "quiz",
    });
    const parsed = QuizStrict.safeParse(raw);
    if (!parsed.success) {
      console.error("[quiz] invalid structure", parsed.error.issues.slice(0, 3));
      throw new AIError("invalid_output");
    }
    const norm = normalize(course.content);
    const questions: QuizQuestion[] = parsed.data.questions.map((q) => ({
      ...q,
      verified: quoteInCourse(q.source_quote, course.content, norm),
    }));
    const { data, error } = await ctx.supabase
      .from("quizzes")
      .insert({ course_id: course.id, user_id: ctx.userId, questions })
      .select("id, questions, created_at")
      .single();
    if (error) return apiError("generic", 500);
    return NextResponse.json(data);
  });
}
