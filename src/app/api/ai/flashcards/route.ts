import { PLAN_LIMITS } from "@/lib/plans";
import { NextResponse } from "next/server";
import { runGeneration } from "@/lib/generation";
import { generateStructured } from "@/lib/ai/claude";
import { flashcardsPrompt, genSystem } from "@/lib/ai/prompts";
import { FlashcardsApi } from "@/lib/ai/schemas";
import { normalize, quoteInCourse } from "@/lib/ai/grounding";
import { apiError } from "@/lib/api";

export const runtime = "nodejs";
export const maxDuration = 300;

export function POST(req: Request) {
  return runGeneration(req, "flashcards", async (ctx, course) => {
    const count = PLAN_LIMITS[ctx.plan].flashcardsPerDeck;
    const out = await generateStructured({
      schema: FlashcardsApi,
      system: genSystem(ctx.locale),
      course: course.content,
      instruction: flashcardsPrompt(count).instruction,
      mockKey: "flashcards",
      effort: "low",
    });
    const norm = normalize(course.content);
    // Seules les cartes dont la réponse est retrouvée dans le cours sont conservées.
    const cards = out.cards
      .filter((c) => c.front.trim() && c.back.trim() && quoteInCourse(c.source_quote, course.content, norm))
      .slice(0, count);
    if (cards.length === 0) return apiError("ai", 502);

    // Remplace le paquet précédent de ce cours (les cartes marquées difficiles repartent à zéro).
    await ctx.supabase.from("flashcards").delete().eq("course_id", course.id);
    const { data, error } = await ctx.supabase
      .from("flashcards")
      .insert(cards.map((c, i) => ({ course_id: course.id, user_id: ctx.userId, front: c.front, back: c.back, position: i })))
      .select("id, front, back, position, difficult")
      .order("position");
    if (error) return apiError("generic", 500);
    return NextResponse.json({ cards: data });
  });
}
