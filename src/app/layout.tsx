import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import { Suspense } from "react";

import { getAssignedEvaluations } from "@/features/evaluation/get-assigned-evaluations";
import { AppShellFallback } from "@/features/login/app-shell-fallback";
import { THEME_INIT_SCRIPT } from "@/features/login/theme";
import { AppShell } from "@/features/login/top-nav";
import { getUnreadNotificationCount } from "@/features/notifications/data";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { SIDEBAR_INIT_SCRIPT } from "@/lib/sidebar-mode";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "360° Değerlendirme",
  description: "360 derece değerlendirme uygulaması",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      suppressHydrationWarning
      className={`${inter.variable} ${manrope.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* Efe rev48: the pinned menu's width before first paint, so the content does not jump. */}
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-[var(--radius-button)] focus:bg-[var(--bg-inverse)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--text-on-inverse)] focus:outline-2 focus:outline-offset-2 focus:outline-[var(--accent-default)]"
        >
          İçeriğe atla
        </a>
        <div className="group/shell flex min-h-screen flex-1 flex-col">
          <Suspense fallback={<AppShellFallback />}>
            <AppShell
              loadAssignedEvaluations={getAssignedEvaluations}
              loadUnreadNotificationCount={getUnreadNotificationCount}
              notificationBell={<NotificationBell />}
            />
          </Suspense>
          <div className="flex flex-1 flex-col group-has-[[data-app-nav=sidebar]]/shell:sm:pl-[72px] group-has-[[data-app-nav=sidebar]]/shell:lg:pl-[var(--sidebar-rail-width,72px)] lg:transition-[padding-left] duration-[420ms] ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none">
            {/* Efe (23 Ara): the wordmark left the top bar, so pages under it start a little higher. */}
            <main
              id="main"
              tabIndex={-1}
              className="flex w-full max-w-[1440px] flex-1 flex-col px-4 py-4 outline-none sm:px-6 sm:pt-8 group-has-[[data-app-topbar]]/shell:sm:pt-6 sm:pb-12 lg:px-10 lg:pb-16 mx-auto group-has-[[data-mobile-bottom-nav=true]]/shell:pb-[calc(5rem+env(safe-area-inset-bottom))] group-has-[[data-mobile-bottom-nav=true]]/shell:sm:pb-6 group-has-[[data-mobile-bottom-nav=true]]/shell:lg:pb-8"
            >
              {children}
            </main>
          </div>
        </div>
      </body>
    </html>
  );
}
