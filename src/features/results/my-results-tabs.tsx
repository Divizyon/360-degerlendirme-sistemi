// Header of the "Sonuçlarım" tabs. Efe (23 Ara, the program team's Sonuçlar layout): the title in the top band,
// "Özet | Gelişimim | Yorumlar" as browser tabs (BrowserTabs) and, in the panel they open into, one toolbar row:
// the sprint choice on the left, PDF on the right. No description line. Efe (23 Ara): the view's content is
// inside the same panel, so the chosen tab, the toolbar and the cards read as one card (as on Dönemi yönet). Everything is a link, so back/forward and
// shared addresses work.
import { FileText } from "lucide-react";
import Link from "next/link";

import type * as React from "react";

import { buttonVariants } from "@/components/ui/button";
import { BrowserTabs } from "@/components/ui-kit/browser-tabs";
import { PageHeader } from "@/components/ui-kit/page-header";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { cn } from "@/lib/utils";

import type { MyResultPeriodListItem } from "./load-my-results";
import {
  MY_RESULTS_TABS,
  myResultsHref,
  type MyResultsView,
} from "./my-results-nav";

// Same as Sonuçlar: on phones the label and the select share the row; one row on wide screens.
const SELECT_CLASS =
  "w-full min-w-0 sm:w-auto [&_button]:min-w-0 [&_button]:flex-1 sm:[&_button]:min-w-48 sm:[&_button]:max-w-96 sm:[&_button]:flex-none";

/**
 * The sprint's name without the program's ("360° Değerlendirme · "), which cut the rest off in the select
 * (UI/UX review, 23 Ara). Nothing else is dropped, so the full meaning stays.
 */
export function sprintChoiceLabel(title: string): string {
  const parts = title.split(/\s+·\s+/).filter((part) => !/^360\s*°?\s*değerlendirme$/i.test(part.trim()));
  return parts.join(" · ").trim() || title;
}

export function MyResultsHeader({
  periods,
  selectedId,
  view,
  children,
}: {
  /** Newest first. */
  periods: readonly MyResultPeriodListItem[];
  selectedId: string | null;
  view: MyResultsView;
  /** The chosen view's content, drawn in the tab's panel under the toolbar. */
  children?: React.ReactNode;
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
            className={cn(
              !children && "[&>[data-browser-tab-panel]]:p-3",
              !showSprint && !children && "[&>[data-browser-tab-panel]]:hidden",
            )}
          >
            <div className="flex min-w-0 flex-col gap-6">
              {showSprint ? (
                <div className="flex flex-wrap items-center gap-3">
                  <PeriodSelect
                    label="Sprint"
                    selectedId={selectedId}
                    className={SELECT_CLASS}
                    options={periods.map((period) => ({
                      id: period.id,
                      label: sprintChoiceLabel(period.title),
                      href: myResultsHref({ view, periodId: period.id }),
                    }))}
                  />
                  <Link
                    href={myResultsHref({
                      view: "karne",
                      periodId: selectedId,
                    })}
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "ml-auto",
                    )}
                  >
                    <FileText aria-hidden="true" /> PDF
                  </Link>
                </div>
              ) : null}
              {children}
            </div>
          </BrowserTabs>
        </div>
      )}
    </>
  );
}
