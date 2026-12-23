// Sprint page (/donemler/sprint/[sprintId], 038 EK 2): back link to the program period, the sprint
// heading (in the top band), then the filtered sections (sprint-sections-view.tsx). Efe (23 Ara): no
// line with the program period, dates, scope and status under the heading.
// Server component.
import { BackLink } from "@/components/ui-kit/back-link";

import { PageHeader } from "@/components/ui-kit/page-header";

import { periodListHref } from "./period-list-filters";
import { SprintSquadCards } from "./period-list";
import { sprintPageHref } from "./sprint-page";
import type { SprintPageData } from "./sprint-page-data";
import { SprintSectionsView } from "./sprint-sections-view";

export function SprintPageView({
  sprint,
  iteration,
  sections,
  canManage,
  canDeletePeriods = false,
}: SprintPageData) {
  const isEmptySprint =
    sections.inventories.length === 0 && sections.squads.every((squad) => squad.cards.length === 0);
  const cardProps = { canManage, canDelete: canDeletePeriods };

  return (
    <>
      <BackLink href={periodListHref({ iterationId: iteration?.id })}>Değerlendirme dönemleri</BackLink>
      <PageHeader title={sprint.name} />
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
