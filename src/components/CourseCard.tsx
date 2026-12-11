import Link from "next/link";
import { CHARS_ABBR } from "@/lib/i18n/dict";
import { ChevronRight, FileText, ScanText, Type } from "lucide-react";

const STYLES = {
  pdf: { Icon: FileText, cls: "bg-brand-50 text-brand-600 ring-brand-100" },
  pdf_ocr: { Icon: ScanText, cls: "bg-amber-50 text-amber-600 ring-amber-100" },
  text: { Icon: Type, cls: "bg-emerald-50 text-emerald-600 ring-emerald-100" },
} as const;

export function CourseCard({ c, locale, extra }: { c: { id: string; title: string; source_type: string; char_count: number; created_at: string }; locale: string; extra?: React.ReactNode }) {
  const { Icon, cls } = STYLES[c.source_type as keyof typeof STYLES] ?? STYLES.text;
  return (
    <Link href={`/courses/${c.id}`} className="group card flex min-w-0 items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:ring-brand-200">
      <span className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 ${cls}`}><Icon className="h-6 w-6" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-bold">{c.title}</h3>
        <p className="text-sm text-slate-500">
          {new Date(c.created_at).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })} · {c.char_count.toLocaleString(locale)} {CHARS_ABBR[locale as keyof typeof CHARS_ABBR] ?? "car."}
        </p>
        {extra}
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" aria-hidden />
    </Link>
  );
}
