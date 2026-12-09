import { getSession } from "@/lib/session";
import { TutorChat } from "@/components/TutorChat";

export default async function TutorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, plan, limits } = await getSession();
  const { data } = await supabase.from("tutor_messages").select("id, role, content").eq("course_id", id).order("created_at", { ascending: false }).limit(limits.tutorHistoryMessages * 2);
  return <TutorChat courseId={id} plan={plan} initial={(data ?? []).reverse() as { id: string; role: "user" | "assistant"; content: string }[]} />;
}
