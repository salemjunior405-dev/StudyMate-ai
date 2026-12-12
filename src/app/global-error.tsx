"use client";
import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/** Dernier recours (erreur dans la mise en page elle-même) : page autonome, sans dépendance. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => reportError("[global] " + (error.message || String(error)), error.digest), [error]);
  return (
    <html lang="fr">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 24 }}>
        <div>
          <p style={{ fontSize: 22, fontWeight: 800 }}>Oups, la page n&apos;a pas pu s&apos;afficher.</p>
          <p style={{ color: "#475569" }}>Vérifie ta connexion puis réessaie. · Check your connection and try again.</p>
          <button onClick={() => location.reload()} style={{ marginTop: 16, background: "#2563eb", color: "#fff", border: 0, borderRadius: 12, padding: "12px 20px", fontWeight: 700, fontSize: 16 }}>Réessayer</button>
        </div>
      </body>
    </html>
  );
}
