import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getLocale } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import { RegisterSW } from "@/components/RegisterSW";

export const metadata: Metadata = {
  title: "StudyMate AI",
  description: "Étudie intelligemment, réussis brillamment. — Study smart, succeed brilliantly.",
  applicationName: "StudyMate AI",
  appleWebApp: { capable: true, title: "StudyMate AI", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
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
    <html lang={locale}>
      <body className="min-h-dvh">
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <RegisterSW />
      </body>
    </html>
  );
}
