import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, ScanText, Type } from "lucide-react";
import { getSession } from "@/lib/session";
import { getDict } from "@/lib/i18n/server";
import { CourseTabs } from "@/components/CourseTabs";

export default async function CourseLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getSession();
  const { t, locale } = await getDict();
  // La RLS garantit qu'un étudiant ne voit que ses propres cours.
  const { data: course } = await supabase.from("courses").select("id, title, source_type, char_count, created_at").eq("id", id).maybeSingle();
  if (!course) notFound();
  const Icon = course.source_type === "pdf" ? FileText : course.source_type === "pdf_ocr" ? ScanText : Type;
  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <Link href="/history" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand-700">
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t.nav.history}
        </Link>
        <div className="mt-2 flex items-center gap-3 sm:mt-3">
          <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lift sm:inline-flex"><Icon className="h-6 w-6" aria-hidden /></span>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-3xl">{course.title}</h1>
            <p className="text-xs text-slate-500 sm:text-sm">
              {new Date(course.created_at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })} · {course.char_count.toLocaleString(locale)} car.
            </p>
          </div>
        </div>
      </div>
      {course.source_type === "pdf_ocr" && <p className="rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200">{t.course.ocrNote}</p>}
      <CourseTabs id={course.id} />
      {children}
    </div>
  );
}
