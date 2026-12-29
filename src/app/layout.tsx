import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/i18n/client";
import { getTranslations, getLocale } from "@/i18n/server";

import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { getInstanceName } from "@/services/system/system-settings-service";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  let instanceName: string | undefined;
  try {
    instanceName = await getInstanceName();
  } catch {
    // DB not available at build time.
  }
  return {
    // A page names itself first, like "Jobs | Home lab", so tabs and bookmarks tell the pages apart.
    title: {
      default: instanceName ? `DBackup | ${instanceName}` : "DBackup",
      template: `%s | ${instanceName || "DBackup"}`,
    },
    description: t("common.manageYourDatabaseBackupsEasily"),
    icons: {
      icon: [
        { url: '/logo.svg', type: 'image/svg+xml' },
      ],
      apple: '/logo.svg',
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  return (
    // The font variables sit on <html> because Tailwind resolves the default font family on :root.
    // On <body> they were out of its reach and every page fell back to the system font.
    <html lang={locale} suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="antialiased">
        <LanguageProvider locale={locale}>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            {children}
            <Toaster />
          </ThemeProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
