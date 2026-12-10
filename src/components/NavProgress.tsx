"use client";
import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** Barre de progression en haut de l'écran : apparaît dès qu'on touche un lien interne, disparaît à l'arrivée sur la page.
 *  Pilotée directement sur l'élément (pas d'état React) : la navigation de Next ne la réinitialise pas en cours de route. */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const bar = useRef<HTMLDivElement>(null);
  const state = useRef<{ w: number; timer: ReturnType<typeof setInterval> | null; hide: ReturnType<typeof setTimeout> | null }>({ w: 0, timer: null, hide: null });

  useEffect(() => {
    const s = state.current;
    const paint = () => {
      if (!bar.current) return;
      bar.current.style.width = `${s.w}%`;
      bar.current.style.opacity = s.w ? "1" : "0";
    };
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      if (s.hide) clearTimeout(s.hide);
      if (s.timer) clearInterval(s.timer);
      s.w = 15;
      paint();
      // avance de plus en plus lentement, sans atteindre la fin avant l'arrivée sur la page
      s.timer = setInterval(() => { s.w += (90 - s.w) * 0.12; paint(); }, 200);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    const s = state.current;
    if (!s.w) return;
    if (s.timer) { clearInterval(s.timer); s.timer = null; }
    s.w = 100;
    if (bar.current) bar.current.style.width = "100%";
    s.hide = setTimeout(() => {
      s.w = 0;
      if (bar.current) { bar.current.style.opacity = "0"; bar.current.style.width = "0%"; }
    }, 250);
  }, [pathname, search]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px]">
      <div
        ref={bar}
        data-testid="nav-progress"
        className="h-full bg-brand-500 opacity-0 shadow-[0_0_8px_rgba(59,110,245,.7)] transition-[width,opacity] duration-200 ease-out"
        style={{ width: "0%" }}
      />
    </div>
  );
}
