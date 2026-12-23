"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";

function SidebarPlaceholder() {
  return (
    <div
      aria-hidden="true"
      data-app-nav="sidebar"
      data-mobile-bottom-nav="true"
      className="contents"
    >
      <div className="hidden bg-[var(--sidebar)] lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[72px]" />
      <div className="hidden bg-[var(--sidebar)] sm:fixed sm:inset-y-0 sm:left-0 sm:z-30 sm:block sm:w-[72px] lg:hidden" />
      <div className="sticky top-0 z-30 min-h-14 border-b border-[var(--border-default)] bg-[var(--bg-surface)] sm:hidden" />
      <div data-app-topbar="" className="sticky top-0 z-20 hidden min-h-14 border-b border-[var(--border-default)] bg-[var(--bg-page)] sm:ml-[72px] sm:block lg:ml-[72px]" />
      <div className="fixed inset-x-0 bottom-0 z-40 min-h-14 border-t border-[var(--border-default)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] sm:hidden" />
    </div>
  );
}

function AppShellFallbackContent() {
  const pathname = usePathname();
  if (pathname === "/giris" || pathname?.startsWith("/giris/")) {
    return null;
  }

  return <SidebarPlaceholder />;
}

/**
 * Renders non-interactive layout placeholders matching AppNav dimensions while
 * AppShell streams, preventing layout shift on non-login routes.
 */
export function AppShellFallback() {
  return (
    <Suspense fallback={<SidebarPlaceholder />}>
      <AppShellFallbackContent />
    </Suspense>
  );
}
