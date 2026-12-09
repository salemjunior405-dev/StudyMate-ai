import { getSession } from "@/lib/session";
import { QuizPlayer } from "@/components/QuizPlayer";
import type { QuizQuestion } from "@/lib/ai/schemas";

export default async function QuizPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getSession();
  const { data: quiz } = await supabase.from("quizzes").select("id, questions, created_at").eq("course_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: attempts } = quiz
    ? await supabase.from("quiz_attempts").select("id, score, total, created_at").eq("quiz_id", quiz.id).order("created_at", { ascending: false }).limit(5)
    : { data: [] };
  return <QuizPlayer courseId={id} initial={quiz ? { id: quiz.id, questions: quiz.questions as QuizQuestion[] } : null} attempts={attempts ?? []} />;
}
