// Header of the "Sonuçlarım" tabs: title, sprint choice, PDF and the tabs. Everything is a link, so
// back/forward and shared addresses work.
import { FileText } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { cn } from "@/lib/utils";

import type { MyResultPeriodListItem } from "./load-my-results";
import { MY_RESULTS_TABS, myResultsHref, type MyResultsView } from "./my-results-nav";

export function MyResultsHeader({
  periods,
  selectedId,
  view,
}: {
  /** Newest first. */
  periods: readonly MyResultPeriodListItem[];
  selectedId: string | null;
  view: MyResultsView;
}) {
  return (
    <>
      <PageHeader
        titleId="my-results-heading"
        title="Sonuçlarım"
        description="Yayımlanmış dönemlerdeki puanların ve sana yazılan yorumlar."
        actions={
          // Gelişimim shows every sprint, so it has no sprint choice.
          selectedId && view !== "gelisim" ? (
            <>
              <PeriodSelect
                label="Sprint"
                selectedId={selectedId}
                options={periods.map((period) => ({
                  id: period.id,
                  label: period.title,
                  href: myResultsHref({ view, periodId: period.id }),
                }))}
              />
              <Link
                href={myResultsHref({ view: "karne", periodId: selectedId })}
                className={buttonVariants({ variant: "outline" })}
              >
                <FileText aria-hidden="true" /> PDF
              </Link>
            </>
          ) : undefined
        }
      />
      {selectedId && (
        <nav aria-label="Sonuç görünümü" className="max-w-full overflow-x-auto">
          <ul className="inline-flex min-w-max gap-1 rounded-[var(--radius-card)] bg-[var(--bg-muted)] p-1">
            {MY_RESULTS_TABS.map((tab) => (
              <li key={tab.view}>
                <Link
                  href={myResultsHref({ view: tab.view, periodId: selectedId })}
                  aria-current={tab.view === view ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-[var(--radius-button)] px-4 font-semibold transition-colors outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                    tab.view === view
                      ? "bg-[var(--bg-seg-active)] text-[var(--text-primary)] shadow-[var(--shadow-rest)]"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-surface)]",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
