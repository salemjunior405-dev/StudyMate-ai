"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

/** Champ mot de passe avec bouton œil pour afficher / masquer la saisie. */
export function PasswordInput(props: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={props.id}
        type={show ? "text" : "password"}
        required
        className="input pr-12"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        autoComplete={props.autoComplete}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-500 hover:text-brand-700"
        aria-label={show ? t.auth.hidePassword : t.auth.showPassword}
        aria-pressed={show}
      >
        {show ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
      </button>
    </div>
  );
}
