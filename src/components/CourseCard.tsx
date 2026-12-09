import Link from "next/link";
import { FileText, ScanText, Type } from "lucide-react";

export function CourseCard({ c, locale, extra }: { c: { id: string; title: string; source_type: string; char_count: number; created_at: string }; locale: string; extra?: React.ReactNode }) {
  const Icon = c.source_type === "pdf" ? FileText : c.source_type === "pdf_ocr" ? ScanText : Type;
  return (
    <Link href={`/courses/${c.id}`} className="card flex items-start gap-3 transition hover:ring-brand-300">
      <div className="rounded-xl bg-brand-50 p-2.5 text-brand-600"><Icon className="h-5 w-5" aria-hidden /></div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-semibold">{c.title}</h3>
        <p className="text-xs text-slate-500">
          {new Date(c.created_at).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} · {c.char_count.toLocaleString(locale)} car.
        </p>
        {extra}
      </div>
    </Link>
  );
}
