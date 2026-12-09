import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";
import { CourseTabs } from "@/components/CourseTabs";

export default async function CourseLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getSession();
  const { t } = await getDict();
  // La RLS garantit qu'un étudiant ne voit que ses propres cours.
  const { data: course } = await supabase.from("courses").select("id, title, source_type").eq("id", id).maybeSingle();
  if (!course) notFound();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold sm:text-2xl">{course.title}</h1>
      {course.source_type === "pdf_ocr" && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">{t.course.ocrNote}</p>}
      <CourseTabs id={course.id} />
      {children}
    </div>
  );
}
