// Header of the "Sonuçlarım" tabs. Efe (23 Ara, the program team's Sonuçlar layout): the title in the top band,
// "Özet | Gelişimim | Yorumlar" as browser tabs (BrowserTabs) and, in the panel they open into, one toolbar row:
// the sprint choice on the left, PDF on the right. No description line. Everything is a link, so back/forward and
// shared addresses work.
import { FileText } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { BrowserTabs } from "@/components/ui-kit/browser-tabs";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { cn } from "@/lib/utils";

import type { MyResultPeriodListItem } from "./load-my-results";
import { MY_RESULTS_TABS, myResultsHref, type MyResultsView } from "./my-results-nav";

// Same as Sonuçlar: on phones the label and the select share the row; one row on wide screens.
const SELECT_CLASS =
  "w-full min-w-0 sm:w-auto [&_button]:min-w-0 [&_button]:flex-1 sm:[&_button]:min-w-48 sm:[&_button]:max-w-96 sm:[&_button]:flex-none";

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
  // Gelişimim shows every sprint, so it has no sprint choice.
  const showSprint = selectedId !== null && view !== "gelisim";
  return (
    <>
      <PageHeader titleId="my-results-heading" title="Sonuçlarım" />
      {selectedId && (
        <div data-print-hidden>
          <BrowserTabs
            label="Sonuç görünümü"
            current={view}
            tabs={MY_RESULTS_TABS.map((tab) => ({
              key: tab.view,
              label: tab.label,
              href: myResultsHref({ view: tab.view, periodId: selectedId }),
            }))}
            className={cn("[&>[data-browser-tab-panel]]:p-3", !showSprint && "[&>[data-browser-tab-panel]]:hidden")}
          >
            {showSprint ? (
              <div className="flex flex-wrap items-center gap-3">
                <PeriodSelect
                  label="Sprint"
                  selectedId={selectedId}
                  className={SELECT_CLASS}
                  options={periods.map((period) => ({
                    id: period.id,
                    label: period.title,
                    href: myResultsHref({ view, periodId: period.id }),
                  }))}
                />
                <Link
                  href={myResultsHref({ view: "karne", periodId: selectedId })}
                  className={cn(buttonVariants({ variant: "outline" }), "ml-auto")}
                >
                  <FileText aria-hidden="true" /> PDF
                </Link>
              </div>
            ) : null}
          </BrowserTabs>
        </div>
      )}
    </>
  );
}
