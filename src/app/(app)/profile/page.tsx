import { getSession } from "@/lib/session";
import { ProfileForm } from "@/components/ProfileForm";

export default async function ProfilePage() {
  const { user, profile } = await getSession();
  return (
    <ProfileForm
      email={user.email ?? ""}
      initial={{ full_name: profile?.full_name ?? "", study_level: profile?.study_level ?? "licence", locale: profile?.locale ?? "fr" }}
    />
  );
}
