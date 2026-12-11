import "server-only";
import { cookies, headers } from "next/headers";
import { DICTS, isLocale, type Locale } from "./dict";

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get("locale")?.value;
  if (isLocale(c)) return c;
  const accept = (await headers()).get("accept-language") ?? "";
  const a = accept.toLowerCase();
  return a.startsWith("en") ? "en" : a.startsWith("ar") ? "ar" : "fr";
}

export async function getDict() {
  const locale = await getLocale();
  return { locale, t: DICTS[locale] };
}
