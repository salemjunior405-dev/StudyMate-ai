import "server-only";
import { cookies, headers } from "next/headers";
import { DICTS, isLocale, type Locale } from "./dict";

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get("locale")?.value;
  if (isLocale(c)) return c;
  const accept = (await headers()).get("accept-language") ?? "";
  return accept.toLowerCase().startsWith("en") ? "en" : "fr";
}

export async function getDict() {
  const locale = await getLocale();
  return { locale, t: DICTS[locale] };
}
