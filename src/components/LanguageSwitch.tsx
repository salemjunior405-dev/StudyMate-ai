"use client";
import { useRouter } from "next/navigation";
import { useI18n, setLocaleCookie } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";

export function LanguageSwitch({ persist = true }: { persist?: boolean }) {
  const { locale } = useI18n();
  const router = useRouter();
  const next = locale === "fr" ? "en" : "fr";
  return (
    <button
      className="btn-ghost px-3 font-bold"
      aria-label={next === "en" ? "Switch to English" : "Passer en français"}
      onClick={async () => {
        setLocaleCookie(next);
        if (persist) {
          const supabase = createClient();
          const { data: { user } } = await supabase.auth.getUser();
          if (user) await supabase.from("profiles").update({ locale: next }).eq("id", user.id);
        }
        router.refresh();
      }}
    >
      {next.toUpperCase()}
    </button>
  );
}
