// Efe (23 Ara): browser-style tabs (like Chrome's) joined to their content panel. Used where the pages
// had underlined tabs: "Dönemi yönet" (period page sections) and the evaluation type page.
// - The chosen tab has rounded top corners, the panel's own background and side lines, and no bottom
//   line: it opens into the panel, whose top line is cut under it.
// - The other tabs have no background and muted text, thin vertical separators between them (none
//   next to the chosen tab), and a soft --bg-muted background with rounded corners on hover.
// The tabs are links (the tab is in the address, e.g. ?sekme=), the chosen one with aria-current.
// On narrow screens the strip scrolls sideways. The panel's top line is the strip's 1px bottom
// background (not a border), so the chosen tab can cover it inside the scrolling strip.
// Server component.
import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { cn } from "cn";

export type BrowserTab = {
  key: string;
  label: ReactNode;
  href: string;
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
};

export function BrowserTabs({
  label,
  tabs,
  current,
  children,
  className,
}: {
  /** Accessible name of the tab navigation, e.g. "Dönem bölümleri". */
  label: string;
  tabs: readonly BrowserTab[];
  current: string;
  /** The chosen tab's content, drawn inside the joined panel. */
  children: ReactNode;
  className?: string;
}) {
  const activeIndex = tabs.findIndex((tab) => tab.key === current);
  return (
    <div data-browser-tabs="" className={cn("flex min-w-0 flex-col", className)}>
      <nav
        aria-label={label}
        className="scrollbar-none overflow-x-auto bg-[linear-gradient(var(--border-card),var(--border-card))] bg-[length:100%_1px] bg-bottom bg-no-repeat"
      >
        <ul className="flex min-w-max items-end px-1 pt-1">
          {tabs.map((tab, index) => {
            const active = index === activeIndex;
            // A separator after this tab, unless this or the next tab is the chosen one (or it is the last).
            const separator = index < tabs.length - 1 && !active && index + 1 !== activeIndex;
            const Icon = tab.icon;
            return (
              <li key={tab.key} className="relative flex items-end">
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  data-browser-tab={active ? "active" : ""}
                  className={cn(
                    "relative inline-flex min-h-11 items-center gap-2 rounded-t-lg px-4 text-sm whitespace-nowrap transition-colors",
                    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                    active
                      ? "z-10 border border-b-0 border-[var(--border-card)] bg-[var(--bg-surface)] font-bold text-[var(--text-primary)]"
                      : "mb-1 min-h-10 rounded-b-lg font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {Icon ? <Icon aria-hidden="true" className="size-4" /> : null}
                  {tab.label}
                </Link>
                {separator && (
                  <span
                    aria-hidden="true"
                    data-browser-tab-separator=""
                    className="pointer-events-none absolute top-1/2 right-0 h-4 w-px -translate-y-1/2 bg-[var(--border-default)]"
                  />
                )}
              </li>
            );
          })}
        </ul>
      </nav>
      <div
        data-browser-tab-panel=""
        className="min-w-0 rounded-b-[var(--radius-card)] border border-t-0 border-[var(--border-card)] bg-[var(--bg-surface)] p-4 sm:p-6"
      >
        {children}
      </div>
    </div>
  );
}
