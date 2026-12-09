import Link from "next/link";
import { getDict } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getDict();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <p className="text-5xl font-extrabold text-brand-600">404</p>
      <p className="text-slate-600">{t.err.notFound}</p>
      <Link href="/dashboard" className="btn-primary">{t.nav.dashboard}</Link>
    </div>
  );
}
