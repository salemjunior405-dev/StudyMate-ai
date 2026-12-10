"use client";
import { Loader2, AlertCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import type { Dict } from "@/lib/i18n/dict";

export function Spinner({ label }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 rounded-xl bg-brand-50 p-4 text-brand-700">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

export class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

/** Appel JSON vers nos routes API ; lève ApiError avec un code traduisible. */
/** Application verrouillée (empreinte / code) : on affiche l'écran de déverrouillage. */
export function goUnlock() {
  if (typeof window === "undefined") return;
  window.location.assign(`/unlock?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError("network");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 423) goUnlock();
  if (!res.ok) throw new ApiError(data?.error ?? "generic");
  return data as T;
}

export function errorMessage(t: Dict, e: unknown): string {
  const code = e instanceof ApiError ? e.code : "generic";
  if (code === "unauthorized") return t.auth.generic;
  return (t.err as Record<string, string>)[code] ?? t.err.generic;
}

export function useErr() {
  const { t } = useI18n();
  return (e: unknown) => errorMessage(t, e);
}
