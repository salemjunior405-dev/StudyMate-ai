import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getLocale } from "@/lib/i18n/server";
import { isRtl } from "@/lib/i18n/dict";
import { I18nProvider } from "@/lib/i18n/client";
import { Suspense } from "react";
import { RegisterSW } from "@/components/RegisterSW";
import { NavProgress } from "@/components/NavProgress";

export const metadata: Metadata = {
  title: "ScolarIA",
  description: "Étudie intelligemment, réussis brillamment. — Study smart, succeed brilliantly.",
  applicationName: "ScolarIA",
  appleWebApp: { capable: true, title: "ScolarIA", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png?v=2", apple: "/icons/apple-touch-icon.png?v=2" },
};

export const viewport: Viewport = {
  themeColor: "#2563eb",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir={isRtl(locale) ? "rtl" : "ltr"}>
      <body className="min-h-dvh">
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <RegisterSW />
        <Suspense fallback={null}><NavProgress /></Suspense>
      </body>
    </html>
  );
}
