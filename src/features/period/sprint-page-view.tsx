// Sprint page (/donemler/sprint/[sprintId], 038 EK 2): back link to the program period, the sprint
// heading with its dates, scope and status, then the filtered sections (sprint-sections-view.tsx).
// Server component.
import { BackLink } from "@/components/ui-kit/back-link";

import { PageHeader } from "@/components/ui-kit/page-header";

import { periodListHref } from "./period-list-filters";
import { SprintSquadCards } from "./period-list";
import { OverviewStatusPill } from "./period-overview-table-view";
import { sprintPageHref, sprintPageSubtitle } from "./sprint-page";
import type { SprintPageData } from "./sprint-page-data";
import { SprintSectionsView } from "./sprint-sections-view";

export function SprintPageView({
  sprint,
  iteration,
  row,
  sections,
  canManage,
  canDeletePeriods = false,
}: SprintPageData) {
  const subtitle = sprintPageSubtitle(iteration?.name ?? null, row);
  const isEmptySprint =
    sections.inventories.length === 0 && sections.squads.every((squad) => squad.cards.length === 0);
  const cardProps = { canManage, canDelete: canDeletePeriods };

  return (
    <>
      <BackLink href={periodListHref({ iterationId: iteration?.id })}>Değerlendirme dönemleri</BackLink>
      <PageHeader
        title={sprint.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {subtitle && <span className="tabular-nums">{subtitle}</span>}
            {row && <OverviewStatusPill status={row.status} />}
          </span>
        }
      />
      {isEmptySprint ? (
        // Offers "Değerlendirme oluştur".
        <SprintSquadCards cards={[]} {...cardProps} />
      ) : (
        <SprintSectionsView
          sections={sections}
          pageHref={sprintPageHref(sprint.id, iteration?.id ?? null)}
          {...cardProps}
        />
      )}
    </>
  );
}
