"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenText, FileText, Layers, ListChecks, MessageCircleQuestion } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

export function CourseTabs({ id }: { id: string }) {
  const { t } = useI18n();
  const path = usePathname();
  const base = `/courses/${id}`;
  const tabs = [
    { href: base, label: t.course.source, icon: FileText },
    { href: `${base}/summary`, label: t.course.summary, icon: BookOpenText },
    { href: `${base}/quiz`, label: t.course.quiz, icon: ListChecks },
    { href: `${base}/flashcards`, label: t.course.flashcards, icon: Layers },
    { href: `${base}/tutor`, label: t.course.tutor, icon: MessageCircleQuestion },
  ];
  return (
    <nav className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label={t.course.source}>
      <div className="inline-flex min-w-full gap-1 rounded-2xl bg-white p-1.5 shadow-soft ring-1 ring-slate-200 sm:min-w-0">
        {tabs.map((tab) => {
          const on = path === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={on ? "page" : undefined}
              className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-[0.95rem] font-semibold transition ${
                on ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50 hover:text-ink"
              }`}
            >
              <tab.icon className="h-4 w-4" aria-hidden /> {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
