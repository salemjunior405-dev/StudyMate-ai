"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpenText, FileText, Layers, ListChecks, MessageCircleQuestion } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

export function CourseTabs({ id }: { id: string }) {
  const { t } = useI18n();
  const path = usePathname();
  // Onglet visé : il s'allume dès le toucher, sans attendre la fin du chargement.
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => setPending(null), [path]);
  const current = pending ?? path;
  const base = `/courses/${id}`;
  const tabs = [
    { href: base, label: t.course.source, short: t.course.sourceShort, icon: FileText },
    { href: `${base}/summary`, label: t.course.summary, short: t.course.summary, icon: BookOpenText },
    { href: `${base}/quiz`, label: t.course.quiz, short: t.course.quiz, icon: ListChecks },
    { href: `${base}/flashcards`, label: t.course.flashcards, short: t.course.flashShort, icon: Layers },
    { href: `${base}/tutor`, label: t.course.tutor, short: t.course.tutorShort, icon: MessageCircleQuestion },
  ];
  return (
    // Téléphone : 5 colonnes fixes (icône + libellé court), tout est visible sans glisser de côté.
    <nav aria-label={t.course.source}>
      <div className="grid grid-cols-5 gap-0.5 rounded-2xl bg-white p-1 shadow-soft ring-1 ring-slate-200 sm:inline-flex">
        {tabs.map((tab) => {
          const on = current === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              prefetch
              onClick={() => setPending(tab.href)}
              aria-current={on ? "page" : undefined}
              aria-label={tab.label}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[0.7rem] font-semibold transition sm:flex-1 sm:flex-row sm:gap-2 sm:whitespace-nowrap sm:px-4 sm:py-2.5 sm:text-[0.95rem] ${
                on ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50 hover:text-ink"
              }`}
            >
              <tab.icon className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" aria-hidden />
              <span className="max-w-full truncate tracking-tight sm:hidden">{tab.short}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
