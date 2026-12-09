import { getSession } from "@/lib/session";
import { SummaryView } from "@/components/SummaryView";
import type { SummaryStored } from "@/lib/ai/schemas";

export default async function SummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile } = await getSession();
  const { data } = await supabase.from("summaries").select("id, study_level, content, created_at").eq("course_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return <SummaryView courseId={id} defaultLevel={profile?.study_level ?? "licence"} initial={data ? { ...data, content: data.content as SummaryStored } : null} />;
}
