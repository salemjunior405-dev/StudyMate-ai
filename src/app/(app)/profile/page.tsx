import { getSession } from "@/lib/session";
import { ProfileForm } from "@/components/ProfileForm";
import { AppLockSettings } from "@/components/AppLockSettings";

export default async function ProfilePage() {
  const { user, profile, supabase } = await getSession();
  const { count } = await supabase.from("passkeys").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <ProfileForm
        email={user.email ?? ""}
        initial={{ full_name: profile?.full_name ?? "", study_level: profile?.study_level ?? "licence", locale: profile?.locale ?? "fr" }}
      />
      <AppLockSettings devices={count ?? 0} />
    </div>
  );
}
