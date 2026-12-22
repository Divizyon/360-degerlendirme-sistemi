// Top bar of Geri bildirimler: the two views on the left, Dönem → Sprint → Ekip on the right.
import Link from "next/link";

import { PeriodSelect } from "@/components/ui-kit/period-select";
import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";

import type { FeedbackScope, FeedbackScopeSelect } from "./feedback-scope";
import { ALL_TEAMS_VALUE, buildGivenFeedbackHref, TEAM_PARAM, type FeedbackHubTab } from "./given-feedback";

const TABS = [
  { id: "gelen", label: "Gelen geri bildirimler", href: "/geri-bildirimler" },
  { id: "verilen", label: "Verdiğim geri bildirimler", href: "/geri-bildirimler?gorunum=verilen" },
] as const;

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
      options={options.map(({ periodId, allTeams, ...option }) => ({
        ...option,
        href: scopeHref(current, periodId, allTeams),
      }))}
    />
  );
  return (
    <div className="flex flex-col gap-2 border-b border-[var(--border-default)] pb-4" data-print-hidden>
      <span className="text-xs font-semibold tracking-wide text-[var(--text-secondary)] uppercase">
        Geri bildirim türü
      </span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Geri bildirim görünümü" className={SEGMENTED_RAIL_CLASS}>
          {TABS.map((tab) => (
            <Link
              key={tab.id}
              href={tab.href}
              scroll={false}
              aria-current={tab.id === current ? "page" : undefined}
              className={segmentedButtonClass(tab.id === current)}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        {scope ? (
          <div className="flex flex-wrap items-center gap-3">
            {select("Dönem", scope.iteration)}
            {select("Sprint", scope.sprint)}
            {select("Ekip", scope.team)}
          </div>
        ) : null}
      </div>
    </div>
  );
}
