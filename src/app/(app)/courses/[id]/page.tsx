import { getSession } from "@/lib/session";
import { DeleteCourse } from "@/components/DeleteCourse";

export default async function CourseSource({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getSession();
  const { data: course } = await supabase.from("courses").select("id, content").eq("id", id).single();
  return (
    <div className="space-y-4">
      <article className="card max-h-[60vh] overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{course?.content}</article>
      <DeleteCourse id={id} />
    </div>
  );
}
