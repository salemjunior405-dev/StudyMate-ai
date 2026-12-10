import { useId } from "react";

/** Logo StudyMate AI : livre ouvert + étincelle IA, dans un carré arrondi en dégradé. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  // identifiant unique : un dégradé déclaré dans un logo masqué (display:none) ne s'affiche pas ailleurs
  const id = "sm-g" + useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3b6ef5" />
          <stop offset="1" stopColor="#1b2f7a" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${id})`} />
      <path d="M9 14.5c3.6-1.6 7.3-1.4 11 .6v14c-3.7-2-7.4-2.2-11-.6v-14Z" fill="#fff" fillOpacity=".95" />
      <path d="M31 14.5c-3.6-1.6-7.3-1.4-11 .6v14c3.7-2 7.4-2.2 11-.6v-14Z" fill="#fff" fillOpacity=".7" />
      <path d="M29.5 6.5l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1 1-2.6Z" fill="#fde68a" />
    </svg>
  );
}

export function Logo({ className = "", light }: { className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className={`text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-ink"}`}>
        StudyMate<span className={light ? "text-brand-200" : "text-brand-600"}> AI</span>
      </span>
    </span>
  );
}
