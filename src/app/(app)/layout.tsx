import { AppNav } from "@/components/AppNav";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { plan } = await getSession();
  return (
    <div className="min-h-dvh pb-20 md:pb-8">
      <AppNav plan={plan} />
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
