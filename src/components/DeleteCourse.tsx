"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { ErrorBox } from "./ui";

export function DeleteCourse({ id }: { id: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button
        className="btn-ghost text-red-600 hover:bg-red-50"
        onClick={async () => {
          if (!confirm(t.course.confirmDelete)) return;
          const { error } = await createClient().from("courses").delete().eq("id", id);
          if (error) return setError(t.err.generic);
          router.push("/dashboard");
          router.refresh();
        }}
      >
        <Trash2 className="h-4 w-4" aria-hidden /> {t.course.delete}
      </button>
      <ErrorBox message={error} />
    </div>
  );
}
