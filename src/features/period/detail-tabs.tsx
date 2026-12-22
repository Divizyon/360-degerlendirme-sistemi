// Underlined tabs of the period and sprint pages (prototype "Sprinti yönet"):
// links with `?sekme=`, the active one marked with a line under it and
// aria-current. Server component.
import Link from "next/link";

import { cn } from "cn";

import { detailTabHref, PERIOD_DETAIL_TABS, type PeriodDetailTab } from "./period-detail";

export function DetailTabs({
  basePath,
  current,
  label,
}: {
  basePath: string;
  current: PeriodDetailTab;
  /** Accessible name of the navigation, e.g. "Dönem bölümleri". */
  label: string;
}) {
  return (
    <nav aria-label={label} className="overflow-x-auto border-b border-[var(--border-default)]">
      <ul className="flex min-w-max gap-8">
        {PERIOD_DETAIL_TABS.map((item) => {
          const active = item.id === current;
          return (
            <li key={item.id}>
              <Link
                href={detailTabHref(basePath, item.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center border-b-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                  active
                    ? "border-[var(--text-primary)] font-bold text-[var(--text-primary)]"
                    : "border-transparent font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
