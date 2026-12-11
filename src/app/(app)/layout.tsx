import { AppNav } from "@/components/AppNav";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { plan, profile, user } = await getSession();
  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-10 lg:pl-64">
      <AppNav plan={plan} name={profile?.full_name ?? ""} email={user.email ?? ""} expiresAt={plan === "free" ? null : profile?.plan_expires_at ?? null} />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-10">{children}</main>
    </div>
  );
}
