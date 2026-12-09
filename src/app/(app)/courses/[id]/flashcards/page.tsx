import { getSession } from "@/lib/session";
import { FlashcardDeck } from "@/components/FlashcardDeck";

export default async function FlashcardsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getSession();
  const { data } = await supabase.from("flashcards").select("id, front, back, position, difficult").eq("course_id", id).order("position");
  return <FlashcardDeck courseId={id} initial={data ?? []} />;
}
