/** Envoie une erreur du navigateur au serveur (diagnostic), sans jamais bloquer ni lever d'erreur. */
export function reportError(message: string, digest?: string) {
  try {
    const body = JSON.stringify({ message, digest, url: location.pathname + location.search });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/client-error", new Blob([body], { type: "application/json" }));
    else fetch("/api/client-error", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  } catch {}
}
