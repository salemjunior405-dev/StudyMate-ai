import { useId } from "react";

/** Logo ScolarIA : toque de diplômé + étincelle dorée (l'IA), sur un carré arrondi bleu en dégradé. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  // identifiants uniques : un dégradé déclaré dans un logo masqué (display:none) ne s'affiche pas ailleurs
  const id = "sm" + useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}g`} x1="4" y1="2" x2="36" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5b93ff" />
          <stop offset=".5" stopColor="#2f5bea" />
          <stop offset="1" stopColor="#1a2b86" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff6c2" />
          <stop offset="1" stopColor="#fbbf24" />
        </linearGradient>
        <clipPath id={`${id}c`}><rect width="40" height="40" rx="11" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="40" height="40" fill={`url(#${id}g)`} />
        <ellipse cx="14" cy="4" rx="22" ry="12" fill="#fff" fillOpacity=".08" />
      </g>
      <g transform="translate(-1.6 -1.2) scale(1.08)">
        <path d="M11.2 19.3v5.4c0 2.3 3.9 4.3 8.8 4.3s8.8-2 8.8-4.3v-5.4L20 23.4z" fill="#fff" fillOpacity=".8" />
        <path d="M20 8.6l14.6 6.6L20 21.8 5.4 15.2z" fill="#fff" />
        <path d="M20 15.2l9.6 3.1v5.6" fill="none" stroke="#fbbf24" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M29.6 24.2l1.5 3.3 3.3 1.5-3.3 1.5-1.5 3.3-1.5-3.3-3.3-1.5 3.3-1.5z" fill={`url(#${id}s)`} />
        <circle cx="20" cy="15.2" r="1.3" fill="#fbbf24" />
      </g>
    </svg>
  );
}

export function Logo({ className = "", light }: { className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className={`text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-ink"}`}>
        Scolar<span className={light ? "text-brand-200" : "text-brand-600"}>IA</span>
      </span>
    </span>
  );
}
