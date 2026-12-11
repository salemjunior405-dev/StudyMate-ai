import { NextResponse } from "next/server";
import { runGeneration } from "@/lib/generation";
import { generateStructured } from "@/lib/ai/claude";
import { genSystem, summaryPrompt } from "@/lib/ai/prompts";
import { SummaryApi, type SummaryStored } from "@/lib/ai/schemas";
import { groundTable, normalize, quoteInCourse } from "@/lib/ai/grounding";
import { STUDY_LEVELS, type StudyLevel } from "@/lib/plans";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";
export const maxDuration = 300;

export function POST(req: Request) {
  return runGeneration(req, "summary", async (ctx, course, body) => {
    const level = (STUDY_LEVELS as readonly string[]).includes(body.level as string)
      ? (body.level as StudyLevel)
      : (ctx.studyLevel as StudyLevel);
    const out = await generateStructured({
      schema: SummaryApi,
      system: genSystem(ctx.locale),
      course: course.content,
      instruction: summaryPrompt(level).instruction,
      mockKey: "summary",
    });
    const norm = normalize(course.content);
    // Une définition dont l'extrait est introuvable dans le cours est écartée : on ne l'attribue pas au cours.
    const stored: SummaryStored = {
      ...out,
      definitions: out.definitions
        .map((d) => ({ ...d, verified: quoteInCourse(d.source_quote, course.content, norm) }))
        .filter((d) => d.verified),
      // Tableaux : seules les lignes dont toutes les valeurs figurent dans le cours sont gardées.
      tables: (out.tables ?? []).map((t) => groundTable(t, norm)).filter((t) => t !== null),
    };
    const { data, error } = await ctx.supabase
      .from("summaries")
      .insert({ course_id: course.id, user_id: ctx.userId, study_level: level, content: stored })
      .select("id, study_level, content, created_at")
      .single();
    if (error) return apiError("generic", 500);
    return NextResponse.json(data);
  });
}
