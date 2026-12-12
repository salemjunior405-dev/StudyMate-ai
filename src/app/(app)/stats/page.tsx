import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { adminIds, isAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPrice } from "@/lib/payments";

export const dynamic = "force-dynamic";

type Row = { id: string; full_name: string | null; plan: string; plan_expires_at: string | null; created_at: string };
type Sub = { user_id: string; period: string | null; amount: number | null; currency: string | null; paid_at: string | null };

/** Statistiques du propriétaire (inscrits, abonnés, encaissements). Invisible pour tous les autres comptes. */
export default async function StatsPage() {
  const { user } = await getSession();
  if (!isAdmin(user.id)) notFound();

  const admin = createAdminClient();
  const owners = new Set(adminIds()); // tes propres comptes ne sont pas comptés
  const [{ data: profiles }, { data: subs }, { data: errs }] = await Promise.all([
    admin.from("profiles").select("id, full_name, plan, plan_expires_at, created_at").order("created_at", { ascending: false }),
    admin.from("subscriptions").select("user_id, period, amount, currency, paid_at").not("paid_at", "is", null),
    admin.from("client_errors").select("id, created_at, message, url, user_agent").order("created_at", { ascending: false }).limit(15),
  ]);
  const users = ((profiles ?? []) as Row[]).filter((p) => !owners.has(p.id));
  const now = Date.now();
  const day = 86_400_000;
  const active = (p: Row) => p.plan !== "free" && !!p.plan_expires_at && Date.parse(p.plan_expires_at) > now;
  const monthly = users.filter((p) => active(p) && p.plan === "premium").length;
  const annual = users.filter((p) => active(p) && p.plan === "premium_annual").length;
  const since = (d: number) => users.filter((p) => now - Date.parse(p.created_at) < d * day).length;

  const paid = ((subs ?? []) as Sub[]).filter((s) => !owners.has(s.user_id));
  const totals = new Map<string, number>();
  for (const s of paid) if (s.amount && s.currency) totals.set(s.currency, (totals.get(s.currency) ?? 0) + s.amount);
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const paidThisMonth = paid.filter((s) => s.paid_at && Date.parse(s.paid_at) >= monthStart.getTime()).length;

  const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  const planName = (p: Row) => (!active(p) ? "Gratuit" : p.plan === "premium_annual" ? "Annuel" : "Mensuel");

  const Tile = ({ label, value, sub, testid }: { label: string; value: string | number; sub?: string; testid: string }) => (
    <div className="card p-4" data-testid={testid}>
      <p className="text-sm font-semibold text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tabular-nums tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Statistiques</h1>
        <p className="mt-1 text-sm text-slate-500">Visible uniquement par toi. Ton propre compte n&apos;est pas compté.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile testid="stat-users" label="Inscrits" value={users.length} sub={`+${since(7)} cette semaine · +${since(30)} en 30 jours`} />
        <Tile testid="stat-monthly" label="Abonnés mensuels" value={monthly} sub="abonnement en cours" />
        <Tile testid="stat-annual" label="Abonnés annuels" value={annual} sub="abonnement en cours" />
        <Tile testid="stat-free" label="Gratuits" value={users.length - monthly - annual} />
      </div>
      <div className="card p-4" data-testid="stat-revenue">
        <p className="text-sm font-semibold text-slate-500">Paiements reçus (total)</p>
        <p className="mt-1 text-2xl font-extrabold tabular-nums">
          {totals.size ? [...totals].map(([c, v]) => formatPrice(v, "fr", c)).join(" + ") : formatPrice(0, "fr")}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">{paid.length} paiement(s) au total · {paidThisMonth} ce mois-ci</p>
      </div>
      <div className="card p-0">
        <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-500">Derniers inscrits</p>
        <ul className="divide-y divide-slate-100">
          {users.slice(0, 20).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 truncate font-medium">{p.full_name || "Sans nom"}</span>
              <span className="shrink-0 text-slate-500">{planName(p)} · {date(p.created_at)}</span>
            </li>
          ))}
          {!users.length && <li className="px-4 py-3 text-sm text-slate-500">Aucun inscrit pour l&apos;instant.</li>}
        </ul>
      </div>
      <div className="card p-0" data-testid="stat-errors">
        <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-500">Erreurs rencontrées par les visiteurs</p>
        <ul className="divide-y divide-slate-100">
          {(errs ?? []).map((e) => (
            <li key={e.id} className="space-y-0.5 px-4 py-2.5 text-xs">
              <p className="break-words font-medium text-ink">{e.message}</p>
              <p className="break-words text-slate-500">
                {new Date(e.created_at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {e.url ?? "?"} · {deviceOf(e.user_agent)}
              </p>
            </li>
          ))}
          {!errs?.length && <li className="px-4 py-3 text-sm text-slate-500">Aucune erreur enregistrée.</li>}
        </ul>
      </div>
    </div>
  );
}

/** Appareil et navigateur, en bref, à partir de l'identifiant du navigateur. */
function deviceOf(ua: string | null) {
  if (!ua) return "appareil inconnu";
  const os = ua.match(/Android [\d.]+|iPhone OS [\d_]+|Windows NT [\d.]+|Mac OS X [\d_]+/)?.[0]?.replace(/_/g, ".") ?? "";
  const app = /ScolarIAApp/.test(ua) ? "appli ScolarIA" : /FBAN|FBAV/.test(ua) ? "Facebook" : /Instagram/.test(ua) ? "Instagram" : /WhatsApp/.test(ua) ? "WhatsApp"
    : ua.match(/(?:Chrome|CriOS|Firefox|SamsungBrowser|OPR|Version)\/[\d]+/)?.[0] ?? "";
  return [os, app].filter(Boolean).join(" · ") || ua.slice(0, 60);
}
