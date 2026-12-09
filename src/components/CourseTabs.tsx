"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";

export function CourseTabs({ id }: { id: string }) {
  const { t } = useI18n();
  const path = usePathname();
  const base = `/courses/${id}`;
  const tabs = [
    { href: base, label: t.course.source },
    { href: `${base}/summary`, label: t.course.summary },
    { href: `${base}/quiz`, label: t.course.quiz },
    { href: `${base}/flashcards`, label: t.course.flashcards },
    { href: `${base}/tutor`, label: t.course.tutor },
  ];
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1">
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${path === tab.href ? "bg-brand-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
