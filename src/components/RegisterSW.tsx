"use client";
import { useEffect } from "react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
declare global {
  interface Window { __smInstall?: BIP | null }
}

/** Service worker + capture de l'invitation d'installation Android/Chrome (utilisée par le bouton « Télécharger l'application »). */
export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const onPrompt = (e: Event) => {
      e.preventDefault(); // on garde l'invitation pour notre bouton
      window.__smInstall = e as BIP;
      window.dispatchEvent(new Event("sm-install-ready"));
    };
    const onInstalled = () => {
      window.__smInstall = null;
      window.dispatchEvent(new Event("sm-installed"));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
