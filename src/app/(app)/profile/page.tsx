import { getSession } from "@/lib/session";
import { ProfileForm } from "@/components/ProfileForm";
import { AppLockSettings } from "@/components/AppLockSettings";
import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { isAdmin } from "@/lib/admin";

export default async function ProfilePage() {
  const { user, profile, supabase } = await getSession();
  const { count } = await supabase.from("passkeys").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  return (
    <div className="mx-auto max-w-lg space-y-5">
      {isAdmin(user.id) && (
        <Link href="/stats" data-testid="stats-link" className="card flex items-center gap-3 p-4 font-semibold text-brand-700">
          <BarChart3 className="h-5 w-5" aria-hidden /> Statistiques : inscrits et abonnés
        </Link>
      )}
      <ProfileForm
        email={user.email ?? ""}
        initial={{ full_name: profile?.full_name ?? "", study_level: profile?.study_level ?? "licence", locale: profile?.locale ?? "fr" }}
      />
      <AppLockSettings devices={count ?? 0} />
    </div>
  );
}
