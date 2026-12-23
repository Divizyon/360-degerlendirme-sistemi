// Top of Geri bildirimler (Efe 23 Ara, like Sonuçlar deaffb9): "Gelen geri bildirimler" | "Verdiğim geri
// bildirimler" as browser tabs (BrowserTabs) at the top, and in the panel they open into one toolbar row with
// the Dönem → Sprint → Ekip selects (PeriodSelect). Addresses and select behaviour unchanged.
import { BrowserTabs } from "@/components/ui-kit/browser-tabs";
import { PeriodSelect } from "@/components/ui-kit/period-select";
import { cn } from "@/lib/utils";

import type { FeedbackScope, FeedbackScopeSelect } from "./feedback-scope";
import { ALL_TEAMS_VALUE, buildGivenFeedbackHref, TEAM_PARAM, type FeedbackHubTab } from "./given-feedback";

const TABS = [
  { key: "gelen", label: "Gelen Geri Bildirimler", href: "/geri-bildirimler" },
  { key: "verilen", label: "Verdiğim Geri Bildirimler", href: "/geri-bildirimler?gorunum=verilen" },
] as const;

// Same as Sonuçlar: on phones the labels share a width and the selects fill the row; one row on wide screens.
const SELECT_CLASS =
  "w-full sm:w-auto [&>span]:w-14 sm:[&>span]:w-auto [&_button]:min-w-0 [&_button]:flex-1 sm:[&_button]:min-w-40 sm:[&_button]:max-w-60 sm:[&_button]:flex-none";

function scopeHref(tab: FeedbackHubTab, periodId: string, allTeams: boolean): string {
  if (tab === "verilen") return buildGivenFeedbackHref({ periodId, allTeams });
  const params = new URLSearchParams({ donem: periodId });
  if (allTeams) params.set(TEAM_PARAM, ALL_TEAMS_VALUE);
  return `/geri-bildirimler?${params}`;
}

export function FeedbackTopBar({ current, scope }: { current: FeedbackHubTab; scope: FeedbackScope | null }) {
  const select = (label: string, { options, selectedId }: FeedbackScopeSelect) => (
    <PeriodSelect
      label={label}
      selectedId={selectedId}
      className={SELECT_CLASS}
      options={options.map(({ periodId, allTeams, ...option }) => ({
        ...option,
        href: scopeHref(current, periodId, allTeams),
      }))}
    />
  );
  return (
    <div data-print-hidden>
      <BrowserTabs
        label="Geri bildirim görünümü"
        current={current}
        tabs={TABS}
        // No selects (no published period yet): no empty panel.
        className={cn("[&>[data-browser-tab-panel]]:p-3", !scope && "[&>[data-browser-tab-panel]]:hidden")}
      >
        {scope ? (
          <div className="flex flex-wrap items-center gap-3">
            {select("Dönem", scope.iteration)}
            {select("Sprint", scope.sprint)}
            {select("Ekip", scope.team)}
          </div>
        ) : null}
      </BrowserTabs>
    </div>
  );
}
