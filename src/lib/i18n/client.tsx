"use client";
import { createContext, useContext } from "react";
import { DICTS, type Dict, type Locale } from "./dict";

const Ctx = createContext<{ locale: Locale; t: Dict }>({ locale: "fr", t: DICTS.fr });

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={{ locale, t: DICTS[locale] }}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);

export function setLocaleCookie(locale: Locale) {
  document.cookie = `locale=${locale}; path=/; max-age=31536000; samesite=lax`;
}
