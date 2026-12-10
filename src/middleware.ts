import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { IDLE_MS, readUnlock, signUnlock, UNLOCK_COOKIE, unlockCookieOptions } from "@/lib/lock";

const PROTECTED = ["/dashboard", "/courses", "/history", "/profile", "/premium", "/reset-password", "/unlock"];
// pages accessibles sans déverrouillage (l'écran de verrouillage lui-même, le changement de mot de passe par e-mail)
const LOCK_FREE = ["/unlock", "/reset-password"];

// Anciennes adresses (avant le nom ScolarIA) : les pages redirigent vers la nouvelle.
// Les API et le retour de paiement restent servis sur place (webhooks et paiements déjà lancés).
const NEW_HOST = "scolaria-rw.vercel.app";
const OLD_HOSTS = ["studymate-rw.vercel.app", "studymate-ai-rw.vercel.app", "studymate-ai-ecru-mu.vercel.app"];

export async function middleware(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const p0 = request.nextUrl.pathname;
  if (OLD_HOSTS.includes(host) && request.method === "GET" && !p0.startsWith("/api/") && !p0.startsWith("/billing/")) {
    return NextResponse.redirect(`https://${NEW_HOST}${p0}${request.nextUrl.search}`, 301);
  }
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;

  if (!user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  // Verrouillage par empreinte / code du téléphone
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(p + "/"));
  if (user && isProtected && !LOCK_FREE.includes(path)) {
    const { data: keys } = await supabase.from("passkeys").select("id").eq("user_id", user.id).limit(1);
    if (keys?.length) {
      const exp = await readUnlock(request.cookies.get(UNLOCK_COOKIE)?.value, user.id);
      if (exp === null) {
        const url = request.nextUrl.clone();
        url.pathname = "/unlock";
        url.search = "";
        url.searchParams.set("next", path + request.nextUrl.search);
        return NextResponse.redirect(url);
      }
      // activité : on repousse l'expiration (30 min sans utilisation → reverrouillé)
      if (exp - Date.now() < IDLE_MS - 60_000) response.cookies.set(UNLOCK_COOKIE, await signUnlock(user.id), unlockCookieOptions);
    }
  }
  if (user && (path === "/login" || path === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|download/|\\.well-known/|manifest.webmanifest|sw.js|api/).*)"],
};
